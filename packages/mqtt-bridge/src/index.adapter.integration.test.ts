import { EventEmitter } from 'node:events'

import { jest } from '@jest/globals'
import { loadDriver } from '@ya-modbus/driver-loader'
import type * as DriverLoaderModule from '@ya-modbus/driver-loader'
import type { SerialPortInfo, SerialPortMatch } from '@ya-modbus/transport'
import type { Client } from 'aedes'

import type * as SerialPortsModule from '../../transport/src/serial-ports.js'
import { listSerialPorts } from '../../transport/src/serial-ports.js'

import type { DeviceConfig, MqttBridge } from './types.js'
import {
  createMockDriver,
  createTestBridgeConfig,
  startTestBroker,
  withTimeout,
  type TestBroker,
} from './utils/test-utils.js'

import { createBridge } from './index.js'

// The real bridge and transport, with fake serial ports
jest.mock('modbus-serial')
jest.mock('../../transport/src/serial-ports.js', () => ({
  ...jest.requireActual<typeof SerialPortsModule>('../../transport/src/serial-ports.js'),
  listSerialPorts: jest.fn(),
}))
jest.mock('@ya-modbus/driver-loader', () => ({
  ...jest.requireActual<typeof DriverLoaderModule>('@ya-modbus/driver-loader'),
  loadDriver: jest.fn(),
}))

const LEFT = 'pci-0000:00:14.0-usb-0:1:1.0-port0'
const RIGHT = 'pci-0000:00:14.0-usb-0:2:1.0-port0'
const usb = { vendorId: '1a86', productId: '7523' }

const adapter = (path: string, location: string): SerialPortInfo => ({
  path,
  ...usb,
  locations: [location],
})

const meter = (deviceId: string, port: string | SerialPortMatch): DeviceConfig => ({
  deviceId,
  driver: 'test',
  connection: {
    type: 'rtu',
    port: typeof port === 'string' ? port : { usb: port },
    baudRate: 9600,
    slaveId: 1,
    attempts: 1,
  },
  polling: { interval: 100, retryBackoff: 100, maxRetryBackoff: 100 },
})

interface Message {
  topic: string
  retain: boolean
  payload: Record<string, unknown> | ''
}

