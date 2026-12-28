import type { DeviceDriver } from '@ya-modbus/driver-types'

import { checkWrites, WriteError } from './device-writes.js'
import { FixedOrderLines } from './fixed-poll-order.js'
import { readPartial } from './partial-read.js'
import { connectionKey, pollOrderConflict } from './poll-lines.js'
import { polledPoints } from './polled-points.js'
import type {
  DataCallback,
  DataInfo,
  DeviceConfig,
  DeviceConnection,
  ErrorCallback,
  Logger,
  ReadCallback,
} from './types.js'
import { DEFAULT_POLLING_INTERVAL } from './utils/device-validation.js'

/** A device in the scheduler, with its driver, its poll settings and the state of its poll chain */
interface ScheduledDevice {
  config: DeviceConfig
  driver: DeviceDriver
  // Devices with the same key share a bus, and are polled and written one at a time
  connectionKey: string
  // The line of the port in the config, which a selected adapter replaces
  configuredKey: string
  // Pending timer of the poll chain, undefined while a read is in flight or polling is stopped
  timer?: NodeJS.Timeout | undefined
  // True from the start of a read until its poll chain continues or ends
  readInFlight: boolean
  // On a line with a fixed poll order: when the device may be polled next, undefined while
  // polling is stopped. The line polls it in its turn instead of a timer.
  dueAt?: number | undefined
  interval: number
  // Wait after a failed read, until maxRetries failed reads in a row
  retryDelay: number
  retryBackoff: number
  maxRetryBackoff: number
  // Read on every poll: readable points with pollType 'dynamic' (the default)
  dynamicIds: string[]
  // Dynamic points the device refused with a Modbus exception, retried in a call of their own
  failedDynamicIds: string[]
  // Read until one read works, then sent from staticValues in every data message
  staticIds: string[]
  staticValues?: Record<string, unknown> | undefined
  // Static points the device refused with a Modbus exception, read again on every poll
  failedStaticIds: string[]
  // A static point was written, so all of them are read again. Until that works, the old values stay.
  staticChanged: boolean
  lastFailureCount: number
}

/** Failed reads in a row before polling slows down to `retryBackoff` */
export const DEFAULT_MAX_RETRIES = 3
/** Longest wait between polls of a failing device, unless `retryBackoff` is longer */
const DEFAULT_MAX_RETRY_BACKOFF = 60000

// Longest delay setTimeout supports; it runs longer delays after 1ms
const MAX_TIMER_DELAY = 2 ** 31 - 1

// NaN compares false with everything, so it is rejected too
const isValidTimerDelay = (ms: number): boolean => ms > 0 && ms <= MAX_TIMER_DELAY

// Whole milliseconds since a performance.now(), which goes on when the clock is set back
const msSince = (start: number): number => Math.round(performance.now() - start)

interface DeviceMove {
  connection?: DeviceConnection
  before?: readonly string[]
}

/**
 * Coordinates polling across multiple devices
 */
export class PollingScheduler {
  private devices = new Map<string, ScheduledDevice>()
  private running = false
  // Per connection: settles when the last poll or write that waits for its turn has ended
  private lastPolls = new Map<string, Promise<unknown>>()
  // Writes that run or wait for their turn, with the read after them
  private writes = new Set<Promise<unknown>>()
  // Set while a task of withoutWrites() runs, and settles with it
  private writePause: Promise<unknown> | undefined
  private fixedLines = new FixedOrderLines({
    isRunning: () => this.running,
    dueAt: (deviceId) => this.devices.get(deviceId)?.dueAt,
    poll: async (deviceId) => {
      const device = this.devices.get(deviceId)
      if (device) await this.pollDevice(deviceId, device)
    },
  })

  constructor(
    private onData: DataCallback,
    private onError: ErrorCallback,
    private onRead?: ReadCallback,
    private readonly logger: Logger = console
  ) {}

