/**
 * `port.probe: true`: the bridge looks for the adapter by itself, and does not try the same
 * adapters again and again. The real bridge and transport, with a fake clock, a fake MQTT client
 * and fake serial ports.
 */

import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { jest } from '@jest/globals'
import { loadDriver } from '@ya-modbus/driver-loader'
import type * as DriverLoaderModule from '@ya-modbus/driver-loader'
import type { DeviceDriver } from '@ya-modbus/driver-types'
import type { SerialPortInfo } from '@ya-modbus/transport'
import mqtt from 'mqtt'

import type * as SerialPortsModule from '../../transport/src/serial-ports.js'
import { listSerialPorts } from '../../transport/src/serial-ports.js'

import type { DeviceConfig, MqttBridge } from './types.js'
import { createMockDriver } from './utils/test-utils.js'

import { createBridge } from './index.js'

jest.mock('mqtt')
jest.mock('modbus-serial')
jest.mock('../../transport/src/serial-ports.js', () => ({
  ...jest.requireActual<typeof SerialPortsModule>('../../transport/src/serial-ports.js'),
  listSerialPorts: jest.fn(),
}))
jest.mock('@ya-modbus/driver-loader', () => ({
  ...jest.requireActual<typeof DriverLoaderModule>('@ya-modbus/driver-loader'),
  loadDriver: jest.fn(),
}))

const HOUR = 3_600_000
const usb = { vendorId: '1a86', productId: '7523' }
const at = (path: string, port: number): SerialPortInfo => ({
  path,
  ...usb,
  locations: [`pci-0000:00:14.0-usb-0:${port}:1.0-port0`],
})
const first = at('/dev/ttyUSB0', 1)
const second = at('/dev/ttyUSB1', 2)
const third = at('/dev/ttyUSB2', 3)

const meter = (probe?: boolean, deviceId = 'meter1', baudRate = 9600): DeviceConfig => ({
  deviceId,
  driver: 'test',
  connection: {
    type: 'rtu',
    port: { usb, ...(probe !== undefined && { probe }) },
    baudRate,
    slaveId: 1,
    attempts: 1,
  },
  polling: { interval: 1000 },
})

