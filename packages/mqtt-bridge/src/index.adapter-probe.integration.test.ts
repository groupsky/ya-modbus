/**
 * The bridge looks for the USB adapter of a device: it reads the device on each free adapter.
 *
 * The real bridge, transport and MQTT client, with a broker in the test and fake serial ports.
 */

import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { jest } from '@jest/globals'
import { loadDriver } from '@ya-modbus/driver-loader'
import type * as DriverLoaderModule from '@ya-modbus/driver-loader'
import type { DataPoint, Transport } from '@ya-modbus/driver-types'
import type { SerialPortInfo, SerialPortMatch } from '@ya-modbus/transport'

import type * as SerialPortsModule from '../../transport/src/serial-ports.js'
import { listSerialPorts } from '../../transport/src/serial-ports.js'

import type { AdapterProbeResult, DeviceConfig, MqttBridge, MqttBridgeConfig } from './types.js'
import {
  createMockDriver,
  createTestBridgeConfig,
  startTestBroker,
  waitForSubscribe,
  withTimeout,
  type TestBroker,
} from './utils/test-utils.js'

import { createBridge } from './index.js'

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
const adapter = (path: string, ...locations: string[]): SerialPortInfo => ({
  path,
  ...usb,
  locations,
})
const left = adapter('/dev/ttyUSB0', LEFT)
const right = adapter('/dev/ttyUSB1', RIGHT)

const meter = (
  deviceId: string,
  port: string | SerialPortMatch = usb,
  config: Partial<DeviceConfig> = {}
): DeviceConfig => ({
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
  ...config,
})

const timedOut = (): Promise<never> =>
  Promise.reject(Object.assign(new Error('Timed out'), { errno: 'ETIMEDOUT' }))
const refused = (): Promise<never> =>
  Promise.reject(Object.assign(new Error('Illegal data address'), { modbusCode: 2 }))
/** The message of the error, to wait for it later */
const messageOf = (result: Promise<unknown>): Promise<string> =>
  result.then(
    () => 'no error',
    (error: Error) => error.message
  )
const register =
  (value = 42): (() => Promise<number>) =>
  () =>
    Promise.resolve(value)

interface Message {
  topic: string
  retain: boolean
  payload: Record<string, unknown> | ''
}

