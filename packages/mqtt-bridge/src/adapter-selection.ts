import {
  listSerialPorts,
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
export function withSelection(
  connection: DeviceConnection,
  selection: AdapterSelection | undefined
): DeviceConnection {
  const port = usbPortOf(connection)
  if (!port || !selection || connection.type !== 'rtu') return connection
  // The selected adapter can be in another USB port than the one in the config
  const { location: _, ...identity } = port.usb
  return { ...connection, port: { usb: { ...identity, ...selection.selected } } }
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
  const { location: _, ...identity } = usb
  const fitting = matchSerialPorts(ports, identity)
  const found =
    'location' in selector
      ? matchSerialPorts(fitting, { ...identity, location: selector.location })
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

/** What to store, so that the same adapter is found again under another path */
function identify(
  adapter: SerialPortInfo,
  ports: readonly SerialPortInfo[],
  selector: AdapterSelector
): AdapterSelection['selected'] {
  const { path, vendorId, productId, serialNumber, locations } = adapter
  // An adapter can have two locations. Keep the name that the caller knows.
  const location =
    'location' in selector
      ? locations.find((name) => selector.location.endsWith(name))
      : locations[0]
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

interface AdapterSelectionOptions {
  selections: AdapterSelections
  /** The config of a device that is added */
  getConfig: (deviceId: string) => DeviceConfig | undefined
  /** Use this connection for the device from now on. When it fails, the device keeps its old one. */
  connect: (config: DeviceConfig, connection: DeviceConnection) => Promise<void>
  logger: Logger
}

/** Selects the USB adapters of devices, one change at a time */
export function createAdapterSelection({
  selections,
  getConfig,
  connect,
  logger,
}: AdapterSelectionOptions): {
  /** The connection to use for a device: the config with the selected adapter */
  connectionOf: (config: DeviceConfig) => DeviceConnection
  /** Log that the port in the config changed after an adapter was selected for the device */
  warnIfOutdated: (config: DeviceConfig) => void
  /** Select an adapter, or go back to the config with `null` */
  select: (deviceId: string, selector: AdapterSelector | null) => Promise<void>
} {
  /** The stored selection, unless the port in the config changed after it was made */
  const currentSelection = ({
    deviceId,
    connection,
  }: DeviceConfig): AdapterSelection | undefined => {
    const selection = selections.get(deviceId)
    const port = usbPortOf(connection)
    return port && selection?.configured === serialPortKey(port) ? selection : undefined
  }

  const change = async (deviceId: string, value: AdapterSelector | null): Promise<void> => {
    const selector = value === null ? null : parseSelector(value)
    const config = getConfig(deviceId)
    if (!config) throw new Error(`Device ${deviceId} not found`)
    if (config.enabled === false) throw new Error(`Device ${deviceId} is disabled`)
    const port = usbPortOf(config.connection)
    if (!port) throw new Error(`Device ${deviceId} has no USB identity in connection.port`)

    let selection: AdapterSelection | undefined
    if (selector) {
      const ports = await listSerialPorts()
      const adapter = findAdapter(ports, port, selector)
      selection = { configured: serialPortKey(port), selected: identify(adapter, ports, selector) }
    }

    // Stored first: a selection that is lost at the next start would be a surprise
    const previous = selections.get(deviceId)
    selections.set(deviceId, selection)
    try {
      await connect(config, withSelection(config.connection, selection))
    } catch (error) {
      selections.set(deviceId, previous)
      throw error
    }

    logger.info(
      `Device ${deviceId} uses ` +
        (selection
          ? `the selected adapter: ${JSON.stringify(selection.selected)}`
          : 'the adapter of the config') +
        (selections.persistent ? '' : '. It is not kept after a restart: stateDir is not set')
    )
  }

  let last: Promise<unknown> = Promise.resolve()
  return {
    connectionOf: (config) => withSelection(config.connection, currentSelection(config)),
    warnIfOutdated(config) {
      if (!usbPortOf(config.connection) || currentSelection(config)) return
      if (!selections.get(config.deviceId)) return
      logger.warn(
        `The port of device ${config.deviceId} changed in the config, so its selected adapter ` +
          'is not used any more'
      )
    },
    select(deviceId, selector) {
      const result = last.then(() => change(deviceId, selector))
      last = result.catch(() => undefined)
      return result
    },
  }
}
