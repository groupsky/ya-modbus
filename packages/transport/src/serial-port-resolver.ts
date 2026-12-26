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

/** Several serial ports match. The caller must not guess: the wrong one is another bus. */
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

/**
 * Make a function that finds the device path of a port. Call it before each open: the path of a
 * USB adapter changes when it is plugged in again.
 *
 * A device path is returned as it is, without a look at the system. A USB identity must match
 * exactly one port. When several ports matched once, the function never picks the one that is
 * left later: after a USB problem the wrong adapter can come back first.
 *
 * @param port - Device path or USB identity
 * @param ambiguous - Keys of the ports that matched several adapters. Give the same set to all
 *   resolvers that open the ports of one program, so that a new resolver does not forget it.
 * @returns Function that rejects with an AmbiguousPortError or a PortNotFoundError
 * @throws Error if the vendor or product ID is not a USB ID
 */
export function createPortResolver(
  port: SerialPort,
  ambiguous = new Set<string>()
): () => Promise<string> {
  if (typeof port === 'string') return () => Promise.resolve(port)

  const match = normalizeSerialPortMatch(port.usb)
  const unset = match.serialNumber === undefined ? 'serialNumber or location' : 'location'
  const hint = `. Set ${unset} to select one`
  const key = serialPortKey(port)

  return async () => {
    const ports = await listSerialPorts()
    const matches = matchSerialPorts(ports, match)
    const names = (candidates: SerialPortInfo[]): string =>
      candidates.map(describeCandidate).join(', ')

    if (matches.length > 1) {
      ambiguous.add(key)
      throw new AmbiguousPortError(
        `${matches.length} serial ports match: ${names(matches)}${hint}`,
        matches
      )
    }
    const [found] = matches
    if (!found) {
      const { vendorId, productId } = match
      const candidates = matchSerialPorts(ports, { vendorId, productId })
      throw new PortNotFoundError(
        'No serial port matches' +
          (candidates.length ? `. Ports with the same USB IDs: ${names(candidates)}` : ''),
        candidates
      )
    }
    if (ambiguous.has(key)) {
      throw new AmbiguousPortError(
        `Only ${names(matches)} matches now, but several serial ports matched before${hint}`,
        matches
      )
    }
    return found.path
  }
}