describe('port.probe', () => {
  let bridge: MqttBridge
  let opened: string[]
  let answering: string[]
  // Called when a port opens
  let onOpen: (path: string) => void
  let client: EventEmitter
  let published: { topic: string; payload: Record<string, unknown> }[]

  const plugged = (...ports: SerialPortInfo[]): void => {
    jest.mocked(listSerialPorts).mockResolvedValue(ports)
  }
  const results = (): Record<string, unknown>[] =>
    published.filter(({ topic }) => topic.endsWith('/adapter/result')).map(({ payload }) => payload)

  const start = async (stateDir?: string): Promise<void> => {
    bridge = createBridge({
      mqtt: { url: 'mqtt://localhost' },
      ...(stateDir !== undefined && { stateDir }),
    })
    const started = bridge.start()
    client.emit('connect')
    await started
  }

  beforeEach(async () => {
    jest.useFakeTimers()
    opened = []
    answering = []
    onOpen = () => undefined
    published = []
    for (const method of ['info', 'warn', 'error'] as const) {
      jest.spyOn(console, method).mockImplementation(() => undefined)
    }
    jest.requireMock<jest.Mock>('modbus-serial').mockImplementation(() => {
      let path = ''
      const port = Object.assign(new EventEmitter(), {
        isOpen: true,
        connectRTUBuffered: (name: string) => {
          path = name
          opened.push(name)
          onOpen(name)
          return Promise.resolve()
        },
        setID: jest.fn(),
        setTimeout: jest.fn(),
        close: (callback: () => void) => {
          port.isOpen = false
          callback()
        },
        readHoldingRegisters: () =>
          answering.includes(path)
            ? Promise.resolve({ buffer: Buffer.from([0, 42]) })
            : Promise.reject(Object.assign(new Error('Timed out'), { errno: 'ETIMEDOUT' })),
      })
      return port
    })
    jest.mocked(loadDriver).mockResolvedValue({
      createDriver: ({ transport }) => {
        const driver = createMockDriver()
        Object.assign(driver.dataPoints, [{ id: 'power', type: 'float' }])
        driver.readDataPoints.mockImplementation(async () => ({
          power: (await transport.readHoldingRegisters(0, 1)).readUInt16BE(),
        }))
        return Promise.resolve(driver)
      },
    })

    client = Object.assign(new EventEmitter(), {
      connected: true,
      end: (_force: boolean, _options: object, callback?: () => void) => callback?.(),
      publish: (topic: string, payload: string, _options: object, callback?: () => void) => {
        if (payload.startsWith('{')) {
          published.push({ topic, payload: JSON.parse(payload) as Record<string, unknown> })
        }
        callback?.()
      },
      subscribe: (_topic: string, _options: object, callback: () => void) => callback(),
      unsubscribe: jest.fn(),
    })
    jest.mocked(mqtt.connect).mockReturnValue(client as unknown as mqtt.MqttClient)
    plugged(first, second)
    await start()
  })

  afterEach(async () => {
    await bridge.stop()
    jest.useRealTimers()
    jest.restoreAllMocks()
  })

  test('selects the only adapter that answers', async () => {
    answering = ['/dev/ttyUSB1']

    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(5000)

    expect(results()).toEqual([
      {
        deviceId: 'meter1',
        timestamp: expect.any(Number),
        ok: true,
        automatic: true,
        selected: second,
        probed: [
          { adapter: first, ok: false, error: expect.stringContaining('Timed out') },
          { adapter: second, ok: true },
        ],
      },
    ])
    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1', '/dev/ttyUSB1'])
    expect(bridge.getDevice('meter1')?.state).toBe('connected')
  })

  test.each([undefined, false])('does nothing with %s', async (probe) => {
    answering = ['/dev/ttyUSB1']

    await bridge.addDevice(meter(probe))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual([])
    expect(results()).toEqual([])
  })

  test('tries the same adapters only once, also under other paths', async () => {
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)
    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
    expect(results()).toMatchObject([
      { ok: false, automatic: true, error: 'No adapter gave a good answer' },
    ])

    // One is unplugged, then it comes back, and the paths change
    plugged(second)
    await jest.advanceTimersByTimeAsync(HOUR)
    plugged(at('/dev/ttyUSB0', 2), at('/dev/ttyUSB1', 1))
    answering = ['/dev/ttyUSB0']
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toHaveLength(2)
    expect(results()).toHaveLength(1)
  })

  // Without /dev/serial/by-path, for example in a container, the adapters have no location
  test('tries adapters with a serial number only once, also under other paths', async () => {
    const serial = (path: string, serialNumber: string): SerialPortInfo => ({
      path,
      ...usb,
      serialNumber,
      locations: [],
    })
    plugged(serial('/dev/ttyUSB0', 'A1'), serial('/dev/ttyUSB1', 'A2'))
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)
    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])

    plugged(serial('/dev/ttyUSB2', 'A1'), serial('/dev/ttyUSB3', 'A2'))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toHaveLength(2)
    expect(results()).toHaveLength(1)
  })

  test('tells adapters without a location and serial number apart by their path', async () => {
    const { path, ...ids } = { path: '/dev/ttyUSB', ...usb, locations: [] }
    plugged({ path: `${path}0`, ...ids }, { path: `${path}1`, ...ids })
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)

    // The bridge could not find them again, so it opens none of them
    expect(opened).toEqual([])
    expect(results()).toMatchObject([
      { ok: false, probed: [{ error: expect.any(String) }, { error: expect.any(String) }] },
    ])
  })

  test('tries again when a new adapter is plugged in', async () => {
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)
    opened = []
    answering = ['/dev/ttyUSB2']

    plugged(first, second, third)
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1', '/dev/ttyUSB2', '/dev/ttyUSB2'])
    expect(results()).toHaveLength(2)
    expect(results()[1]).toMatchObject({ ok: true, selected: third })
  })

  // The one that is left can be the wrong one
  test('waits after two good answers, also when one of the two is unplugged', async () => {
    answering = ['/dev/ttyUSB0', '/dev/ttyUSB1']
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)
    expect(results()).toMatchObject([
      { ok: false, error: expect.stringContaining('2 adapters gave a good answer') },
    ])

    plugged(second)
    await jest.advanceTimersByTimeAsync(HOUR)
    plugged(second, third)
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
    expect(results()).toHaveLength(1)
    expect(bridge.getDevice('meter1')?.state).toBe('error')
  })

  test('does not try the only adapter that is left when it looks for the first time', async () => {
    answering = ['/dev/ttyUSB1']
    await bridge.addDevice(meter(false, 'other'))
    plugged(second)

    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual([])
  })

  test('is not repeated after a reset, and a command still works', async () => {
    answering = ['/dev/ttyUSB1']
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(5000)
    await bridge.setDeviceAdapter('meter1', null)
    opened = []
    await jest.advanceTimersByTimeAsync(HOUR)
    expect(opened).toEqual([])

    expect(await bridge.probeDeviceAdapter('meter1')).toMatchObject({ selected: second })
  })

  test('publishes why the adapter that it found was not selected, once', async () => {
    answering = ['/dev/ttyUSB1']
    const module = await loadDriver({ driverPackage: 'test' })
    // The driver loads for the device and for two reads, and then it does not
    jest
      .mocked(loadDriver)
      .mockResolvedValueOnce(module)
      .mockResolvedValueOnce(module)
      .mockResolvedValueOnce(module)
      .mockRejectedValueOnce(new Error('broken driver'))

    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(results()).toEqual([
      {
        deviceId: 'meter1',
        timestamp: expect.any(Number),
        ok: false,
        automatic: true,
        error: 'broken driver',
      },
    ])
    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
  })

  test('does not try the same adapters again after a reconnect to the broker', async () => {
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)
    opened = []

    client.emit('connect')
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual([])
    expect(results()).toHaveLength(1)
  })

  // The adapter that is gone can be the right one
  test('selects nothing when an adapter is unplugged during the probe', async () => {
    answering = ['/dev/ttyUSB1']
    onOpen = (path) => {
      if (path === '/dev/ttyUSB1') plugged(second)
    }

    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)

    // Also not with a new adapter: the one that is gone can have given a good answer
    plugged(second, third)
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
    expect(results()).toMatchObject([
      { ok: false, automatic: true, error: expect.stringContaining('/dev/ttyUSB0') },
    ])
  })

  test('selects nothing when an adapter that came later is unplugged during the probe', async () => {
    answering = ['/dev/ttyUSB0']
    // The probe finds one more adapter than the search before it
    jest.mocked(listSerialPorts).mockResolvedValueOnce([first, second])
    plugged(first, second, third)
    onOpen = (path) => {
      if (path === '/dev/ttyUSB1') plugged(first, second)
    }

    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
    expect(results()).toMatchObject([{ ok: false, error: expect.stringContaining('/dev/ttyUSB2') }])
  })

  test('opens no port when an adapter is unplugged while the probe waits for another one', async () => {
    answering = ['/dev/ttyUSB1']
    onOpen = (path) => {
      if (path === '/dev/ttyUSB1') plugged(second)
    }

    await bridge.addDevice(meter(true))
    await bridge.addDevice(meter(true, 'meter2'))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1'])
    expect(results()).toMatchObject([
      { deviceId: 'meter1', ok: false },
      { deviceId: 'meter2', ok: false, error: expect.stringContaining('/dev/ttyUSB0') },
    ])
  })

  test('waits after a command that got two good answers', async () => {
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)
    answering = ['/dev/ttyUSB0', '/dev/ttyUSB1']
    expect(await bridge.probeDeviceAdapter('meter1')).toMatchObject({ selected: undefined })
    opened = []

    plugged(second, third)
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual([])
    expect(bridge.getDevice('meter1')?.state).toBe('error')
  })

  test('uses the selected adapter after a restart, also when the option is new', async () => {
    const stateDir = mkdtempSync(join(tmpdir(), 'ya-modbus-auto-probe-'))
    try {
      answering = ['/dev/ttyUSB0', '/dev/ttyUSB1']
      await bridge.stop()
      await start(stateDir)
      await bridge.addDevice(meter(false))
      await bridge.setDeviceAdapter('meter1', { path: '/dev/ttyUSB1' })
      await bridge.stop()
      opened = []

      await start(stateDir)
      await bridge.addDevice(meter(true))
      await jest.advanceTimersByTimeAsync(HOUR)

      expect(opened).toEqual(['/dev/ttyUSB1'])
      expect(results()).toEqual([])
    } finally {
      rmSync(stateDir, { recursive: true, force: true })
    }
  })

  // The two devices have the same USB identity, but not the same connection
  test('leaves a device alone that works while another one finds several adapters', async () => {
    answering = ['/dev/ttyUSB0', '/dev/ttyUSB1']
    plugged(first)
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(5000)
    expect(bridge.getDevice('meter1')?.state).toBe('connected')

    plugged(first, second)
    await bridge.addDevice(meter(false, 'meter2', 4800))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0'])
    expect(results()).toEqual([])
    await expect(bridge.probeDeviceAdapter('meter1')).rejects.toThrow('is open')
  })

  test('does not open the adapter that another device found', async () => {
    answering = ['/dev/ttyUSB1']
    await bridge.addDevice(meter(true))
    await bridge.addDevice(meter(true, 'meter2'))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(opened).toEqual(['/dev/ttyUSB0', '/dev/ttyUSB1', '/dev/ttyUSB1', '/dev/ttyUSB0'])
    expect(results()).toMatchObject([
      { deviceId: 'meter1', ok: true, selected: second },
      {
        deviceId: 'meter2',
        ok: false,
        probed: [{ ok: false }, { ok: false, error: 'It belongs to device meter1' }],
      },
    ])
  })

  // A driver from somebody else can throw anything
  test.each([
    ['a text', 'refused', 'refused'],
    ['nothing', undefined, 'undefined'],
    ['an object without a text', Object.create(null), '[Object: null prototype] {}'],
  ])('a driver that throws %s gives no good answer', async (_name, thrown, error) => {
    const module = await loadDriver({ driverPackage: 'test' })
    jest.mocked(loadDriver).mockResolvedValue({
      ...module,
      createDriver: async (options) => {
        const driver = await module.createDriver(options)
        return {
          ...driver,
          readDataPoints: jest.fn<DeviceDriver['readDataPoints']>().mockRejectedValue(thrown),
        }
      },
    })

    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(results()).toMatchObject([{ ok: false, probed: [{ error }, { error }] }])
  })

  test.each([true, false])(
    'publishes the text that a driver throws when it cannot load (automatic: %s)',
    async (automatic) => {
      answering = ['/dev/ttyUSB1']
      const module = await loadDriver({ driverPackage: 'test' })
      jest
        .mocked(loadDriver)
        .mockResolvedValueOnce(module)
        .mockResolvedValueOnce(module)
        .mockResolvedValueOnce(module)
        .mockRejectedValueOnce(undefined)

      await bridge.addDevice(meter(automatic))
      if (!automatic) {
        const packet = { qos: 0, retain: false }
        client.emit('message', 'modbus/meter1/adapter/probe', Buffer.from('{"probe":true}'), packet)
      }
      await jest.advanceTimersByTimeAsync(HOUR)

      expect(results()).toMatchObject([{ ok: false, error: 'undefined' }])
      expect(bridge.getDevice('meter1')?.state).toBe('error')
    }
  )

  test('publishes no result for a device that is removed meanwhile', async () => {
    const module = await loadDriver({ driverPackage: 'test' })
    await bridge.addDevice(meter(false))
    await bridge.removeDevice('meter1')
    let finishLoad: () => void = () => undefined
    jest
      .mocked(loadDriver)
      .mockResolvedValueOnce(module)
      .mockImplementationOnce(() => new Promise((resolve) => (finishLoad = () => resolve(module))))
    await bridge.addDevice(meter(true))
    await jest.advanceTimersByTimeAsync(1)

    const removed = bridge.removeDevice('meter1')
    finishLoad()
    await removed
    await jest.advanceTimersByTimeAsync(HOUR)

    expect(results()).toEqual([])
    expect(opened).toEqual([])
  })
})
