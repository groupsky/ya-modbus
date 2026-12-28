import {
  matchSerialPorts,
  serialPortKey,
  type SerialPortInfo,
  type UsbSerialPort,
} from '@ya-modbus/transport'
import { z } from 'zod'

import type { AdapterSelection, AdapterSelections } from './bridge-state.js'
import type { AdapterSelector, DeviceConfig, DeviceConnection, Logger } from './types.js'
import { usbPortOf } from './usb-ports.js'

/** The connection of a device with its selected adapter instead of the one in the config */
export function withSelected(
  connection: DeviceConnection,
  selected: AdapterSelection['selected'] | undefined
): DeviceConnection {
  const port = usbPortOf(connection)
  if (!port || !selected || connection.type !== 'rtu') return connection
  // The selected adapter can be in another USB port than the one in the config
  const { location: _, ...identity } = port.usb
  // The serial number of the config wins, also over a state file that somebody edited
  return { ...connection, port: { usb: { ...selected, ...identity } } }
}

const text = z.string().min(1)
const selectorSchema = z.union([z.strictObject({ location: text }), z.strictObject({ path: text })])

/** Check a value from a caller or a message */
function parseSelector(value: unknown): AdapterSelector {
  const result = selectorSchema.safeParse(value)
  if (!result.success) {
    throw new Error('The adapter must be an object with either "location" or "path"')
  }
  return result.data
}

const describe = (selector: AdapterSelector): string =>
  'location' in selector ? `location ${selector.location}` : `path ${selector.path}`

/** The listed adapter with the IDs and the serial number of the config that the caller chose */
function findAdapter(
  ports: readonly SerialPortInfo[],
  { usb }: UsbSerialPort,
  selector: AdapterSelector
): SerialPortInfo {
  const fitting = matchSerialPorts(ports, usb)
  const found =
    'location' in selector
      ? matchSerialPorts(fitting, { ...usb, location: selector.location })
      : fitting.filter(({ path }) => path === selector.path)
  const [adapter] = found
  if (!adapter) {
    const known = fitting.map(({ path, locations }) =>
      locations[0] === undefined ? path : `${path} (${locations[0]})`
    )
    throw new Error(
      `No adapter that fits the config has the ${describe(selector)}. ` +
        (known.length ? `These fit: ${known.join(', ')}` : 'No adapter fits')
    )
  }
  return adapter
}

/**
 * What to store, so that the same adapter is found again under another path
 *
 * @throws Error when it could not be found again
 */
export function identifyAdapter(
  adapter: SerialPortInfo,
  ports: readonly SerialPortInfo[],
  location = adapter.locations[0]
): AdapterSelection['selected'] {
  const { path, vendorId, productId, serialNumber } = adapter
  if (location !== undefined) return { location }

  const sameSerial = ports.filter(
    (port) =>
      port.vendorId === vendorId &&
      port.productId === productId &&
      port.serialNumber === serialNumber
  )
  if (serialNumber !== undefined && sameSerial.length === 1) return { serialNumber }
  throw new Error(
    `The adapter ${path} has no location and no serial number of its own, so the bridge could not ` +
      'find it again. In a container, mount /dev/serial/by-path'
  )
}

/** What a task can use while it changes the adapter of a device, see `run` */
export interface AdapterChange {
  /** The USB identity of the config without the location: every adapter that can be selected */
  port: UsbSerialPort
  /** Use the adapter for the device and keep it, or go back to the config with `undefined` */
  select: (selected: AdapterSelection['selected'] | undefined) => Promise<void>
}

interface AdapterSelectionOptions<Device extends { config: DeviceConfig }> {
  selections: AdapterSelections
  listPorts: () => Promise<SerialPortInfo[]>
  /** A device that is added now. The same device ID gives another object after it is added again. */
  getDevice: (deviceId: string) => Device | undefined
  /**
   * Use this connection for the device from now on. Calls `save` when it works. When something
   * fails, also `save`, the device keeps its old connection.
   */
  connect: (device: Device, connection: DeviceConnection, save: () => void) => Promise<void>
  logger: Logger
}

