import { realpath } from 'node:fs/promises'
import { basename } from 'node:path'

import type { DataPoint, DeviceDriver } from '@ya-modbus/driver-types'
import {
  matchSerialPorts,
  type ModbusError,
  type PortResolution,
  type SerialPort,
  type SerialPortInfo,
  type UsbSerialPort,
} from '@ya-modbus/transport'

import { identifyAdapter, withSelected, type AdapterChange } from './adapter-selection.js'
import { polledPoints } from './polled-points.js'
import { toError } from './to-error.js'
import type {
  AdapterProbeResult,
  DeviceConfig,
  Logger,
  ProbedAdapter,
  RTUConnection,
} from './types.js'

const isValid = (value: unknown, { min, max }: DataPoint): boolean => {
  if (value === null || value === undefined) return false
  if (typeof value !== 'number') return true
  return Number.isFinite(value) && value >= (min ?? -Infinity) && value <= (max ?? Infinity)
}

/**
 * Read what the first poll reads. Unlike a poll, it needs every data point: another kind of device
 * can have the same slave ID and answer some of the requests.
 *
 * @throws Error when a read fails, or a value is missing or outside `min` and `max` of its point
 */
async function readAllPoints(driver: DeviceDriver): Promise<void> {
  const { dynamicPoints, staticPoints } = polledPoints(driver)
  const points = [...dynamicPoints, ...staticPoints]
  if (points.length === 0) throw new Error('The driver has no data points that a poll reads')

  const data: Record<string, unknown> = {}
  for (const group of [dynamicPoints, staticPoints]) {
    if (group.length > 0)
      Object.assign(data, await driver.readDataPoints(group.map(({ id }) => id)))
  }
  const invalid = points.filter((point) => !isValid(data[point.id], point))
  if (invalid.length > 0) {
    throw new Error(`No valid value for ${invalid.map(({ id }) => id).join(', ')}`)
  }
}

/** The device path that a path in a config leads to now, for example of a link in by-path */
const resolvePath = (path: string): Promise<string> => realpath(path).catch(() => path)

/**
 * True when the USB identity names this adapter, or when it is the only listed adapter that a device
 * with only the IDs can mean
 */
function isMeant(
  adapter: SerialPortInfo,
  { usb }: UsbSerialPort,
  ports: readonly SerialPortInfo[]
): boolean {
  const { location: _, ...identity } = usb
  // An adapter without a known location can be at any location
  const match = adapter.locations.length === 0 ? identity : usb
  if (matchSerialPorts([adapter], match).length === 0) return false
  if (usb.location !== undefined || usb.serialNumber !== undefined) return true
  return matchSerialPorts(ports, usb).length === 1
}

const isSameAdapter = (a: SerialPortInfo, b: SerialPortInfo): boolean =>
  a.path === b.path || a.locations.some((location) => b.locations.includes(location))

/** The same adapter, and it was not plugged in again under another path */
const isSameListing = (a: SerialPortInfo, b: SerialPortInfo): boolean =>
  a.path === b.path && a.locations.join('/') === b.locations.join('/')

type UsbConnection = RTUConnection & { port: UsbSerialPort }

interface AdapterProbeOptions<Device extends { config: DeviceConfig }> {
  /** Runs the task in the line of all changes of adapters, see createAdapterSelection() */
  change: <T>(
    deviceId: string,
    task: (device: Device, change: AdapterChange) => Promise<T>
  ) => Promise<T>
  isChanging: (deviceId: string) => boolean
  getDevice: (deviceId: string) => Device | undefined
  listPorts: () => Promise<SerialPortInfo[]>
  /**
   * The ports of the other devices of the program, also of disabled ones. A device with a selected
   * adapter has two: this one and the one in its config.
   */
  getOtherPorts: (deviceId: string) => readonly (readonly [deviceId: string, port: SerialPort])[]
  getAdapter: (deviceId: string) => PortResolution | undefined
  getConnectionError: (deviceId: string) => ModbusError | undefined
  /** Keeps the other devices away from a port, until the function that it returns is called */
  hold: (port: UsbSerialPort) => () => void
  /** Runs the task when no write runs. Writes that come during the task wait for its end. */
  withoutWrites: <T>(task: () => Promise<T>) => Promise<T>
  /** Loads the driver on a connection of its own, for this read only */
  readOnce: (
    config: DeviceConfig,
    connection: RTUConnection,
    read: (driver: DeviceDriver) => Promise<void>
  ) => Promise<void>
  logger: Logger
}

/**
 * Finds the USB adapter of a device: reads the device on each free adapter that fits the config,
 * one after the other, and selects the only one with a good answer.
 *
 * An adapter is not free when another device uses it, or names it in its config.
 *
 * With `expected`, it rejects when one of these adapters, or one that it tries, is unplugged: that
 * one can be the right one.
 *
 * @returns Function that rejects when the device cannot be probed now, or when the adapter that was
 *   found cannot be selected
 */