  /**
   * Schedule a device for polling. On a line with `connection.pollOrder: 'fixed'` the device takes
   * its turn after the devices that are already scheduled; a device that is scheduled again moves
   * to the end of the order.
   *
   * The devices with the same port in the config must have the same poll order. A selected adapter
   * can bring devices with another order to the line: they take turns in between.
   *
   * @param move - For a device with a selected adapter: the connection it uses instead of the one
   *   in the config. With `before`, the device was scheduled earlier and comes back: it takes its
   *   turn in front of these devices.
   */
  scheduleDevice(
    deviceId: string,
    config: DeviceConfig,
    driver: DeviceDriver,
    { connection = config.connection, before }: DeviceMove = {}
  ): void {
    const interval = config.polling?.interval ?? DEFAULT_POLLING_INTERVAL

    if (!isValidTimerDelay(interval)) {
      throw new Error(`Invalid polling interval for device ${deviceId}: ${interval}`)
    }

    const retryDelay = config.polling?.retryDelay ?? interval
    if (!isValidTimerDelay(retryDelay)) {
      throw new Error(`Invalid retry delay for device ${deviceId}: ${retryDelay}`)
    }

    const retryBackoff = config.polling?.retryBackoff ?? Math.min(retryDelay * 2, MAX_TIMER_DELAY)
    if (!isValidTimerDelay(retryBackoff)) {
      throw new Error(`Invalid retry backoff for device ${deviceId}: ${retryBackoff}`)
    }

    const maxRetryBackoff =
      config.polling?.maxRetryBackoff ?? Math.max(DEFAULT_MAX_RETRY_BACKOFF, retryBackoff)
    if (!isValidTimerDelay(maxRetryBackoff)) {
      throw new Error(`Invalid max retry backoff for device ${deviceId}: ${maxRetryBackoff}`)
    }
    if (maxRetryBackoff < retryBackoff) {
      throw new Error(
        `Invalid max retry backoff for device ${deviceId}: ${maxRetryBackoff} is below the retry backoff ${retryBackoff}`
      )
    }

    if (!before) {
      const configuredKey = connectionKey(config.connection)
      const others = [...this.devices]
        .filter(([id, device]) => id !== deviceId && device.configuredKey === configuredKey)
        .map(([, device]) => device.config)
      const conflict = pollOrderConflict(configuredKey, [...others, config])
      if (conflict) throw new Error(conflict)
    }
    const key = connectionKey(connection)

    // A device scheduled again must not keep the timer of its previous schedule
    this.unscheduleDevice(deviceId)

    const { dynamicPoints, staticPoints } = polledPoints(driver)

    this.devices.set(deviceId, {
      config,
      driver,
      connectionKey: key,
      configuredKey: connectionKey(config.connection),
      dynamicIds: dynamicPoints.map((dp) => dp.id),
      staticIds: staticPoints.map((dp) => dp.id),
      failedDynamicIds: [],
      failedStaticIds: [],
      staticChanged: false,
      interval,
      retryDelay,
      retryBackoff,
      maxRetryBackoff,
      lastFailureCount: 0,
      readInFlight: false,
    })
    if (config.connection.pollOrder === 'fixed') {
      this.fixedLines.add(key, deviceId, before)
    }

    if (this.running) {
      this.startDevicePolling(deviceId)
    }
  }

  /** Resolves when the polls and writes that run or wait now on a line have ended */
  async whenIdle(connection: DeviceConnection): Promise<void> {
    await this.lastPolls.get(connectionKey(connection))
  }

  /**
   * Stop polling a device and remove it from the schedule
   */
  unscheduleDevice(deviceId: string): void {
    const device = this.devices.get(deviceId)
    if (device?.timer) {
      clearTimeout(device.timer)
    }
    if (device) this.fixedLines.remove(device.connectionKey, deviceId)
    this.devices.delete(deviceId)
  }

  /**
   * Remove all devices from the schedule. A device that is scheduled later on the same connection
   * still waits for a poll or write that runs now: it can wait for a late reply on the bus, which
   * must not become the answer to the first request of the new device.
   */
  clear(): void {
    for (const deviceId of [...this.devices.keys()]) this.unscheduleDevice(deviceId)
  }

