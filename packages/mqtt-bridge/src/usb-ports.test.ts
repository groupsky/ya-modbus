import type { SerialPortMatch } from '@ya-modbus/transport'

import type { DeviceConnection } from './types.js'
import { findWideUsbPorts } from './usb-ports.js'

const LEFT = 'pci-0000:00:14.0-usb-0:1:1.0-port0'
const RIGHT = 'pci-0000:00:14.0-usb-0:2:1.0-port0'
const usb = { vendorId: '1a86', productId: '7523' }
const rtu = (port: string | SerialPortMatch): DeviceConnection => ({
  type: 'rtu',
  port: typeof port === 'string' ? port : { usb: port },
  slaveId: 1,
})

describe('findWideUsbPorts', () => {
  it.each<{ name: string; ports: (string | SerialPortMatch)[]; wide: SerialPortMatch[] }>([
    { name: 'a device with a location', ports: [usb, { ...usb, location: LEFT }], wide: [usb] },
    {
      name: 'a device with the same serial number and a location',
      ports: [
        { ...usb, serialNumber: '0001', location: LEFT },
        { ...usb, serialNumber: '0001' },
      ],
      wide: [{ ...usb, serialNumber: '0001' }],
    },
    {
      name: 'a device that writes the IDs in another way',
      ports: [usb, { vendorId: '0x1A86', productId: '7523', serialNumber: 'A1' }],
      wide: [usb],
    },
    { name: 'the same identity', ports: [usb, { ...usb, vendorId: '1A86' }], wide: [] },
    {
      name: 'another location',
      ports: [
        { ...usb, location: LEFT },
        { ...usb, location: RIGHT },
      ],
      wide: [],
    },
    {
      name: 'another product',
      ports: [usb, { ...usb, productId: '5523', location: LEFT }],
      wide: [],
    },
    { name: 'a path', ports: [usb, `/dev/serial/by-path/${LEFT}`], wide: [] },
  ])('finds the identities that need a selection next to $name', ({ ports, wide }) => {
    const tcp: DeviceConnection = { type: 'tcp', host: '192.0.2.1', slaveId: 1 }

    expect(findWideUsbPorts([tcp, ...ports.map(rtu)])).toEqual(
      wide.map((match) => ({ usb: match }))
    )
  })
})