describe('probeDeviceAdapter', () => {
  let broker: TestBroker
  let bridge: MqttBridge
  let stateDir: string
  /** What the device on the bus of each port answers */
  let answers: Record<string, () => Promise<number>>
  let locked: string[]
  /** Opens, reads, writes and closes of all ports, in order */
  let log: string[]
  let open: Set<string>
  let dataPoints: DataPoint[]
  let extendDriver: (transport: Transport) => Record<string, unknown>
  let messages: Message[]
  let changed: EventEmitter

  const plugged = (...ports: SerialPortInfo[]): void => {
    jest.mocked(listSerialPorts).mockResolvedValue(ports)
  }
  const waitFor = async (condition: () => boolean): Promise<void> => {
    let check: () => void = () => undefined
    const met = new Promise<void>((resolve) => {
      check = () => {
        if (condition()) resolve()
      }
      changed.on('change', check)
      check()
    })
    await withTimeout(met, 5000, () => JSON.stringify([log, messages.slice(-10)])).finally(() =>
      changed.off('change', check)
    )
  }
  const waitForMessage = async (topic: string): Promise<Message> => {
    const find = (): Message | undefined => messages.find((message) => message.topic === topic)
    await waitFor(() => find() !== undefined)
    return find()!
  }
  const record = (entry: string): void => {
    log.push(entry)
    changed.emit('change')
  }
  const storedAdapters = (): unknown =>
    (
      JSON.parse(readFileSync(join(stateDir, 'bridge-state.json'), 'utf8')) as {
        adapters: unknown
      }
    ).adapters
  const start = async (
    devices: DeviceConfig[],
    config: Partial<MqttBridgeConfig> = {}
  ): Promise<void> => {
    bridge = createBridge(createTestBridgeConfig(broker, { stateDir, ...config }))
    await bridge.start()
    for (const device of devices) await bridge.addDevice(device)
  }
  const outcomes = ({ probed }: AdapterProbeResult): Record<string, string> =>
    Object.fromEntries(probed.map(({ adapter: { path }, error }) => [path, error ?? 'good']))

  beforeEach(async () => {
    stateDir = mkdtempSync(join(tmpdir(), 'ya-modbus-probe-'))
    answers = {}
    locked = []
    log = []
    open = new Set()
    messages = []
    dataPoints = [{ id: 'power', type: 'float' }]
    extendDriver = () => ({})
    changed = new EventEmitter()
    changed.setMaxListeners(20)
    for (const method of ['info', 'warn', 'error'] as const) {
      jest.spyOn(console, method).mockImplementation(() => undefined)
    }
    jest.requireMock<jest.Mock>('modbus-serial').mockImplementation(() => {
      let path = ''
      let rejectRead: (error: Error) => void = () => undefined
      const client = Object.assign(new EventEmitter(), {
        isOpen: false,
        connectRTUBuffered: (name: string) => {
          if (locked.includes(name) || open.has(name)) {
            return Promise.reject(new Error(`Cannot lock port ${name}`))
          }
          path = name
          client.isOpen = true
          open.add(path)
          record(`open ${path}`)
          return Promise.resolve()
        },
        setID: jest.fn(),
        setTimeout: jest.fn(),
        close: (callback: () => void) => {
          client.isOpen = false
          open.delete(path)
          record(`close ${path}`)
          rejectRead(new Error('Port Not Open'))
          callback()
        },
        readHoldingRegisters: async () => {
          record(`read ${path}`)
          const closed = new Promise<never>((_resolve, reject) => {
            rejectRead = reject
          })
          const buffer = Buffer.alloc(2)
          buffer.writeUInt16BE(await Promise.race([(answers[path] ?? timedOut)(), closed]))
          return { buffer }
        },
        writeRegister: (address: number, value: number) => {
          record(`write ${path}`)
          return Promise.resolve({ address, value })
        },
      })
      return client
    })
    jest.mocked(loadDriver).mockResolvedValue({
      createDriver: ({ transport }) => {
        const driver = createMockDriver()
        Object.assign(driver.dataPoints, dataPoints)
        driver.readDataPoints.mockImplementation(async (ids) => {
          const value = (await transport.readHoldingRegisters(0, 1)).readUInt16BE()
          return Object.fromEntries(ids.map((id) => [id, value]))
        })
        return Promise.resolve(Object.assign(driver, extendDriver(transport)))
      },
    })
    broker = await startTestBroker()
    broker.broker.on('publish', ({ topic, payload, retain }) => {
      if (!topic.startsWith('modbus/') || /\/(set|probe)$/.test(topic)) return
      const text = payload.toString()
      messages.push({
        topic,
        retain,
        payload: text.startsWith('{') ? (JSON.parse(text) as Record<string, unknown>) : '',
      })
      changed.emit('change')
    })
    plugged(left, right)
  })

  afterEach(async () => {
    await bridge.stop()
    await broker.close()
    rmSync(stateDir, { recursive: true, force: true })
    jest.restoreAllMocks()
  })

  test('selects and keeps the only adapter with a good answer', async () => {
    answers = { '/dev/ttyUSB1': register() }
    await start([meter('meter1')])

    const result = await bridge.probeDeviceAdapter('meter1')

    expect(result).toEqual({
      selected: right,
      probed: [
        { adapter: left, ok: false, error: expect.stringContaining('Timed out (') },
        { adapter: right, ok: true },
      ],
    })
    // One adapter after the other, each one closed again. Then the device uses the adapter.
    expect(log.slice(0, 7)).toEqual([
      'open /dev/ttyUSB0',
      'read /dev/ttyUSB0',
      'close /dev/ttyUSB0',
      'open /dev/ttyUSB1',
      'read /dev/ttyUSB1',
      'close /dev/ttyUSB1',
      'open /dev/ttyUSB1',
    ])
    expect(storedAdapters()).toMatchObject([{ deviceId: 'meter1', selected: { location: RIGHT } }])
    await waitForMessage('modbus/meter1/data')
  })

  test.each([
    { name: 'no adapter answers', ports: [] },
    { name: 'two adapters give a good answer', ports: ['/dev/ttyUSB0', '/dev/ttyUSB1'] },
  ])('selects nothing when $name', async ({ ports }) => {
    for (const path of ports) answers[path] = register()
    await start([meter('meter1')])

    const result = await bridge.probeDeviceAdapter('meter1')

    expect(result.selected).toBeUndefined()
    expect(result.probed.filter(({ ok }) => ok).map(({ adapter: { path } }) => path)).toEqual(ports)
    expect([...open]).toEqual([])
    expect(() => storedAdapters()).toThrow('ENOENT')
    expect(bridge.getDevice('meter1')?.state).toBe('error')
  })

  describe('an answer that is no good answer', () => {
    test.each<{ name: string; points?: DataPoint[]; answer: () => Promise<number>; error: string }>(
      [
        { name: 'only an error of the device', answer: refused, error: 'Illegal data address' },
        {
          name: 'a value outside the range of the data point',
          points: [{ id: 'humidity', type: 'float', max: 40 }],
          answer: register(),
          error: 'No valid value for humidity',
        },
        {
          name: 'nothing to read',
          points: [{ id: 'reset', type: 'boolean', access: 'w' }],
          answer: register(),
          error: 'The driver has no data points that a poll reads',
        },
      ]
    )('is $name', async ({ points, answer, error }) => {
      dataPoints = points ?? dataPoints
      answers = { '/dev/ttyUSB0': answer }
      await start([meter('meter1')])

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(result.selected).toBeUndefined()
      expect(outcomes(result)['/dev/ttyUSB0']).toContain(error)
    })

    test.each([
      { name: 'refuses the data', read: () => Promise.reject(new Error('Not my device')) },
      { name: 'gives null', read: () => Promise.resolve({ power: null }) },
      { name: 'gives NaN', read: () => Promise.resolve({ power: NaN }) },
      { name: 'leaves out a point', read: () => Promise.resolve({}) },
      // Another kind of device can answer some of the requests
      {
        name: 'cannot read the static points',
        read: (ids: string[]) =>
          ids.includes('serial') ? refused() : Promise.resolve({ power: 42 }),
      },
    ])('is one where the driver $name', async ({ read }) => {
      dataPoints = [
        { id: 'power', type: 'float' },
        { id: 'serial', type: 'string', pollType: 'static' },
      ]
      answers = { '/dev/ttyUSB0': register() }
      extendDriver = () => ({ readDataPoints: read })
      await start([meter('meter1')])

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(result.selected).toBeUndefined()
      expect(result.probed.map(({ ok }) => ok)).toEqual([false, false])
    })
  })

  test('never writes, also when the driver tries to', async () => {
    answers = { '/dev/ttyUSB0': register(), '/dev/ttyUSB1': register() }
    const failures: unknown[] = []
    await start([meter('meter1')])
    extendDriver = (transport) => ({
      initialize: async () => {
        for (const write of [
          () => transport.writeSingleRegister(0, 1),
          () => transport.writeMultipleRegisters(0, Buffer.alloc(2)),
          () => transport.writeSingleCoil(0, true),
          () => transport.writeMultipleCoils(0, Buffer.alloc(1)),
        ]) {
          await write().catch((error: unknown) => failures.push(error))
        }
      },
      destroy: () => transport.writeSingleRegister(0, 1),
    })

    const result = await bridge.probeDeviceAdapter('meter1')

    expect(outcomes(result)).toEqual({ '/dev/ttyUSB0': 'good', '/dev/ttyUSB1': 'good' })
    expect(failures).toHaveLength(8)
    expect(failures[0]).toMatchObject({ message: expect.stringContaining('must not write') })
    expect(log.filter((entry) => entry.startsWith('write'))).toEqual([])
  })

  describe('an adapter that is not free', () => {
    const third = adapter('/dev/ttyUSB2', 'pci-0000:00:14.0-usb-0:3:1.0-port0')

    test.each<{ name: string; other: DeviceConfig; add: boolean }>([
      { name: 'in use', other: meter('other', { ...usb, location: RIGHT }), add: true },
      {
        name: 'of a disabled device',
        other: meter('other', { ...usb, location: RIGHT }, { enabled: false }),
        add: true,
      },
      {
        name: 'of a device in the config that is not added',
        other: meter('other', { ...usb, location: RIGHT }),
        add: false,
      },
      { name: 'of a device with its path', other: meter('other', '/dev/ttyUSB1'), add: true },
      {
        name: 'of a disabled device with its path',
        other: meter('other', '/dev/ttyUSB1', { enabled: false }),
        add: true,
      },
      {
        name: 'of a device with its link, which is missing now',
        other: meter('other', `/dev/serial/by-path/${RIGHT}`),
        add: false,
      },
    ])('is not opened: $name', async ({ other, add }) => {
      answers = { '/dev/ttyUSB1': register() }
      await start(add ? [other, meter('meter1')] : [meter('meter1')], {
        devices: [other, meter('meter1')],
      })
      const before = log.filter((entry) => entry === 'open /dev/ttyUSB1').length

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(result.selected).toBeUndefined()
      expect(outcomes(result)['/dev/ttyUSB1']).toBe('It belongs to device other')
      expect(log.filter((entry) => entry === 'open /dev/ttyUSB1')).toHaveLength(before)
    })

    test('is not opened: of a device with a link to it', async () => {
      const link = join(stateDir, 'link')
      const file = join(stateDir, 'port')
      writeFileSync(file, '')
      symlinkSync(file, link)
      plugged(adapter(file, LEFT), right)
      await start([meter('meter1')], { devices: [meter('other', link)] })

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(outcomes(result)[file]).toBe('It belongs to device other')
      expect(log).not.toContain(`open ${file}`)
    })

    // The device with only the IDs can mean no other adapter
    test.each([
      { name: 'disabled', add: true, enabled: false },
      { name: 'not added', add: false, enabled: true },
      { name: 'waiting for its adapter', add: true, enabled: true },
    ])('is not opened: the only one for another device, which is $name', async (row) => {
      answers = { '/dev/ttyUSB1': register() }
      const other = meter('other', usb, { enabled: row.enabled })
      const meter1 = meter('meter1', { ...usb, location: LEFT })
      plugged()
      await start(row.add ? [other, meter1] : [meter1], { devices: [other, meter1] })
      plugged(right)

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(outcomes(result)).toEqual({ '/dev/ttyUSB1': 'It belongs to device other' })
      expect(() => storedAdapters()).toThrow('ENOENT')
    })

    test('is not opened: it is in the config of a device that was moved to another one', async () => {
      plugged(left, right, third)
      await start([meter('other', { ...usb, location: LEFT }), meter('meter1')])
      await bridge.setDeviceAdapter('other', { location: RIGHT })

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(outcomes(result)).toEqual({
        '/dev/ttyUSB0': 'It belongs to device other',
        '/dev/ttyUSB1': 'It belongs to device other',
        '/dev/ttyUSB2': expect.stringContaining('Timed out'),
      })
    })

    test('is not selected when it goes to another device during the probe', async () => {
      answers = {
        '/dev/ttyUSB0': register(),
        '/dev/ttyUSB1': async () => {
          await bridge.addDevice(meter('other', { ...usb, location: LEFT }, { enabled: false }))
          return timedOut()
        },
      }
      await start([meter('meter1')])

      await expect(bridge.probeDeviceAdapter('meter1')).rejects.toThrow(
        'Cannot select /dev/ttyUSB0: It belongs to device other'
      )
      expect(() => storedAdapters()).toThrow('ENOENT')
    })

    test('is kept from another device while it is read', async () => {
      plugged()
      await start([meter('other'), meter('meter1', { ...usb, location: RIGHT })])
      await waitForMessage('modbus/other/adapter')
      messages = []
      plugged(left, third)
      answers = {
        '/dev/ttyUSB0': async () => {
          plugged(left)
          // The other device looks for its adapter again, and finds only this one
          await waitForMessage('modbus/other/adapter')
          return 42
        },
      }

      await bridge.probeDeviceAdapter('meter1').catch(() => undefined)

      const { payload } = await waitForMessage('modbus/other/adapter')
      expect(payload).toMatchObject({ state: 'ambiguous', candidates: [left] })
    })

    test('is not opened: another device found it as the only one', async () => {
      answers = { '/dev/ttyUSB1': register() }
      plugged(right)
      await start([meter('other', usb), meter('meter1', { ...usb, location: LEFT })])
      await waitForMessage('modbus/other/data')
      plugged(right, third)

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(outcomes(result)).toEqual({
        '/dev/ttyUSB1': 'It belongs to device other',
        '/dev/ttyUSB2': expect.stringContaining('Timed out'),
      })
      expect(bridge.getDevice('other')?.state).toBe('connected')
    })

    test('is not opened: it can be the one at the location of another device', async () => {
      const unknown = { path: '/dev/ttyUSB1', ...usb, serialNumber: 'A1', locations: [] }
      plugged(left, unknown)
      await start([meter('meter1')], { devices: [meter('other', { ...usb, location: RIGHT })] })

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(outcomes(result)['/dev/ttyUSB1']).toBe('It belongs to device other')
    })

    test('counts as no answer when another program has it open', async () => {
      answers = { '/dev/ttyUSB1': register() }
      locked = ['/dev/ttyUSB0']
      await start([meter('meter1')])

      const result = await bridge.probeDeviceAdapter('meter1')

      expect(result.selected).toEqual(right)
      expect(outcomes(result)['/dev/ttyUSB0']).toContain('Cannot lock port')
    })
  })

  test('tries only adapters that it could find again, with the IDs and serial number of the config', async () => {
    const same = { ...usb, serialNumber: 'A1', locations: [] }
    plugged(
      { ...same, path: '/dev/ttyUSB0' },
      { ...same, path: '/dev/ttyUSB1' },
      { ...right, path: '/dev/ttyUSB2' }
    )
    await start([meter('meter1', { ...usb, serialNumber: 'A1' })])

    const result = await bridge.probeDeviceAdapter('meter1')

    expect(outcomes(result)).toEqual({
      '/dev/ttyUSB0': expect.stringContaining('has no location and no serial number of its own'),
      '/dev/ttyUSB1': expect.stringContaining('has no location and no serial number of its own'),
    })
    expect(log).toEqual([])
  })

  test('does not open an adapter that changed its path since the start of the probe', async () => {
    await start([meter('meter1')])
    const listed = jest.mocked(listSerialPorts)
    answers = {
      '/dev/ttyUSB0': () => {
        listed.mockResolvedValue([left, adapter('/dev/ttyUSB7', RIGHT)])
        return timedOut()
      },
    }

    const result = await bridge.probeDeviceAdapter('meter1')

    expect(outcomes(result)['/dev/ttyUSB1']).toBe('The adapter was unplugged or got another path')
  })

  test('finds the adapter of a device whose location is missing', async () => {
    answers = { '/dev/ttyUSB1': register() }
    await start([meter('meter1', { ...usb, location: 'pci-0000:00:14.0-usb-0:9:1.0-port0' })])

    expect((await bridge.probeDeviceAdapter('meter1')).selected).toEqual(right)
  })

  test('refuses a device that cannot be probed', async () => {
    answers = { '/dev/ttyUSB0': register() }
    await start([
      meter('path', '/dev/ttyUSB9'),
      meter('off', usb, { enabled: false }),
      meter('works', { ...usb, location: LEFT }),
      meter('meter1', { ...usb, productId: '0001' }),
    ])
    log = []

    await expect(bridge.probeDeviceAdapter('other')).rejects.toThrow('Device other not found')
    await expect(bridge.probeDeviceAdapter('path')).rejects.toThrow('has no USB identity')
    await expect(bridge.probeDeviceAdapter('off')).rejects.toThrow('Device off is disabled')
    await expect(bridge.probeDeviceAdapter('works')).rejects.toThrow('port of device works is open')
    await expect(bridge.probeDeviceAdapter('meter1')).rejects.toThrow('No adapter fits the config')
    expect(log).not.toContain('open /dev/ttyUSB1')
  })

  test('selects nothing when the device finds its own adapter meanwhile', async () => {
    const own = adapter('/dev/ttyUSB5', 'pci-0000:00:14.0-usb-0:9:1.0-port0')
    await start([meter('meter1', { ...usb, location: own.locations[0]! })])
    answers = {
      '/dev/ttyUSB5': register(),
      '/dev/ttyUSB1': async () => {
        plugged(left, right, own)
        await waitFor(() => log.includes('open /dev/ttyUSB5'))
        return 42
      },
    }

    await expect(bridge.probeDeviceAdapter('meter1')).rejects.toThrow(
      'port of device meter1 is open'
    )

    expect(() => storedAdapters()).toThrow('ENOENT')
  })

  test('runs one probe at a time, and refuses a second one for the same device', async () => {
    let finish: () => void = () => undefined
    answers = {
      '/dev/ttyUSB0': () => new Promise((resolve) => (finish = () => resolve(42))),
      '/dev/ttyUSB1': timedOut,
    }
    await start([meter('meter1'), meter('meter2')])

    const first = bridge.probeDeviceAdapter('meter1')
    const second = bridge.probeDeviceAdapter('meter2')
    await expect(bridge.probeDeviceAdapter('meter1')).rejects.toThrow(
      'The adapter of device meter1 is changing'
    )
    await waitFor(() => log.includes('read /dev/ttyUSB0'))
    expect(log).toEqual(['open /dev/ttyUSB0', 'read /dev/ttyUSB0'])
    finish()

    expect((await first).selected).toEqual(left)
    // The first device uses it now
    expect(outcomes(await second)['/dev/ttyUSB0']).toBe('It belongs to device meter1')
    answers = {}
  })

  test.each([
    { name: 'removed', end: () => bridge.removeDevice('meter1') },
    { name: 'stopped', end: () => bridge.stop() },
  ])('ends at once when it is $name', async ({ end }) => {
    answers = { '/dev/ttyUSB0': () => new Promise(() => undefined), '/dev/ttyUSB1': register() }
    await start([meter('meter1')])
    const failure = messageOf(bridge.probeDeviceAdapter('meter1'))
    await waitFor(() => log.includes('read /dev/ttyUSB0'))

    await end()

    // The port is free when the call ends
    expect([...open]).toEqual([])
    expect(await failure).toBe('Device meter1 was removed while the bridge looked for its adapter')
    expect(log).not.toContain('open /dev/ttyUSB1')
    expect(() => storedAdapters()).toThrow('ENOENT')
  })

  test('does not open the port when the device is removed while its driver loads', async () => {
    await start([meter('meter1')])
    const module = await loadDriver({ driverPackage: 'test' })
    let finishLoad: () => void = () => undefined
    const loading = new Promise<void>((started) => {
      jest.mocked(loadDriver).mockImplementationOnce(() => {
        started()
        return new Promise((resolve) => (finishLoad = () => resolve(module)))
      })
    })
    const probe = messageOf(bridge.probeDeviceAdapter('meter1'))
    await loading

    const removed = bridge.removeDevice('meter1')
    finishLoad()

    await removed
    expect(await probe).toContain('was removed')
    expect(log).toEqual([])
  })

  describe('and writes', () => {
    const publish = (topic: string, payload: string): void =>
      broker.broker.publish(
        { cmd: 'publish', topic, payload: Buffer.from(payload), qos: 0, retain: false, dup: false },
        () => undefined
      )
    const other = meter('other', '/dev/ttyUSB9', {
      allowWrites: true,
      polling: { interval: 3600000 },
    })

    beforeEach(() => {
      dataPoints = [{ id: 'power', type: 'float', access: 'rw' }]
      extendDriver = (transport) => ({
        writeDataPoint: (_id: string, value: number) => transport.writeSingleRegister(0, value),
      })
      answers = { '/dev/ttyUSB9': register() }
    })

    test('waits for a write that runs on another port', async () => {
      let finishRead: () => void = () => undefined
      answers['/dev/ttyUSB9'] = () => new Promise((resolve) => (finishRead = () => resolve(1)))
      const subscribed = waitForSubscribe(broker, 'modbus/other/set')
      await start([other, meter('meter1')])
      await subscribed
      publish('modbus/other/set', '{"power":1}')
      // The read after the write belongs to it
      await waitFor(() => log.includes('read /dev/ttyUSB9'))

      const probe = bridge.probeDeviceAdapter('meter1')
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(log.at(-1)).toBe('read /dev/ttyUSB9')
      finishRead()

      await probe
      expect(log).toContain('open /dev/ttyUSB0')
    })

    test('makes a write on another port wait for the end of a read', async () => {
      let finishRead: () => void = () => undefined
      answers['/dev/ttyUSB0'] = () => new Promise((resolve) => (finishRead = () => resolve(1)))
      const subscribed = waitForSubscribe(broker, 'modbus/other/set')
      await start([{ ...other, polling: { interval: 100 } }, meter('meter1')])
      await subscribed
      const probe = bridge.probeDeviceAdapter('meter1')
      await waitFor(() => log.includes('read /dev/ttyUSB0'))

      publish('modbus/other/set', '{"power":1}')
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(log).not.toContain('write /dev/ttyUSB9')
      // The device is still polled while its write waits
      log = log.filter((entry) => entry !== 'read /dev/ttyUSB9')
      await waitFor(() => log.includes('read /dev/ttyUSB9'))
      finishRead()

      expect((await waitForMessage('modbus/other/set/result')).payload).toMatchObject({ ok: true })
      await probe
      expect(log.indexOf('write /dev/ttyUSB9')).toBeGreaterThan(log.indexOf('close /dev/ttyUSB0'))
    })

    test('refuses a write to the device itself', async () => {
      answers['/dev/ttyUSB0'] = () => new Promise(() => undefined)
      const subscribed = waitForSubscribe(broker, 'modbus/meter1/set')
      await start([meter('meter1', usb, { allowWrites: true })])
      await subscribed
      const probe = messageOf(bridge.probeDeviceAdapter('meter1'))
      await waitFor(() => log.includes('read /dev/ttyUSB0'))

      publish('modbus/meter1/set', '{"power":1}')

      expect((await waitForMessage('modbus/meter1/set/result')).payload).toMatchObject({
        ok: false,
        error: 'The adapter of device meter1 is changing',
      })
      await bridge.stop()
      expect(await probe).toContain('was removed')
    })
  })

  describe('over MQTT', () => {
    const PROBE = 'modbus/meter1/adapter/probe'
    const RESULT = 'modbus/meter1/adapter/result'
    const send = (payload: string, retain = false): void =>
      broker.broker.publish(
        { cmd: 'publish', topic: PROBE, payload: Buffer.from(payload), qos: 0, retain, dup: false },
        () => undefined
      )
    const add = async (): Promise<void> => {
      const subscribed = waitForSubscribe(broker, PROBE)
      await start([meter('meter1')])
      await subscribed
    }

    test('publishes the adapter that it selected', async () => {
      answers = { '/dev/ttyUSB1': register() }
      await add()

      send('{"probe":true}')

      expect(await waitForMessage(RESULT)).toEqual({
        topic: RESULT,
        retain: false,
        payload: {
          deviceId: 'meter1',
          timestamp: expect.any(Number),
          ok: true,
          command: { probe: true },
          selected: right,
          probed: [
            { adapter: left, ok: false, error: expect.stringContaining('Timed out') },
            { adapter: right, ok: true },
          ],
        },
      })
      await waitForMessage('modbus/meter1/data')
    })

    test.each([
      { paths: [], error: 'No adapter gave a good answer' },
      {
        paths: ['/dev/ttyUSB0', '/dev/ttyUSB1'],
        error: '2 adapters gave a good answer: /dev/ttyUSB0, /dev/ttyUSB1. Select one of them',
      },
    ])('publishes: $error', async ({ paths, error }) => {
      for (const path of paths) answers[path] = register()
      await add()

      send('{"probe":true}')

      const { payload } = await waitForMessage(RESULT)
      expect(payload).toMatchObject({ ok: false, error, command: { probe: true } })
      expect(payload).toMatchObject({ probed: [{ adapter: left }, { adapter: right }] })
      expect(payload).not.toHaveProperty('selected')
    })

    test.each<[string, string]>([
      ['', 'The message is not valid JSON'],
      ['probe', 'The message is not valid JSON'],
      ...['null', 'true', '{}', '[]', '{"probe":false}', '{"probe":1}', '{"probe":true,"x":1}'].map(
        (payload): [string, string] => [
          payload,
          'The message must be the JSON object {"probe": true}',
        ]
      ),
    ])('refuses the message %s', async (payload, error) => {
      await add()

      send(payload)

      const result = await waitForMessage(RESULT)
      expect(result.payload).toMatchObject({ ok: false, error })
      expect(result.payload).not.toHaveProperty('command')
      expect(log).toEqual([])
    })

    test('ignores a retained command', async () => {
      const warned = new Promise<void>((resolve) => {
        jest.mocked(console.warn).mockImplementation((message) => {
          if (message === 'Ignored a retained adapter command for device meter1') resolve()
        })
      })
      send('{"probe":true}', true)

      await start([meter('meter1')])

      await warned
      expect(log).toEqual([])
      expect(messages.map(({ topic }) => topic)).not.toContain(RESULT)
    })

    test('is not there for a device with a path', async () => {
      const topics: string[] = []
      const allSubscribed = new Promise<void>((resolve) => {
        broker.broker.on('subscribe', (subscriptions) => {
          topics.push(...subscriptions.map(({ topic }) => topic))
          if (topics.includes('modbus/last')) resolve()
        })
      })
      answers = { '/dev/ttyUSB9': register() }
      await start([meter('meter1', '/dev/ttyUSB9')])
      await waitForMessage('modbus/meter1/data')
      // The broker tells about a subscription later than it sends the data
      await bridge.subscribe('last', () => undefined)
      await allSubscribed

      expect(topics).toEqual(['modbus/bridge/status', 'modbus/meter1/set', 'modbus/last'])
    })
  })
})