  /**
   * Write data points of a device in the order of `values`, then read the device at once and
   * pass the data to onData. The write takes its turn on the connection like a poll, so it never
   * runs in the middle of another poll or write.
   *
   * Nothing is written when the device does not allow writes, or a point does not exist or is
   * read-only. A driver error stops the writes: the points before it are written, the points after
   * it are not, and the device is still read. The error names the point and why. After a driver
   * error it is a WriteError that lists the written points.
   *
   * A failed read after the writes is left to the next poll and is not a failed poll.
   */
  async writeDevice(deviceId: string, values: Record<string, unknown>): Promise<void> {
    const device = this.devices.get(deviceId)
    if (!device) {
      throw new Error(`Device ${deviceId} is not polled`)
    }
    checkWrites(device.config, device.driver.dataPoints, values)

    // Before it takes its turn, so that the polls on this connection go on
    while (this.writePause) await this.writePause
    const write = this.inTurn(device.connectionKey, async () => {
      // The device can be unscheduled, or polling stopped, while the write waits for its turn
      if (!this.running || !this.isCurrent(deviceId, device)) {
        throw new Error(`Device ${deviceId} is not polled`)
      }
      await this.writeValues(deviceId, device, values)
    })
    const ended = write.catch(() => undefined)
    this.writes.add(ended)
    try {
      await write
    } finally {
      this.writes.delete(ended)
    }
  }

  /**
   * Run a task while no write runs, on any connection. The task starts when no write runs or waits,
   * so writes come first. A write that comes during the task waits for the end of the task. One task
   * at a time.
   */
  async withoutWrites<T>(task: () => Promise<T>): Promise<T> {
    while (this.writes.size > 0) await Promise.all(this.writes)
    const result = task()
    this.writePause = result.catch(() => undefined)
    try {
      return await result
    } finally {
      this.writePause = undefined
    }
  }

  private async writeValues(
    deviceId: string,
    device: ScheduledDevice,
    values: Record<string, unknown>
  ): Promise<void> {
    const written: string[] = []
    try {
      for (const [id, value] of Object.entries(values)) {
        // Also for a write that fails: after a timeout it may have reached the device
        if (device.staticIds.includes(id)) device.staticChanged = true
        try {
          await device.driver.writeDataPoint(id, value)
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          throw new WriteError(`Failed to write data point ${id}: ${reason}`, written, {
            cause: error,
          })
        }
        written.push(id)
      }
    } finally {
      // Not for a device that is unscheduled meanwhile: its driver may be destroyed
      if (this.isCurrent(deviceId, device)) await this.readAfterWrite(deviceId, device)
    }
  }

