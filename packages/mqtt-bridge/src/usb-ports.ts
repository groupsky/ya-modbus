import {
  matchSerialPorts,
  normalizeSerialPortMatch,
  type SerialPortMatch,
  type UsbSerialPort,
} from '@ya-modbus/transport'

import type { DeviceConnection } from './types.js'

/** The USB identity in the `port` of a serial connection, or undefined for a path or TCP */
export const usbPortOf = (connection: DeviceConnection): UsbSerialPort | undefined =>
  connection.type === 'rtu' && typeof connection.port === 'object' ? connection.port : undefined

/** True when the first identity also selects every adapter of the second one, which is narrower */
const includesMatch = (wide: SerialPortMatch, narrow: SerialPortMatch): boolean => {
  const { vendorId, productId, serialNumber, location } = normalizeSerialPortMatch(narrow)
  // The narrow identity as a port, to compare it with the rules that select real ports
  const port = {
    path: '',
    vendorId,
    productId,
    ...(serialNumber === undefined ? {} : { serialNumber }),
    locations: location === undefined ? [] : [location],
  }
  return (
    matchSerialPorts([port], wide).length > 0 &&
    ((wide.serialNumber === undefined && serialNumber !== undefined) ||
      (wide.location === undefined && location !== undefined))
  )
}

/**
 * USB identities that also select the adapter of another device with a narrower identity
 *
 * For example a device with only the vendor and product ID, next to a device with the same IDs and
 * a location. When one adapter is missing, the first device would find the adapter of the second
 * one and read the wrong bus. So these identities need a selection, also when one adapter matches.
 */
export const findWideUsbPorts = (connections: readonly DeviceConnection[]): UsbSerialPort[] => {
  const ports = connections.map(usbPortOf).filter((port) => port !== undefined)
  return ports.filter((port) => ports.some((other) => includesMatch(port.usb, other.usb)))
}
