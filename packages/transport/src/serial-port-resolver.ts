/**
 * Find the device path of a serial port that is given by its USB identity
 */

import {
  listSerialPorts,
  matchSerialPorts,
  normalizeSerialPortMatch,
  type SerialPortInfo,
  type SerialPortMatch,
} from './serial-ports.js'

/** A USB serial adapter, found by its USB identity each time the port is opened */
export interface UsbSerialPort {
  usb: SerialPortMatch
}

/** A device path (for example `/dev/ttyUSB0` or `COM1`), or a USB serial adapter */
export type SerialPort = string | UsbSerialPort

/**
 * Several serial ports match, or matched before, or the only one belongs to another device. The
 * caller must not guess: the wrong one is another bus.
 */
export class AmbiguousPortError extends Error {
  override readonly name = 'AmbiguousPortError'

  constructor(
    message: string,
    /** The ports that match */
    readonly candidates: readonly SerialPortInfo[]
  ) {
    super(message)
  }
}

/** No serial port matches */
export class PortNotFoundError extends Error {
  override readonly name = 'PortNotFoundError'

  constructor(
    message: string,
    /** Ports with the same vendor and product ID, but another serial number or location */
    readonly candidates: readonly SerialPortInfo[]
  ) {
    super(message)
  }
}

/**
 * Key that is the same for all ways to write the same port, for example `1A86` and `0x1a86`
 *
 * @throws Error if the vendor or product ID is not a USB ID
 */
export function serialPortKey(port: SerialPort): string {
  if (typeof port === 'string') return port
  const { vendorId, productId, serialNumber, location } = normalizeSerialPortMatch(port.usb)
  return `usb:${JSON.stringify([vendorId, productId, serialNumber ?? null, location ?? null])}`
}

/**
 * Name of a port for messages: the device path, or for example
 * `USB adapter 1a86:7523 (location pci-0000:00:14.0-usb-0:1.3:1.0-port0)`
 *
 * @throws Error if the vendor or product ID is not a USB ID
 */
export function describeSerialPort(port: SerialPort): string {
  if (typeof port === 'string') return port
  const { vendorId, productId, serialNumber, location } = normalizeSerialPortMatch(port.usb)
  const details = [
    ...(serialNumber === undefined ? [] : [`serial number ${serialNumber}`]),
    ...(location === undefined ? [] : [`location ${location}`]),
  ]
  return `USB adapter ${vendorId}:${productId}` + (details.length ? ` (${details.join(', ')})` : '')
}

const describeCandidate = ({ path, serialNumber, locations }: SerialPortInfo): string => {
  const details = [
    ...(serialNumber === undefined ? [] : [`serial number ${serialNumber}`]),
    ...(locations[0] === undefined ? [] : [`location ${locations[0]}`]),
  ]
  return details.length ? `${path} (${details.join(', ')})` : path
}

/** How well an identity names one adapter: by its USB port, by its serial number, or not at all */
const precision = ({ serialNumber, location }: SerialPortMatch): number =>
  location !== undefined ? 2 : serialNumber !== undefined ? 1 : 0

/**
 * True when an adapter that matches `port` also matches a more precise identity of another device
 *
 * For example a device with only the vendor and product ID, next to a device with a location. When
 * the adapter of the first device is missing, only the adapter of the second one matches. An
 * adapter without a known location can be at any location: udev adds the link a moment after the
 * adapter is plugged in, and a container can have no links.
 */
export function isTakenByOther(
  adapter: SerialPortInfo,
  port: UsbSerialPort,
  others: readonly UsbSerialPort[]
): boolean {
  return others.some(({ usb }) => {
    if (precision(usb) <= precision(port.usb)) return false
    const { location: _, ...identity } = usb
    const match = adapter.locations.length === 0 ? identity : usb
    return matchSerialPorts([adapter], match).length > 0
  })
}

/** Result of the last search for a USB adapter */
export type PortResolution =
  | { state: 'resolved'; adapter: SerialPortInfo }
  /** Several adapters match, or the one that matches is not safe to open (see AmbiguousPortError) */
  | { state: 'ambiguous'; candidates: readonly SerialPortInfo[] }
  /** No adapter matches. The candidates have the same vendor and product ID. */
  | { state: 'not-found'; candidates: readonly SerialPortInfo[] }

export interface PortResolverOptions {
  /**
   * Keys (see serialPortKey) of the ports that matched several adapters. Give the same set to all
   * resolvers of one program, so that a new resolver does not forget it.
   */
  ambiguous?: Set<string>
  /** Lists the serial ports (default: listSerialPorts) */
  listPorts?: () => Promise<SerialPortInfo[]>
  /** True when an adapter that matches belongs to another device, so it is not opened */
  isTaken?: (adapter: SerialPortInfo) => boolean
  /** Called with the result of each search for a USB adapter */
  onResolution?: (resolution: PortResolution) => void
}

/**
 * Make a function that finds the device path of a USB adapter. Call it for each open: the path
 * changes when the adapter is plugged in again.
 *
 * The USB identity must match exactly one port. When several ports matched once, the function never picks the one that is
 * left later: after a USB problem the wrong adapter can come back first.
 *
 * @param port - USB identity
 * @returns Function that rejects with an AmbiguousPortError or a PortNotFoundError
 * @throws Error if the vendor or product ID is not a USB ID
 */
export function createPortResolver(
  port: UsbSerialPort,
  {
    ambiguous = new Set<string>(),
    listPorts = listSerialPorts,
    isTaken,
    onResolution,
  }: PortResolverOptions = {}
): () => Promise<string> {
  const match = normalizeSerialPortMatch(port.usb)
  const unset = match.serialNumber === undefined ? 'serialNumber or location' : 'location'
  const hint = `. Set ${unset} to select one`
  const key = serialPortKey(port)
  const names = (candidates: SerialPortInfo[]): string =>
    candidates.map(describeCandidate).join(', ')

  return async () => {
    const ports = await listPorts()
    const matches = matchSerialPorts(ports, match)
    const [adapter] = matches

    if (!adapter) {
      const { vendorId, productId } = match
      const candidates = matchSerialPorts(ports, { vendorId, productId })
      onResolution?.({ state: 'not-found', candidates })
      throw new PortNotFoundError(
        'No serial port matches' +
          (candidates.length ? `. Ports with the same USB IDs: ${names(candidates)}` : ''),
        candidates
      )
    }

    let problem: string | undefined
    if (matches.length > 1) {
      ambiguous.add(key)
      problem = `${matches.length} serial ports match: ${names(matches)}`
    } else if (ambiguous.has(key)) {
      problem = `Only ${names(matches)} matches now, but several serial ports matched before`
    } else if (isTaken?.(adapter)) {
      problem = `Only ${names(matches)} matches, and it belongs to another device`
    }
    if (problem !== undefined) {
      onResolution?.({ state: 'ambiguous', candidates: matches })
      throw new AmbiguousPortError(problem + hint, matches)
    }

    onResolution?.({ state: 'resolved', adapter })
    return adapter.path
  }
}
