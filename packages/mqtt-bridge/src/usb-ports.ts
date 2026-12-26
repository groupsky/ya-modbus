import type { UsbSerialPort } from '@ya-modbus/transport'

import type { DeviceConfig, DeviceConnection } from './types.js'

/** The USB identity in the `port` of a serial connection, or undefined for a path or TCP */
export const usbPortOf = (connection: DeviceConnection): UsbSerialPort | undefined =>
  connection.type === 'rtu' && typeof connection.port === 'object' ? connection.port : undefined

/**
 * The USB identities of all devices, also of disabled ones and of those in the config that are not
 * added yet. A device must not open the adapter that belongs to another device.
 */
export function createKnownPorts(
  devices: readonly DeviceConfig[],
  onChange: (ports: UsbSerialPort[]) => void
): {
  /** Set the connection of a device. Undefined forgets the device. */
  set: (deviceId: string, connection: DeviceConnection | undefined) => void
  /** Go back to the devices of the config */
  reset: () => void
} {
  const ports = new Map<string, UsbSerialPort>()

  const store = (deviceId: string, connection: DeviceConnection | undefined): boolean => {
    const port = connection && usbPortOf(connection)
    if (port) ports.set(deviceId, port)
    else return ports.delete(deviceId)
    return true
  }
  const reset = (): void => {
    const changed = ports.size > 0
    ports.clear()
    for (const { deviceId, connection } of devices) store(deviceId, connection)
    if (changed || ports.size > 0) onChange([...ports.values()])
  }
  reset()

  return {
    set(deviceId, connection) {
      if (store(deviceId, connection)) onChange([...ports.values()])
    },
    reset,
  }
}