/** Selects the USB adapters of devices, one change at a time */
export function createAdapterSelection<Device extends { config: DeviceConfig }>({
  selections,
  listPorts,
  getDevice,
  connect,
  logger,
}: AdapterSelectionOptions<Device>): {
  /** The connection to use for a device: the config with the selected adapter */
  connectionOf: (config: DeviceConfig) => DeviceConnection
  /** Delete the selection of a device when the port in the config changed after it was made */
  dropOutdated: (config: DeviceConfig) => void
  /** Select an adapter, or go back to the config with `null` */
  select: (deviceId: string, selector: AdapterSelector | null) => Promise<void>
  /** Run a task that can change the adapter of a device, one task at a time */
  run: <T>(
    deviceId: string,
    task: (device: Device, change: AdapterChange) => Promise<T>
  ) => Promise<T>
  /** True while a task of the device waits or runs */
  isChanging: (deviceId: string) => boolean
} {
  /** The stored selection, unless the port in the config changed after it was made */
  const currentSelection = ({
    deviceId,
    connection,
  }: DeviceConfig): AdapterSelection | undefined => {
    const port = usbPortOf(connection)
    // The state file is not read for a device without a USB port
    const selection = port && selections.get(deviceId)
    if (!port || !selection) return undefined
    return selection.configured === serialPortKey(port) ? selection : undefined
  }

  const startChange = (device: Device): AdapterChange => {
    const { config } = device
    const { deviceId, connection } = config
    if (config.enabled === false) throw new Error(`Device ${deviceId} is disabled`)
    const port = usbPortOf(connection)
    if (!port) throw new Error(`Device ${deviceId} has no USB identity in connection.port`)
    const { location: _, ...usb } = port.usb
    return { port: { usb }, select: (selected) => use(device, selected) }
  }

  const use = async (
    device: Device,
    selected: AdapterSelection['selected'] | undefined
  ): Promise<void> => {
    const { deviceId, connection } = device.config
    const configured = serialPortKey((connection as { port: UsbSerialPort }).port)
    const selection = selected && { deviceId, configured, selected }
    await connect(device, withSelected(connection, selected), () =>
      selections.set(deviceId, selection)
    )

    logger.info(
      `Device ${deviceId} uses ` +
        (selected
          ? `the selected adapter: ${JSON.stringify(selected)}`
          : 'the adapter of the config') +
        (selections.persistent ? '' : '. It is not kept after a restart: stateDir is not set')
    )
  }

  const selectAdapter = async (
    { port, select }: AdapterChange,
    value: AdapterSelector | null
  ): Promise<void> => {
    if (value === null) return select(undefined)
    const selector = parseSelector(value)
    const ports = await listPorts()
    const adapter = findAdapter(ports, port, selector)
    // An adapter can have two locations. Keep the name that the caller knows.
    const location =
      'location' in selector
        ? adapter.locations.find((name) => selector.location.endsWith(name))
        : undefined
    return select(identifyAdapter(adapter, ports, location))
  }

  let last: Promise<unknown> = Promise.resolve()
  // The device of each task that waits or runs
  const changing: Device[] = []
  const run = <T>(
    deviceId: string,
    task: (device: Device, change: AdapterChange) => Promise<T>
  ): Promise<T> => {
    // The device now: another one can have the same ID when it is the turn of this task
    const device = getDevice(deviceId)
    if (!device) return Promise.reject(new Error(`Device ${deviceId} not found`))
    changing.push(device)
    const result = last
      .then(() => task(device, startChange(device)))
      .finally(() => changing.splice(changing.indexOf(device), 1))
    last = result.catch(() => undefined)
    return result
  }

  return {
    connectionOf: (config) => withSelected(config.connection, currentSelection(config)?.selected),
    dropOutdated(config) {
      if (!usbPortOf(config.connection) || currentSelection(config)) return
      if (!selections.get(config.deviceId)) return
      logger.warn(
        `The port of device ${config.deviceId} changed in the config, so its selected adapter ` +
          'is not used any more'
      )
      selections.drop(config.deviceId)
    },
    run,
    select: (deviceId, selector) =>
      run(deviceId, (_device, change) => selectAdapter(change, selector)),
    isChanging: (deviceId) => changing.some((device) => device === getDevice(deviceId)),
  }
}
