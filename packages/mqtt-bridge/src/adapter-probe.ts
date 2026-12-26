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

/** True when the USB identity names this adapter, and not only its kind */
function isPinned(adapter: SerialPortInfo, { usb }: UsbSerialPort): boolean {
  if (usb.location === undefined && usb.serialNumber === undefined) return false
  const { location: _, ...identity } = usb
  // An adapter without a known location can be at any location
  return matchSerialPorts([adapter], adapter.locations.length === 0 ? identity : usb).length > 0
}

const isSameAdapter = (a: SerialPortInfo, b: SerialPortInfo): boolean =>
  a.path === b.path || a.locations.some((location) => b.locations.includes(location))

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
  /** The ports of the other devices of the program, also of disabled ones */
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
}: AdapterProbeOptions<Device>): (deviceId: string) => Promise<AdapterProbeResult> {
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

  /** The ID of a device that uses the adapter or is pinned to it */
  const findUser = async (
    deviceId: string,
    adapter: SerialPortInfo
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
      if (isPinned(adapter, port)) return true
      const resolution = getAdapter(id)
      return resolution?.state === 'resolved' && isSameAdapter(resolution.adapter, adapter)
    })
    return user?.[0]
  }

  /** Read the device on one adapter. Returns why it is not the adapter of the device, if so. */
  const readOn = async (
    device: Device,
    port: UsbSerialPort,
    listed: SerialPortInfo
  ): Promise<string | undefined> => {
    const { config } = device
    // The list is old after the reads on the other adapters
    const ports = await listPorts()
    const adapter = matchSerialPorts(ports, port.usb).find(
      ({ path, locations }) =>
        path === listed.path && locations.join('/') === listed.locations.join('/')
    )
    if (!adapter) return 'The adapter was unplugged or got another path'

    let connection: UsbConnection
    try {
      const selected = identifyAdapter(adapter, ports)
      connection = withSelected(config.connection, selected) as UsbConnection
    } catch (error) {
      return (error as Error).message
    }
    const user = await findUser(config.deviceId, adapter)
    if (user !== undefined) return `It belongs to device ${user}`

    checkDevice(device)
    const release = hold(connection.port)
    try {
      await readOnce(config, connection, readAllPoints)
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    } finally {
      release()
    }
  }

  return (deviceId) => {
    if (isChanging(deviceId)) {
      return Promise.reject(new Error(`The adapter of device ${deviceId} is changing`))
    }
    return change(deviceId, async (device, { port, select }) => {
      checkDevice(device)
      const candidates = matchSerialPorts(await listPorts(), port.usb)
      if (candidates.length === 0) throw new Error('No adapter fits the config')

      const probed: ProbedAdapter[] = []
      for (const adapter of candidates) {
        const error = await withoutWrites(() => readOn(device, port, adapter))
        checkDevice(device)
        logger.info(`Looked for device ${deviceId} on ${adapter.path}: ${error ?? 'good answer'}`)
        probed.push({ adapter, ok: error === undefined, ...(error !== undefined && { error }) })
      }

      const good = probed.filter(({ ok }) => ok)
      const [found] = good
      if (!found || good.length > 1) return { selected: undefined, probed }
      await select(identifyAdapter(found.adapter, candidates))
      return { selected: found.adapter, probed }
    })
  }
}
