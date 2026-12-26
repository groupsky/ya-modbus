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
  /** The devices of the config, with the connections to use now */
  getDevices: () => readonly DeviceConfig[],
  onChange: (ports: UsbSerialPort[]) => void
): {
  /** Set the connection of a device. The function that it returns takes this back. */
  set: (deviceId: string, connection: DeviceConnection) => () => void
  remove: (deviceId: string) => void
  /** Go back to the devices of the config */
  reset: () => void
} {
  const ports = new Map<string, UsbSerialPort>()
  const store = (deviceId: string, port: UsbSerialPort | undefined): void => {
    // Nothing to tell for a device without a USB port, as before and after it is added
    if (ports.get(deviceId) === port) return
    if (port) ports.set(deviceId, port)
    else ports.delete(deviceId)
    onChange([...ports.values()])
  }
  const addConfigured = (): void => {
    for (const { deviceId, connection } of getDevices()) store(deviceId, usbPortOf(connection))
  }
  addConfigured()

  return {
    set(deviceId, connection) {
      const previous = ports.get(deviceId)
      store(deviceId, usbPortOf(connection))
      return () => store(deviceId, previous)
    },
    remove: (deviceId) => store(deviceId, undefined),
    reset() {
      for (const deviceId of [...ports.keys()]) store(deviceId, undefined)
      addConfigured()
    },
  }
}
