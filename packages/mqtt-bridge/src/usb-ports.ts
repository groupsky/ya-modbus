import type { SerialPort, UsbSerialPort } from '@ya-modbus/transport'

import type { DeviceConfig, DeviceConnection, UsbPortConfig } from './types.js'

/** The USB identity in the `port` of a serial connection, or undefined for a path or TCP */
export const usbPortOf = (connection: DeviceConnection): UsbPortConfig | undefined =>
  connection.type === 'rtu' && typeof connection.port === 'object' ? connection.port : undefined

const portOf = (connection: DeviceConnection): SerialPort | undefined =>
  connection.type === 'rtu' ? connection.port : undefined

/**
 * The serial ports of all devices, also of disabled ones and of those in the config that are not
 * added yet. A device must not open the adapter that belongs to another device. `onChange` gets the
 * USB identities.
 */
export function createKnownPorts(
  /** The devices of the config, with the connections to use now */
  getDevices: () => readonly DeviceConfig[],
  onChange: (ports: UsbSerialPort[]) => void
): {
  /** Set the connection of a device. The function that it returns takes this back. */
  set: (deviceId: string, connection: DeviceConnection) => () => void
  /** Also count this port until the function that it returns is called */
  hold: (port: UsbSerialPort) => () => void
  /** The device paths and USB identities of the other devices, by device ID */
  others: (deviceId: string) => [deviceId: string, port: SerialPort][]
  remove: (deviceId: string) => void
  /** Go back to the devices of the config */
  reset: () => void
} {
  const ports = new Map<string, SerialPort>()
  const held = new Set<UsbSerialPort>()
  const report = (): void =>
    onChange([...ports.values(), ...held].filter((port) => typeof port !== 'string'))
  const store = (deviceId: string, port: SerialPort | undefined): void => {
    const previous = ports.get(deviceId)
    if (previous === port) return
    if (port) ports.set(deviceId, port)
    else ports.delete(deviceId)
    // Nothing to tell for a device without a USB port, as before and after it is added
    if (typeof port === 'object' || typeof previous === 'object') report()
  }
  const addConfigured = (): void => {
    for (const { deviceId, connection } of getDevices()) store(deviceId, portOf(connection))
  }
  addConfigured()

  return {
    set(deviceId, connection) {
      const previous = ports.get(deviceId)
      store(deviceId, portOf(connection))
      return () => store(deviceId, previous)
    },
    hold(port) {
      held.add(port)
      report()
      return () => {
        held.delete(port)
        report()
      }
    },
    others: (deviceId) => [...ports].filter(([id]) => id !== deviceId),
    remove: (deviceId) => store(deviceId, undefined),
    reset() {
      for (const deviceId of [...ports.keys()]) store(deviceId, undefined)
      addConfigured()
    },
  }
}