  // A failed read after a write is left to the next poll and is not a failed poll
  private async readAfterWrite(deviceId: string, device: ScheduledDevice): Promise<void> {
    try {
      const start = performance.now()
      const data = await this.readDevice(deviceId, device)
      const readMs = msSince(start)
      device.lastFailureCount = 0
      if (this.isCurrent(deviceId, device)) {
        this.onData(deviceId, data, { readMs, afterWrite: true, ...this.failedInfo(device) })
      }
    } catch (error) {
      this.logger.warn(
        `Failed to read device ${deviceId} after a write, the next poll reads it: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  // False when the device was unscheduled, also when its ID is scheduled again
  private isCurrent(deviceId: string, device: ScheduledDevice): boolean {
    return this.devices.get(deviceId) === device
  }

  /**
   * Start polling all scheduled devices. Devices that already have a poll chain are left alone,
   * so it is safe to call this again, for example on every MQTT reconnect.
   */
  start(): void {
    this.running = true

    for (const deviceId of this.devices.keys()) {
      this.startDevicePolling(deviceId)
    }
  }

  /**
   * Stop polling all devices
   */
  stop(): void {
    this.running = false
    this.fixedLines.stop()

    for (const device of this.devices.values()) {
      if (device.timer) {
        clearTimeout(device.timer)
        device.timer = undefined
      }
      device.dueAt = undefined
    }
  }

  /**
   * Check if a device is scheduled for polling
   */
  isScheduled(deviceId: string): boolean {
    return this.devices.has(deviceId)
  }

  /**
   * Start polling for a specific device
   */
  private startDevicePolling(deviceId: string): void {
    const device = this.devices.get(deviceId)
    if (!device) return

    // A device has one poll chain: a pending timer or a read in flight. A read that was in flight
    // when polling stopped continues the chain when it finishes.
    if (device.timer || device.readInFlight || device.dueAt !== undefined) return

    // Schedule first poll after the interval
    this.scheduleNextPoll(deviceId, device)
  }

  /**
   * Schedule the next poll for a device, with backoff if needed.
   *
   * The wait before the next poll:
   *
   * - after a read that worked: `interval` (1 ms in `continuous` mode)
   * - after fewer than `maxRetries` failed reads in a row: `retryDelay`, so a failing device
   *   does not flood a shared bus
   * - after `maxRetries` failed reads in a row (at least 1): `retryBackoff`, doubled with
   *   every further failed read, up to `maxRetryBackoff`
   */
  private scheduleNextPoll(deviceId: string, device: ScheduledDevice): void {
    if (!this.running) return

    const maxRetries = device.config.polling?.maxRetries ?? DEFAULT_MAX_RETRIES
    const mode = device.config.polling?.mode ?? 'interval'

    // Determine delay based on mode and failure count
    let delay: number
    if (device.lastFailureCount > 0 && device.lastFailureCount >= maxRetries) {
      // Slow mode, once maxRetries failures happened in a row. It takes at least one failure,
      // so maxRetries 0 backs off after the first failure and not after a successful read.
      // Every further failure doubles the wait, up to maxRetryBackoff.
      const slowFailures = device.lastFailureCount - Math.max(maxRetries, 1)
      delay = Math.min(device.retryBackoff * 2 ** slowFailures, device.maxRetryBackoff)
    } else if (mode === 'continuous' && device.lastFailureCount === 0) {
      // Continuous mode: poll on next event loop tick (effectively immediate)
      delay = 1
    } else if (device.lastFailureCount > 0) {
      // Retry after a failed read: wait, so a failing device does not flood a shared bus
      delay = device.retryDelay
    } else {
      delay = device.interval
    }

    if (device.config.connection.pollOrder === 'fixed') {
      device.dueAt = performance.now() + delay
      this.fixedLines.wake(device.connectionKey)
      return
    }

    // stop(), unscheduleDevice() and scheduleDevice() clear the timer, so it only fires for a
    // device that is still scheduled while polling runs
    device.timer = setTimeout(() => {
      device.timer = undefined
      void this.pollDevice(deviceId, device)
    }, delay)
  }

  /**
   * Read the static points of a device that were not read yet, or all of them after a write to one
   * of them. A failed read is not a poll failure: the dynamic data is still published, and the next
   * poll tries the static points again.
   */
  private async readStaticPoints(deviceId: string, device: ScheduledDevice): Promise<void> {
    const readAll = !device.staticValues || device.staticChanged
    const ids = readAll ? device.staticIds : device.failedStaticIds
    try {
      const { data, failed } = await readPartial(device.driver, ids, device.failedStaticIds)
      const kept = readAll ? {} : device.staticValues
      device.staticValues = { ...kept, ...data }
      device.failedStaticIds = failed
      device.staticChanged = false
    } catch (error) {
      this.logger.warn(
        `Failed to read static data points of device ${deviceId} (${ids.join(', ')}), trying again on the next poll:`,
        error
      )
    }
  }

  // The `failedDataPoints` of the data callback, left out when no point failed
  private failedInfo(device: ScheduledDevice): Pick<DataInfo, 'failedDataPoints'> {
    const failed = [...device.failedDynamicIds, ...device.failedStaticIds]
    return failed.length > 0 ? { failedDataPoints: failed } : {}
  }

  /**
   * Run the polls and writes of the devices on one connection one at a time, in the order they
   * come. A device that polls again waits behind the devices that are waiting already, so every
   * device gets its turn, also in continuous mode.
   */
  private inTurn<T>(key: string, poll: () => Promise<T>): Promise<T> {
    const previous = this.lastPolls.get(key)
    // A poll on a free connection starts at once
    const result = previous ? previous.then(poll) : poll()
    const last = result.catch(() => undefined)
    this.lastPolls.set(key, last)
    void last.then(() => {
      if (this.lastPolls.get(key) === last) this.lastPolls.delete(key)
    })
    return result
  }

  /**
   * Read the dynamic points of a device, and its static points until one read of them works, and
   * again after a write to one of them
   */
  private async readDevice(
    deviceId: string,
    device: ScheduledDevice
  ): Promise<Record<string, unknown>> {
    let data: Record<string, unknown> = {}
    if (device.dynamicIds.length > 0) {
      const result = await readPartial(device.driver, device.dynamicIds, device.failedDynamicIds)
      data = result.data
      device.failedDynamicIds = result.failed
      // The device refuses every point: the poll fails. The next poll reads them in one request.
      if (result.failed.length === device.dynamicIds.length) throw result.error
    }

    // Only after a dynamic read worked, so a device that does not answer costs one timeout
    if (
      device.staticIds.length > 0 &&
      (!device.staticValues || device.staticChanged || device.failedStaticIds.length > 0)
    ) {
      await this.readStaticPoints(deviceId, device)
    }

    return { ...device.staticValues, ...data }
  }

  // Read the device and report how long it took, also when the read fails. Not for a device that
  // is unscheduled during the read: its ID may belong to another device now.
  private async timedRead(
    deviceId: string,
    device: ScheduledDevice
  ): Promise<{ data: Record<string, unknown>; readMs: number }> {
    const start = performance.now()
    try {
      const data = await this.readDevice(deviceId, device)
      const readMs = msSince(start)
      if (this.isCurrent(deviceId, device)) this.onRead?.(deviceId, readMs, true)
      return { data, readMs }
    } catch (error) {
      if (this.isCurrent(deviceId, device)) this.onRead?.(deviceId, msSince(start), false)
      throw error
    }
  }

  /**
   * Count a failed poll and report it
   */
  private reportFailure(deviceId: string, device: ScheduledDevice, error: unknown): void {
    // A stop of the bridge or the removal of the device closes the connection during the read.
    // That says nothing about the device.
    if (!this.running || !this.isCurrent(deviceId, device)) return

    // Increment failure count - scheduler owns this state
    device.lastFailureCount++

    try {
      this.onError(
        deviceId,
        error instanceof Error ? error : new Error(String(error)),
        device.lastFailureCount
      )
    } catch (callbackError) {
      // Error callback threw - log but state already updated
      this.logger.error(
        `Error in error callback for device ${deviceId}:`,
        callbackError instanceof Error ? callbackError : new Error(String(callbackError))
      )
    }
  }

  /**
   * Poll a device once
   */
  private async pollDevice(deviceId: string, device: ScheduledDevice): Promise<void> {
    device.readInFlight = true

    try {
      // The whole poll of a device runs before the poll of the next device on its connection.
      // When the device is unscheduled or polling stops while the poll waits for its turn, the
      // device is not read.
      const read = await this.inTurn(device.connectionKey, async () =>
        this.running && this.isCurrent(deviceId, device)
          ? this.timedRead(deviceId, device)
          : undefined
      )
      // Also when it is unscheduled during the read: nobody waits for its data any more
      if (read === undefined || !this.isCurrent(deviceId, device)) {
        device.readInFlight = false
        return
      }

      // Reset failure count BEFORE callback - polling succeeded regardless of callback result
      device.lastFailureCount = 0

      try {
        this.onData(deviceId, read.data, { readMs: read.readMs, ...this.failedInfo(device) })
      } catch (callbackError) {
        // Data callback threw - log but don't count as polling failure
        this.logger.error(
          `Error in data callback for device ${deviceId}:`,
          callbackError instanceof Error ? callbackError : new Error(String(callbackError))
        )
      }
    } catch (error) {
      this.reportFailure(deviceId, device, error)
    }

    device.readInFlight = false

    // The device can be unscheduled during the read, and scheduled again under the same id.
    // Only the device that was polled continues its own chain.
    if (this.isCurrent(deviceId, device)) {
      this.scheduleNextPoll(deviceId, device)
    }
  }
}
