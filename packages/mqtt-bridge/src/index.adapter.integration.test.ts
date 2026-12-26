import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { jest } from '@jest/globals'
import { loadDriver } from '@ya-modbus/driver-loader'
import type * as DriverLoaderModule from '@ya-modbus/driver-loader'
import type { SerialPortInfo, SerialPortMatch } from '@ya-modbus/transport'
import type { Client } from 'aedes'

import type * as SerialPortsModule from '../../transport/src/serial-ports.js'
import { listSerialPorts } from '../../transport/src/serial-ports.js'

import type { DeviceConfig, MqttBridge, MqttBridgeConfig } from './types.js'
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
        close: (callback: () => void) => {
          client.isOpen = false
          callback()
        },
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

  describe('setDeviceAdapter', () => {
    const left = adapter('/dev/ttyUSB0', LEFT)
    const right = adapter('/dev/ttyUSB1', RIGHT)
    const meter1 = meter('meter1', usb)
    let stateDir: string
    let file: string

    const start = async (config: Partial<MqttBridgeConfig> = {}): Promise<void> => {
      bridge = createBridge(createTestBridgeConfig(broker, { stateDir, ...config }))
      await bridge.start()
    }
    const restart = async (config?: Partial<MqttBridgeConfig>): Promise<void> => {
      await bridge.stop()
      messages = []
      opened = []
      await start(config)
    }
    const waitForData = (deviceId = 'meter1'): Promise<Message> =>
      waitFor(({ topic }) => topic === `modbus/${deviceId}/data`)
    const storedAdapters = (): unknown =>
      (JSON.parse(readFileSync(file, 'utf8')) as { adapters: unknown }).adapters

    beforeEach(() => {
      stateDir = mkdtempSync(join(tmpdir(), 'ya-modbus-state-'))
      file = join(stateDir, 'bridge-state.json')
      plugged(left, right)
    })

    afterEach(() => {
      rmSync(stateDir, { recursive: true, force: true })
    })

    test.each([
      { name: 'location', selector: { location: RIGHT } },
      { name: 'path', selector: { path: '/dev/ttyUSB1' } },
    ])('uses the adapter selected by $name, also after a restart', async ({ selector }) => {
      await start()
      await bridge.addDevice(meter1)
      await waitForAdapter('meter1', 'ambiguous')

      await bridge.setDeviceAdapter('meter1', selector)

      expect((await waitForAdapter('meter1', 'resolved')).payload).toMatchObject({ adapter: right })
      await waitForData()
      expect(opened).toEqual(['/dev/ttyUSB1'])
      expect(console.info).toHaveBeenCalledWith(
        `Device meter1 uses the selected adapter: {"location":"${RIGHT}"}`
      )
      // The config of the caller stays as it is
      expect(bridge.getDeviceConfig('meter1')).toEqual(meter1)

      // The kernel gives the adapters other names after a reboot
      plugged(adapter('/dev/ttyUSB0', RIGHT), adapter('/dev/ttyUSB1', LEFT))
      await restart({ devices: [meter1] })
      await bridge.addDevice(meter1)
      await waitForData()
      expect(opened).toEqual(['/dev/ttyUSB0'])
    })

    test('selects another USB port than the one in the config, and goes back with null', async () => {
      await start()
      await bridge.addDevice(meter('meter1', { ...usb, location: LEFT }))
      await waitForData()

      await bridge.setDeviceAdapter('meter1', { location: RIGHT })
      expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
      messages = []
      await waitForData()

      await bridge.setDeviceAdapter('meter1', null)
      expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1', '/dev/ttyUSB0'])
      expect(storedAdapters()).toEqual({})
      expect(console.info).toHaveBeenCalledWith('Device meter1 uses the adapter of the config')
    })

    test('ignores the selected adapter when the port in the config changed', async () => {
      await start()
      await bridge.addDevice(meter1)
      await bridge.setDeviceAdapter('meter1', { location: RIGHT })

      await restart()
      await bridge.addDevice(meter('meter1', { ...usb, location: LEFT }))

      await waitForData()
      expect(opened).toEqual(['/dev/ttyUSB0'])
      expect(console.warn).toHaveBeenCalledWith(
        'The port of device meter1 changed in the config, so its selected adapter is not used any more'
      )
    })

    test('keeps the serial number of an adapter without a location', async () => {
      const first = { path: 'COM3', ...usb, serialNumber: 'A1', locations: [] }
      plugged(first, { ...first, path: 'COM4', serialNumber: 'A2' })
      await start()
      await bridge.addDevice(meter1)

      await bridge.setDeviceAdapter('meter1', { path: 'COM4' })

      await waitForData()
      expect(opened).toEqual(['COM4'])
      expect(storedAdapters()).toMatchObject({ meter1: { selected: { serialNumber: 'A2' } } })
    })

    test('does not select an adapter that it could not find again', async () => {
      const same = { path: 'COM3', ...usb, serialNumber: 'A1', locations: [] }
      plugged(same, { ...same, path: 'COM4' }, { path: 'COM5', ...usb, locations: [] })
      await start()
      await bridge.addDevice(meter1)

      for (const path of ['COM4', 'COM5']) {
        await expect(bridge.setDeviceAdapter('meter1', { path })).rejects.toThrow(
          `The adapter ${path} has no location and no serial number of its own`
        )
      }
      expect(opened).toEqual([])
    })

    test.each([
      { selector: {}, error: 'must be an object with either "location" or "path"' },
      { selector: { path: '/dev/ttyUSB0', location: LEFT }, error: 'either "location" or "path"' },
      { selector: undefined, error: 'either "location" or "path"' },
      // Listed, but another product
      {
        selector: { path: '/dev/ttyACM0' },
        error: `No adapter that fits the config has the path /dev/ttyACM0. These fit: /dev/ttyUSB0 (${LEFT}), COM9`,
      },
      { selector: { location: 'elsewhere' }, error: 'has the location elsewhere' },
    ])('refuses $selector', async ({ selector, error }) => {
      plugged(
        left,
        { path: 'COM9', ...usb, locations: [] },
        { ...adapter('/dev/ttyACM0', RIGHT), productId: '0001' }
      )
      await start()
      await bridge.addDevice(meter1)

      await expect(bridge.setDeviceAdapter('meter1', selector as never)).rejects.toThrow(error)

      expect(opened).toEqual([])
      expect(() => storedAdapters()).toThrow('ENOENT')
    })

    test('refuses a device that has no adapter to select', async () => {
      await start()
      await bridge.addDevice(meter('path', '/dev/ttyUSB9'))
      await bridge.addDevice({ ...meter1, deviceId: 'off', enabled: false })
      plugged()
      await bridge.addDevice(meter1)
      const select = (id: string): Promise<void> => bridge.setDeviceAdapter(id, { path: 'x' })

      await expect(select('path')).rejects.toThrow('path has no USB identity in connection.port')
      await expect(select('off')).rejects.toThrow('Device off is disabled')
      await expect(select('other')).rejects.toThrow('Device other not found')
      await expect(select('meter1')).rejects.toThrow('No adapter fits')
    })

    test('does not keep the selection without a state directory, and says so', async () => {
      await bridge.start()
      await bridge.addDevice(meter1)

      await bridge.setDeviceAdapter('meter1', { location: RIGHT })

      await waitForData()
      expect(console.info).toHaveBeenCalledWith(
        expect.stringContaining('It is not kept after a restart: stateDir is not set')
      )
    })

    test('changes nothing when the selection cannot be stored', async () => {
      // A file where the folder must be
      stateDir = join(stateDir, 'file')
      writeFileSync(stateDir, '')
      await start()
      await bridge.addDevice(meter1)

      await expect(bridge.setDeviceAdapter('meter1', { location: RIGHT })).rejects.toThrow()

      expect(opened).toEqual([])
      expect(bridge.getDevice('meter1')?.state).toBe('error')
    })

    describe('when the driver does not load again', () => {
      const located = meter('meter1', { ...usb, location: LEFT })

      beforeEach(async () => {
        await start()
        await bridge.addDevice(located)
        await waitForData()
      })

      test('goes back to the old adapter', async () => {
        jest.mocked(loadDriver).mockRejectedValueOnce(new Error('broken driver'))

        await expect(bridge.setDeviceAdapter('meter1', { location: RIGHT })).rejects.toThrow(
          'broken driver'
        )

        messages = []
        await waitForData()
        expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB0'])
        expect(storedAdapters()).toEqual({})
        expect(bridge.getDevice('meter1')?.state).toBe('connected')
      })

      test('shows the error when the old adapter does not work either', async () => {
        jest
          .mocked(loadDriver)
          .mockRejectedValueOnce(new Error('broken driver'))
          .mockRejectedValueOnce(new Error('still broken'))
        const error =
          'broken driver. The device is not polled now, because it could not go back to ' +
          'its old adapter: still broken'

        await expect(bridge.setDeviceAdapter('meter1', { location: RIGHT })).rejects.toThrow(error)

        expect(bridge.getDevice('meter1')).toMatchObject({ state: 'error', errors: [error] })
        // It can be repaired with another selection
        messages = []
        await bridge.setDeviceAdapter('meter1', { location: RIGHT })
        await waitForData()
        expect(bridge.getDevice('meter1')?.state).toBe('connected')
      })

      test.each([
        { name: 'removed', end: () => bridge.removeDevice('meter1') },
        { name: 'stopped', end: () => bridge.stop() },
      ])('does not come back when it is $name at the same time', async ({ end }) => {
        const module = await loadDriver({ driverPackage: 'test' })
        let finishLoad: () => void = () => undefined
        const loading = new Promise<void>((started) => {
          jest.mocked(loadDriver).mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                finishLoad = () => resolve(module)
                started()
              })
          )
        })
        const selected = bridge.setDeviceAdapter('meter1', { location: RIGHT })
        const failure = selected.then(
          () => 'no error',
          (error: Error) => error.message
        )
        await loading

        const ended = end()
        finishLoad()

        expect(await failure).toBe('Device meter1 was removed while its adapter changed')
        await ended
        expect(bridge.getDevice('meter1')).toBeUndefined()
        const count = opened.length
        await new Promise((resolve) => setTimeout(resolve, 250))
        expect(opened).toHaveLength(count)
        expect(clients.filter(({ isOpen }) => isOpen)).toEqual([])
      })
    })

    test('each device on a bus needs its own selection', async () => {
      await start()
      const meter2 = meter('meter2', usb)
      await bridge.addDevice(meter1)
      await bridge.addDevice({ ...meter2, connection: { ...meter2.connection, slaveId: 2 } })

      await bridge.setDeviceAdapter('meter1', { location: RIGHT })
      await waitForData('meter1')
      await bridge.setDeviceAdapter('meter2', { location: RIGHT })
      await waitForData('meter2')

      expect(opened).toEqual(['/dev/ttyUSB1'])
    })
  })
})
