import { EventEmitter } from 'node:events'

import type * as SerialPorts from './serial-ports.js'

import {
  createTransport,
  listSerialPorts,
  TransportManager,
  type ModbusError,
  type RTUConfig,
  type SerialPortInfo,
} from './index.js'

jest.mock('modbus-serial')
jest.mock('./serial-ports.js', () => ({
  ...jest.requireActual<typeof SerialPorts>('./serial-ports.js'),
  listSerialPorts: jest.fn(),
}))

const adapter = (path: string, location: string, serialNumber?: string): SerialPortInfo => ({
  path,
  vendorId: '1a86',
  productId: '7523',
  ...(serialNumber === undefined ? {} : { serialNumber }),
  locations: [location],
})

const LEFT = 'pci-0000:00:14.0-usb-0:1:1.0-port0'
const RIGHT = 'pci-0000:00:14.0-usb-0:2:1.0-port0'
const usb = { vendorId: '1a86', productId: '7523' }

const rtu = (port: RTUConfig['port'], slaveId = 1): RTUConfig => ({
  port,
  baudRate: 9600,
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
  slaveId,
  maxRetries: 1,
})

describe('A serial port given by its USB identity', () => {
  let clients: (EventEmitter & { isOpen: boolean })[]
  let opened: string[]
  let manager: TransportManager

  const plugged = (...ports: SerialPortInfo[]): void => {
    jest.mocked(listSerialPorts).mockResolvedValue(ports)
  }

  const lose = (): void => {
    const client = clients.at(-1)
    if (client) client.isOpen = false
    client?.emit('close')
  }

  beforeEach(() => {
    jest.useFakeTimers()
    jest.mocked(listSerialPorts).mockReset()
    clients = []
    opened = []
    jest.requireMock<jest.Mock>('modbus-serial').mockImplementation(() => {
      const client = Object.assign(new EventEmitter(), {
        isOpen: true,
        connectRTUBuffered: (path: string) => {
          opened.push(path)
          return Promise.resolve()
        },
        setID: jest.fn(),
        setTimeout: jest.fn(),
        close: (callback: () => void) => callback(),
        readHoldingRegisters: () => Promise.resolve({ buffer: Buffer.from([0, 42]) }),
      })
      clients.push(client)
      return client
    })
    manager = new TransportManager({ startLost: true })
  })

  afterEach(async () => {
    await manager.closeAll()
    jest.useRealTimers()
  })

  test('is found again under a new path after the adapter was unplugged', async () => {
    plugged(adapter('/dev/ttyUSB0', LEFT), adapter('/dev/ttyUSB1', RIGHT))
    const transport = await manager.getTransport(rtu({ usb: { ...usb, location: RIGHT } }))

    lose()
    // The two adapters have changed their paths
    plugged(adapter('/dev/ttyUSB1', LEFT), adapter('/dev/ttyUSB0', RIGHT))
    jest.advanceTimersByTime(1000)
    await transport.readHoldingRegisters(0, 1)

    expect(opened).toEqual(['/dev/ttyUSB1', '/dev/ttyUSB0'])
    expect(manager.getPortResolution(rtu({ usb: { ...usb, location: RIGHT } }))).toEqual({
      state: 'resolved',
      adapter: adapter('/dev/ttyUSB0', RIGHT),
    })
  })

  test('opens no port when several adapters match, also when one of them is unplugged later', async () => {
    const both = [adapter('/dev/ttyUSB0', LEFT), adapter('/dev/ttyUSB1', RIGHT)]
    plugged(...both)
    const config = rtu({ usb })
    const transport = await manager.getTransport(config)

    const error = manager.getConnectionError(config)
    expect(error?.message).toBe(
      'Could not open USB adapter 1a86:7523: 2 serial ports match: ' +
        `/dev/ttyUSB0 (location ${LEFT}), /dev/ttyUSB1 (location ${RIGHT}). ` +
        'Set serialNumber or location to select one'
    )
    expect(error?.cause).toMatchObject({ name: 'AmbiguousPortError', candidates: both })

    // The adapter that is left can be the wrong one
    plugged(adapter('/dev/ttyUSB1', RIGHT))
    jest.advanceTimersByTime(1000)
    await expect(transport.readHoldingRegisters(0, 1)).rejects.toThrow(
      `Only /dev/ttyUSB1 (location ${RIGHT}) matches now, but it can be the wrong one: other adapters match too`
    )
    expect(opened).toEqual([])
  })

  test('stays ambiguous for a new device after an open that failed', async () => {
    manager = new TransportManager()
    plugged(adapter('/dev/ttyUSB0', LEFT), adapter('/dev/ttyUSB1', RIGHT))
    await expect(manager.getTransport(rtu({ usb }))).rejects.toThrow('2 serial ports match')

    plugged(adapter('/dev/ttyUSB1', RIGHT))
    await expect(manager.getTransport(rtu({ usb }))).rejects.toMatchObject({
      name: 'AmbiguousPortError',
      candidates: [adapter('/dev/ttyUSB1', RIGHT)],
    })
    // The location selects it
    await manager.getTransport(rtu({ usb: { ...usb, location: RIGHT } }))
    expect(opened).toEqual(['/dev/ttyUSB1'])
  })

  test('is not opened after markAmbiguous, also when one adapter matches', async () => {
    const config = rtu({ usb })
    expect(manager.getPortResolution(config)).toBeUndefined()
    manager.markAmbiguous({ usb: { ...usb, vendorId: '0x1A86' } })
    plugged(adapter('/dev/ttyUSB0', LEFT))

    await manager.getTransport(config)

    expect(opened).toEqual([])
    expect(manager.getPortResolution(config)).toEqual({
      state: 'ambiguous',
      candidates: [adapter('/dev/ttyUSB0', LEFT)],
    })
  })

  test('is opened when the missing adapter is plugged in', async () => {
    const other = adapter('/dev/ttyUSB0', LEFT, 'B2')
    plugged(other, { path: '/dev/ttyS0', locations: [] })
    const config = rtu({ usb: { ...usb, serialNumber: 'A1' } })
    const transport = await manager.getTransport(config)

    const error = manager.getConnectionError(config)
    expect(error?.message).toBe(
      'Could not open USB adapter 1a86:7523 (serial number A1): No serial port matches. ' +
        `Ports with the same USB IDs: /dev/ttyUSB0 (serial number B2, location ${LEFT})`
    )
    expect(error?.cause).toMatchObject({ name: 'PortNotFoundError', candidates: [other] })
    expect(manager.getPortResolution(config)).toEqual({ state: 'not-found', candidates: [other] })

    plugged(other, adapter('/dev/ttyUSB1', RIGHT, 'A1'))
    jest.advanceTimersByTime(1000)
    await transport.readHoldingRegisters(0, 1)
    expect(opened).toEqual(['/dev/ttyUSB1'])
  })

  test('is one connection for devices that write the same identity in another way', async () => {
    plugged(adapter('/dev/ttyUSB0', LEFT))

    await manager.getTransport(rtu({ usb: { ...usb, location: LEFT } }, 1))
    await manager.getTransport(
      rtu(
        {
          usb: {
            vendorId: '0x1A86',
            productId: '7523',
            location: `/dev/serial/by-path/${LEFT}`,
          },
        },
        2
      )
    )

    expect(opened).toEqual(['/dev/ttyUSB0'])
  })

  test('is looked up again by createTransport after a loss', async () => {
    plugged(adapter('/dev/ttyUSB0', LEFT))
    const transport = await createTransport(rtu({ usb: { ...usb, location: LEFT } }))

    lose()
    plugged(adapter('/dev/ttyUSB3', LEFT))
    jest.advanceTimersByTime(1000)
    await transport.readHoldingRegisters(0, 1)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB3'])
  })

  test('works with createTransport, and names the adapter in the error of a request', async () => {
    plugged(adapter('/dev/ttyUSB0', LEFT))
    const transport = await createTransport(rtu({ usb }))
    expect(opened).toEqual(['/dev/ttyUSB0'])

    lose()
    await expect(transport.readHoldingRegisters(0, 1)).rejects.toThrow(
      'Connection to USB adapter 1a86:7523 lost: port closed (USB adapter 1a86:7523 9600 8N1, slave 1,'
    )
  })

  test('rejects createTransport when no adapter matches', async () => {
    plugged({ path: '/dev/ttyS0', locations: [] })

    const error = await createTransport(rtu({ usb })).catch((e: unknown) => e as ModbusError)

    expect(error).toMatchObject({
      name: 'PortNotFoundError',
      message: 'No serial port matches',
      candidates: [],
    })
  })

  test('names a port without a location by its path only', async () => {
    plugged({ path: 'COM3', ...usb, locations: [] }, { path: 'COM4', ...usb, locations: [] })

    await expect(createTransport(rtu({ usb }))).rejects.toThrow('2 serial ports match: COM3, COM4')
  })

  test('asks for the location when adapters have the same serial number', async () => {
    plugged(adapter('/dev/ttyUSB0', LEFT, '0001'), adapter('/dev/ttyUSB1', RIGHT, '0001'))

    await expect(createTransport(rtu({ usb: { ...usb, serialNumber: '0001' } }))).rejects.toThrow(
      /^2 serial ports match: .*\. Set location to select one$/
    )
  })

  // startLost must not hide it: it never gets better
  test.each([
    ['vendor', { ...usb, vendorId: 'ttyUSB0' }],
    ['product', { ...usb, productId: '' }],
  ])('rejects an invalid %s ID at once', async (name, match) => {
    await expect(manager.getTransport(rtu({ usb: match }))).rejects.toThrow(
      `Invalid USB ${name} ID`
    )
  })

  test('does not list the ports for a device path', async () => {
    await manager.getTransport(rtu('/dev/ttyUSB7'))
    await createTransport(rtu('/dev/ttyUSB8'))
    expect(manager.getPortResolution(rtu('/dev/ttyUSB7'))).toBeUndefined()

    expect(opened).toEqual(['/dev/ttyUSB7', '/dev/ttyUSB8'])
    expect(listSerialPorts).not.toHaveBeenCalled()
  })
})