describe('Bridge with the USB identity of an adapter', () => {
  let broker: TestBroker
  let bridge: MqttBridge
  let opened: string[]
  let clients: (EventEmitter & { isOpen: boolean })[]
  let messages: Message[]
  let changed: EventEmitter

  const plugged = (...ports: SerialPortInfo[]): void => {
    jest.mocked(listSerialPorts).mockResolvedValue(ports)
  }

  /** Wait until a message matches, also one that came before */
  const waitFor = async (condition: (message: Message) => boolean): Promise<Message> => {
    let check: () => void = () => undefined
    const found = new Promise<Message>((resolve) => {
      check = () => {
        const message = messages.find(condition)
        if (message) resolve(message)
      }
      changed.on('message', check)
      check()
    })
    return withTimeout(found, 5000, () => JSON.stringify(messages.slice(-10))).finally(() =>
      changed.off('message', check)
    )
  }
  const waitForAdapter = (deviceId: string, state: string): Promise<Message> =>
    waitFor(
      ({ topic, payload }) =>
        topic === `modbus/${deviceId}/adapter` && payload !== '' && payload['state'] === state
    )

  beforeEach(async () => {
    jest.mocked(listSerialPorts).mockReset()
    opened = []
    clients = []
    messages = []
    changed = new EventEmitter()
    jest.spyOn(console, 'info').mockImplementation(() => undefined)
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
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
    jest.mocked(loadDriver).mockResolvedValue({
      createDriver: ({ transport }) => {
        const driver = createMockDriver()
        Object.assign(driver.dataPoints, [{ id: 'power', type: 'number' }])
        driver.readDataPoints.mockImplementation(async () => ({
          power: (await transport.readHoldingRegisters(0, 1)).readUInt16BE(),
        }))
        return Promise.resolve(driver)
      },
    })

    broker = await startTestBroker()
    broker.broker.on('publish', ({ topic, payload, retain }) => {
      if (!topic.startsWith('modbus/')) return
      const text = payload.toString()
      messages.push({
        topic,
        retain,
        payload: text.startsWith('{') ? (JSON.parse(text) as Record<string, unknown>) : '',
      })
      changed.emit('message')
    })
    bridge = createBridge(
      createTestBridgeConfig(broker, { mqtt: { url: broker.url, reconnectPeriod: 20 } })
    )
  })

  afterEach(async () => {
    await bridge.stop()
    await broker.close()
    jest.restoreAllMocks()
  })

  test('publishes the candidates and opens no port when several adapters match', async () => {
    const candidates = [adapter('/dev/ttyUSB0', LEFT), adapter('/dev/ttyUSB1', RIGHT)]
    plugged(...candidates)
    await bridge.start()

    await bridge.addDevice(meter('meter1', usb))

    const message = await waitForAdapter('meter1', 'ambiguous')
    expect(message).toEqual({
      topic: 'modbus/meter1/adapter',
      retain: true,
      payload: {
        deviceId: 'meter1',
        timestamp: expect.any(Number),
        state: 'ambiguous',
        candidates,
      },
    })
    expect(bridge.getDevice('meter1')).toMatchObject({
      state: 'error',
      errors: [expect.stringContaining('2 serial ports match: /dev/ttyUSB0')],
    })
    expect(opened).toEqual([])

    await bridge.removeDevice('meter1')
    await waitFor(
      ({ topic, payload, retain }) => topic === 'modbus/meter1/adapter' && payload === '' && retain
    )
  })

  test('follows an adapter that is unplugged and comes back under another path', async () => {
    plugged(adapter('/dev/ttyUSB0', LEFT), adapter('/dev/ttyUSB1', RIGHT))
    await bridge.start()
    await bridge.addDevice(meter('meter1', { ...usb, location: RIGHT }))
    const first = await waitForAdapter('meter1', 'resolved')
    expect(first.payload).toMatchObject({ adapter: adapter('/dev/ttyUSB1', RIGHT) })
    expect(console.info).toHaveBeenCalledWith(
      `Device meter1 found its adapter: /dev/ttyUSB1 (${RIGHT})`
    )

    const other = adapter('/dev/ttyUSB0', LEFT)
    plugged(other)
    clients[0]!.isOpen = false
    clients[0]!.emit('close')
    const missing = await waitForAdapter('meter1', 'not-found')
    expect(missing.payload).toMatchObject({ candidates: [other] })

    messages = []
    plugged(other, adapter('/dev/ttyUSB5', RIGHT))
    const second = await waitForAdapter('meter1', 'resolved')
    expect(second.payload).toMatchObject({ adapter: adapter('/dev/ttyUSB5', RIGHT) })
    await waitFor(({ topic }) => topic === 'modbus/meter1/data')
    expect(opened).toEqual(['/dev/ttyUSB1', '/dev/ttyUSB5'])
  })

  // The adapter of meter1 is missing. The one that is left belongs to meter2.
  describe('next to the adapter of another device', () => {
    const wide = meter('meter1', usb)
    const narrow = meter('meter2', { ...usb, location: RIGHT })

    beforeEach(() => {
      plugged(adapter('/dev/ttyUSB1', RIGHT))
    })

    test('does not open it when the other device is later in the config', async () => {
      bridge = createBridge(createTestBridgeConfig(broker, { devices: [wide, narrow] }))
      await bridge.start()
      await bridge.addDevice(wide)
      await bridge.addDevice(narrow)

      await waitForAdapter('meter1', 'ambiguous')
      await waitFor(({ topic }) => topic === 'modbus/meter2/data')
      expect(opened).toEqual(['/dev/ttyUSB1'])
      expect(messages.map(({ topic }) => topic)).not.toContain('modbus/meter1/data')
    })

    test('does not open it when the other device is disabled', async () => {
      await bridge.start()
      await bridge.addDevice({ ...narrow, enabled: false })
      await bridge.addDevice(wide)

      await waitForAdapter('meter1', 'ambiguous')
      expect(opened).toEqual([])
    })

    test('gives it up when the other device is added, and gets it when that is removed', async () => {
      await bridge.start()
      await bridge.addDevice(wide)
      await waitFor(({ topic }) => topic === 'modbus/meter1/data')

      // Rejected: it must not change anything for meter1
      await expect(bridge.addDevice({ ...narrow, deviceId: 'meter1' })).rejects.toThrow(
        'already exists'
      )
      expect(bridge.getDevice('meter1')?.state).toBe('connected')

      await bridge.addDevice({ ...narrow, enabled: false })
      await waitForAdapter('meter1', 'ambiguous')
      messages = []
      await bridge.removeDevice('meter2')
      await waitFor(({ topic }) => topic === 'modbus/meter1/data')
      expect(opened).toEqual(['/dev/ttyUSB1', '/dev/ttyUSB1'])
    })

    test('does not remember devices that were not added', async () => {
      await bridge.start()
      jest.mocked(loadDriver).mockRejectedValueOnce(new Error('broken driver'))
      await expect(bridge.addDevice(narrow)).rejects.toThrow('broken driver')
      // Rejected only after its driver is loaded
      await bridge.addDevice({ ...narrow, deviceId: 'meter3' })
      const { connection } = narrow
      await expect(
        bridge.addDevice({ ...narrow, connection: { ...connection, pollOrder: 'fixed' } })
      ).rejects.toThrow('must have the same connection.pollOrder')
      await bridge.removeDevice('meter3')

      await bridge.addDevice(wide)

      expect((await waitForAdapter('meter1', 'resolved')).retain).toBe(true)
    })

    test('keeps the adapter of a config device that failed to load', async () => {
      bridge = createBridge(createTestBridgeConfig(broker, { devices: [wide, narrow] }))
      await bridge.start()
      jest.mocked(loadDriver).mockRejectedValueOnce(new Error('broken driver'))
      await expect(bridge.addDevice(narrow)).rejects.toThrow('broken driver')

      await bridge.addDevice(wide)

      await waitForAdapter('meter1', 'ambiguous')
      expect(opened).toEqual([])
    })

    test('forgets the devices of the first run after a stop and a new start', async () => {
      await bridge.start()
      await bridge.addDevice(narrow)
      await bridge.stop()
      await bridge.start()

      await bridge.addDevice(wide)

      expect((await waitForAdapter('meter1', 'resolved')).retain).toBe(true)
    })
  })

  test('publishes the adapter only when it changes, and again after a reconnect', async () => {
    plugged({ path: 'COM3', ...usb, locations: [] })
    const connected = new Promise<Client>((resolve) => broker.broker.once('client', resolve))
    await bridge.start()
    await bridge.addDevice(meter('meter1', usb))
    await waitFor(({ topic }) => topic === 'modbus/meter1/data')
    const count = (): number =>
      messages.filter(({ topic }) => topic === 'modbus/meter1/adapter').length
    expect(count()).toBe(1)

    messages = []
    ;(await connected).close()
    await waitForAdapter('meter1', 'resolved')

    expect(count()).toBe(1)
    expect(console.info).toHaveBeenCalledWith('Device meter1 found its adapter: COM3')
  })

  test('a device with a path uses the same topics as before', async () => {
    await bridge.start()
    await bridge.addDevice(meter('meter1', '/dev/ttyUSB0'))
    await waitFor(({ topic }) => topic === 'modbus/meter1/data')
    await bridge.removeDevice('meter1')
    await waitFor(({ topic, payload }) => topic === 'modbus/meter1/status' && payload === '')

    expect([...new Set(messages.map(({ topic }) => topic))].sort()).toEqual([
      'modbus/bridge/status',
      'modbus/meter1/data',
      'modbus/meter1/status',
    ])
    expect(listSerialPorts).not.toHaveBeenCalled()
  })
})