export function createAdapterProbe<Device extends { config: DeviceConfig }>({
  change,
  isChanging,
  getDevice,
  listPorts,
  getOtherPorts,
  getAdapter,
  getConnectionError,
  hold,
  withoutWrites,
  readOnce,
  logger,
}: AdapterProbeOptions<Device>): (
  deviceId: string,
  expected?: readonly SerialPortInfo[]
) => Promise<AdapterProbeResult> {
  const checkDevice = (device: Device): void => {
    const { deviceId } = device.config
    if (getDevice(deviceId) !== device) {
      throw new Error(`Device ${deviceId} was removed while the bridge looked for its adapter`)
    }
    if (getAdapter(deviceId)?.state === 'resolved' && !getConnectionError(deviceId)) {
      throw new Error(
        `The port of device ${deviceId} is open. The bridge looks for an adapter only while the ` +
          'device has none'
      )
    }
  }

  /** The ID of another device that uses the adapter or has it in its config */
  const findUser = async (
    deviceId: string,
    adapter: SerialPortInfo,
    ports: readonly SerialPortInfo[]
  ): Promise<string | undefined> => {
    const paths = new Map<string, string>()
    for (const [, port] of getOtherPorts(deviceId)) {
      if (typeof port === 'string') paths.set(port, await resolvePath(port))
    }
    const user = getOtherPorts(deviceId).find(([id, port]) => {
      if (typeof port === 'string') {
        // A link of an adapter that comes back can be missing for a moment
        return paths.get(port) === adapter.path || adapter.locations.includes(basename(port))
      }
      if (isMeant(adapter, port, ports)) return true
      const resolution = getAdapter(id)
      return resolution?.state === 'resolved' && isSameAdapter(resolution.adapter, adapter)
    })
    return user?.[0]
  }

  /**
   * Check an adapter again right before it is used: the list is old after the reads on the others
   *
   * @returns What to store for the adapter
   * @throws Error when the adapter is not there, not free, or could not be found again
   */
  const checkAdapter = async (
    device: Device,
    port: UsbSerialPort,
    listed: SerialPortInfo
  ): Promise<ReturnType<typeof identifyAdapter>> => {
    const ports = await listPorts()
    const adapter = matchSerialPorts(ports, port.usb).find((other) => isSameListing(other, listed))
    if (!adapter) throw new Error('The adapter was unplugged or got another path')
    const selected = identifyAdapter(adapter, ports)
    const user = await findUser(device.config.deviceId, adapter, ports)
    if (user !== undefined) throw new Error(`It belongs to device ${user}`)
    return selected
  }

  const checkPlugged = async (needed: readonly SerialPortInfo[]): Promise<void> => {
    const ports = await listPorts()
    const missing = needed.find((adapter) => !ports.some((port) => isSameListing(port, adapter)))
    if (missing) {
      throw new Error(
        `The adapter ${missing.path} was unplugged or got another path while the bridge looked ` +
          'for the device'
      )
    }
  }

  /** Read the device on one adapter. Rejects with the reason when it gives no good answer. */
  const readOn = async (
    device: Device,
    port: UsbSerialPort,
    adapter: SerialPortInfo
  ): Promise<void> => {
    const { config } = device
    const selected = await checkAdapter(device, port, adapter)
    checkDevice(device)
    const connection = withSelected(config.connection, selected) as UsbConnection
    const release = hold(connection.port)
    try {
      await readOnce(config, connection, readAllPoints)
    } finally {
      release()
    }
  }

  return (deviceId, expected) => {
    if (isChanging(deviceId)) {
      return Promise.reject(new Error(`The adapter of device ${deviceId} is changing`))
    }
    return change(deviceId, async (device, { port, select }) => {
      checkDevice(device)
      const candidates = matchSerialPorts(await listPorts(), port.usb)
      if (candidates.length === 0) throw new Error('No adapter fits the config')

      const needed = expected && [...expected, ...candidates]
      const probed: ProbedAdapter[] = []
      for (const adapter of candidates) {
        if (needed) await checkPlugged(needed)
        const error = await withoutWrites(() => readOn(device, port, adapter)).then(
          () => undefined,
          (reason: unknown) => toError(reason).message
        )
        checkDevice(device)
        logger.info(`Looked for device ${deviceId} on ${adapter.path}: ${error ?? 'good answer'}`)
        probed.push({ adapter, ok: error === undefined, ...(error !== undefined && { error }) })
      }

      if (needed) await checkPlugged(needed)
      const good = probed.filter(({ ok }) => ok)
      const [found] = good
      if (!found || good.length > 1) return { selected: undefined, probed }
      const selected = await checkAdapter(device, port, found.adapter).catch((error: Error) => {
        throw new Error(`Cannot select ${found.adapter.path}: ${error.message}`)
      })
      checkDevice(device)
      await select(selected)
      return { selected: found.adapter, probed }
    })
  }
}
