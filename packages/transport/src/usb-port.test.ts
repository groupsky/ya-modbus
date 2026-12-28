import { EventEmitter } from 'node:events'

import type * as SerialPorts from './serial-ports.js'

import {
  createTransport,
  listSerialPorts,
  TransportManager,
  type ModbusError,
  type RTUConfig,
  type SerialPortInfo,
  type UsbSerialPort,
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
  let clients: (EventEmitter & { isOpen: boolean; close: (callback: () => void) => void })[]
  let opened: string[]
  let connectError: Error | undefined
  let onOpen: () => void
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
    connectError = undefined
    onOpen = () => undefined
    jest.requireMock<jest.Mock>('modbus-serial').mockImplementation(() => {
      const client = Object.assign(new EventEmitter(), {
        isOpen: true,
        connectRTUBuffered: (path: string) => {
          opened.push(path)
          onOpen()
          return connectError ? Promise.reject(connectError) : Promise.resolve()
        },
        setID: jest.fn(),
        setTimeout: jest.fn(),
        close: (callback: () => void) => {
          client.isOpen = false
          callback()
        },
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
      `Only /dev/ttyUSB1 (location ${RIGHT}) matches now, but several serial ports matched before`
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

  describe('next to other devices', () => {
    const at = (location: string): SerialPortInfo => adapter('/dev/ttyUSB1', location, '0001')
    const byIds: UsbSerialPort = { usb }
    const bySerial: UsbSerialPort = { usb: { ...usb, serialNumber: '0001' } }
    const byLocation: UsbSerialPort = { usb: { ...usb, location: RIGHT } }

    test.each<{ name: string; port: UsbSerialPort; other: UsbSerialPort; taken: boolean }>([
      { name: 'IDs only, other has a serial number', port: byIds, other: bySerial, taken: true },
      { name: 'IDs only, other has a location', port: byIds, other: byLocation, taken: true },
      { name: 'serial number, other a location', port: bySerial, other: byLocation, taken: true },
      { name: 'location, other a serial number', port: byLocation, other: bySerial, taken: false },
      { name: 'the same identity', port: byIds, other: byIds, taken: false },
      {
        name: 'other has another location',
        port: byIds,
        other: { usb: { ...usb, location: LEFT } },
        taken: false,
      },
    ])('opens the only adapter unless it belongs to another one: $name', async (row) => {
      plugged(at(RIGHT))
      manager.setKnownPorts([row.port, row.other])
      const config = rtu(row.port)

      await manager.getTransport(config)

      expect(opened).toEqual(row.taken ? [] : ['/dev/ttyUSB1'])
      expect(manager.getPortResolution(config)?.state).toBe(row.taken ? 'ambiguous' : 'resolved')
    })

    // udev has not made the link yet, or a container has no links
    test.each<{ name: string; port: UsbSerialPort; taken: boolean }>([
      { name: 'IDs only', port: byIds, taken: true },
      { name: 'the serial number of the other', port: bySerial, taken: true },
      { name: 'another product', port: { usb: { ...usb, productId: '5523' } }, taken: false },
    ])('does not open an adapter without a location for $name', async ({ port, taken }) => {
      plugged({ path: '/dev/ttyUSB1', ...port.usb, serialNumber: '0001', locations: [] })
      manager.setKnownPorts([port, byLocation])

      await manager.getTransport(rtu(port))

      expect(opened).toEqual(taken ? [] : ['/dev/ttyUSB1'])
    })

    test.each([
      {
        name: 'belongs to another device now',
        change: () => manager.setKnownPorts([byIds, byLocation]),
        message: 'it belongs to another device',
      },
      {
        name: 'has another path now',
        change: () => plugged(adapter('/dev/ttyUSB4', RIGHT)),
        message: 'The adapter moved from /dev/ttyUSB1 to /dev/ttyUSB4 while its port was opened',
      },
    ])('closes a port when its adapter $name, after it was opened', async (row) => {
      plugged(at(RIGHT))
      onOpen = row.change
      const config = rtu(byIds)

      const transport = await manager.getTransport(config)

      expect(manager.getConnectionError(config)?.message).toContain(row.message)
      await expect(transport.readHoldingRegisters(0, 1)).rejects.toThrow(row.message)
      expect(clients).toHaveLength(1)
      expect(clients[0]!.isOpen).toBe(false)
      expect(() => clients[0]!.emit('error', new Error('port closed'))).not.toThrow()
    })

    test('accepts another device while the port of the first one never opened', async () => {
      plugged(at(RIGHT))
      connectError = new Error('Permission denied, cannot open /dev/ttyUSB1')
      const config = rtu(byIds)
      await manager.getTransport(config)

      manager.setKnownPorts([byIds, byLocation])

      expect(manager.getConnectionError(config)?.message).toContain('Permission denied')
    })

    test('closes the port when its adapter turns out to belong to another device', async () => {
      plugged(at(RIGHT))
      const wide = await manager.getTransport(rtu(byIds))
      const path = await manager.getTransport(rtu('/dev/ttyUSB7'))
      const close = jest.spyOn(clients[0]!, 'close')

      manager.setKnownPorts([byIds, byLocation])

      expect(close).toHaveBeenCalledTimes(1)
      await expect(wide.readHoldingRegisters(0, 1)).rejects.toThrow(
        'Connection to USB adapter 1a86:7523 lost: /dev/ttyUSB1 belongs to another device'
      )
      await expect(path.readHoldingRegisters(0, 1)).resolves.toBeDefined()
      jest.advanceTimersByTime(1000)
      await expect(wide.readHoldingRegisters(0, 1)).rejects.toThrow(
        `Only /dev/ttyUSB1 (serial number 0001, location ${RIGHT}) matches, and it belongs to another device. Set serialNumber or location to select one`
      )

      // Free again when the other device is removed
      manager.setKnownPorts([byIds])
      jest.advanceTimersByTime(2000)
      await expect(wide.readHoldingRegisters(0, 1)).resolves.toBeDefined()
      expect(opened).toEqual(['/dev/ttyUSB1', '/dev/ttyUSB7', '/dev/ttyUSB1'])

      // Nothing to close for a connection that is lost
      lose()
      expect(() => manager.setKnownPorts([byIds, byLocation])).not.toThrow()
    })

    test('waits until the port is closed before the other device opens it', async () => {
      plugged(at(RIGHT))
      await manager.getTransport(rtu(byIds))
      let closed: () => void = () => undefined
      clients[0]!.close = (callback) => {
        closed = callback
      }
      manager.setKnownPorts([byIds, byLocation])

      const other = manager.getTransport(rtu(byLocation))
      await jest.advanceTimersByTimeAsync(100)
      expect(opened).toEqual(['/dev/ttyUSB1'])
      closed()
      await other

      expect(opened).toEqual(['/dev/ttyUSB1', '/dev/ttyUSB1'])
    })

    test('remembers that several adapters had the same serial number', async () => {
      const other = adapter('/dev/ttyUSB0', LEFT, '0001')
      plugged(other, at(RIGHT), { path: '/dev/ttyS0', locations: [] })
      await manager.listPorts()

      plugged(other)
      const config = rtu({ usb: { ...usb, serialNumber: '0001' } })
      await manager.getTransport(config)

      expect(manager.getPortResolution(config)?.state).toBe('ambiguous')
    })

    test('remembers that a list had several adapters', async () => {
      manager.setKnownPorts([byIds, byLocation])
      plugged(at(LEFT), at(RIGHT))
      await expect(manager.listPorts()).resolves.toEqual([at(LEFT), at(RIGHT)])

      plugged(at(LEFT))
      await manager.getTransport(rtu(byIds))

      expect(manager.getPortResolution(rtu(byIds))?.state).toBe('ambiguous')
      expect(opened).toEqual([])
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

  // Devices with the same identity and other serial settings do not share a connection
  test('keeps its adapter when another connection finds several adapters', async () => {
    const works = rtu({ usb })
    const waits = { ...rtu({ usb }), baudRate: 4800 }
    plugged(adapter('/dev/ttyUSB0', LEFT))
    await manager.getTransport(works)

    plugged(adapter('/dev/ttyUSB0', LEFT), adapter('/dev/ttyUSB1', RIGHT))
    await manager.getTransport(waits)

    expect(manager.getConnectionError(works)).toBeUndefined()
    expect(manager.getPortResolution(works)).toEqual({
      state: 'resolved',
      adapter: adapter('/dev/ttyUSB0', LEFT),
    })
    expect(manager.getPortResolution(waits)?.state).toBe('ambiguous')

    // The adapter of the first one is still known, so another device can take it
    manager.setKnownPorts([{ usb }, { usb: { ...usb, location: LEFT } }])
    expect(manager.getConnectionError(works)?.message).toContain('belongs to another device')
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
