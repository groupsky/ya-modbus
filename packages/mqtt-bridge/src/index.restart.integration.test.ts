import type { MqttBridge } from './types.js'
import {
  createTestBridgeWithMockDriver,
  startTestBroker,
  waitForPublish,
  waitForSubscribe,
  withTimeout,
  type TestBroker,
} from './utils/test-utils.js'

import { createBridge } from './index.js'

const device = (deviceId: string): Parameters<MqttBridge['addDevice']>[0] => ({
  deviceId,
  driver: 'ya-modbus-driver-test',
  connection: { type: 'tcp', host: 'localhost', port: 502, slaveId: 1 },
  polling: { interval: 100 },
})

// stop() used to keep the devices in the polling scheduler and in the stats, so the next start()
// polled them with drivers that were destroyed
describe('Bridge that is started again after a stop', () => {
  let broker: TestBroker

  beforeEach(async () => {
    broker = await startTestBroker()
  })

  afterEach(async () => {
    await broker.close()
  })

  test.each([
    ['dynamic', { power: 5 }],
    // The values of a static point are kept, so old ones could be published without a read
    ['static', { serial: 'A1' }],
  ] as const)(
    'polls only the devices added after the stop, with %s data points',
    async (pollType, values) => {
      const { config, driverLoader, mockDriver } = createTestBridgeWithMockDriver(broker, {
        statsInterval: 1,
      })
      const [id] = Object.keys(values) as [string]
      Object.assign(mockDriver.dataPoints, [{ id, name: id, type: 'string', pollType }])
      mockDriver.readDataPoints.mockResolvedValue(values)
      const bridge = createBridge(config, { driverLoader })

      await bridge.start()
      try {
        const firstData = waitForPublish(broker, 'modbus/old/data', 2000)
        await bridge.addDevice(device('old'))
        await firstData
        await bridge.stop()
        const readsOfFirstRun = mockDriver.readDataPoints.mock.calls.length

        const topics: string[] = []
        broker.broker.on('publish', ({ topic }) => topics.push(topic))
        await bridge.start()
        const stats = waitForPublish(broker, 'modbus/new/stats', 3000)
        await bridge.addDevice(device('new'))
        const { payload } = await stats
        expect(JSON.parse(payload.toString())).toMatchObject({ deviceId: 'new', errors: 0 })
        expect(topics).toContain('modbus/new/data')

        expect(topics.filter((topic) => topic.startsWith('modbus/old/'))).toEqual([])
        expect(mockDriver.readDataPoints).toHaveBeenCalledTimes(readsOfFirstRun)
        expect(bridge.listDevices().map(({ deviceId }) => deviceId)).toEqual(['new'])
      } finally {
        await bridge.stop()
      }
    }
  )

  test('does not mix an operation of the first run that is still in flight into the second run', async () => {
    const { config, driverLoader, mockDriver } = createTestBridgeWithMockDriver(broker)
    Object.assign(mockDriver.dataPoints, [{ id: 'power', type: 'number', access: 'rw' }])
    let endWrite: () => void = () => undefined
    const writeStarted = new Promise<void>((resolve) => {
      mockDriver.writeDataPoint.mockImplementation(() => {
        resolve()
        return new Promise<void>((end) => (endWrite = end))
      })
    })
    const bridge = createBridge(config, { driverLoader })

    await bridge.start()
    try {
      const subscribed = waitForSubscribe(broker, 'modbus/old/set')
      await bridge.addDevice({ ...device('old'), polling: { interval: 60000 }, allowWrites: true })
      await subscribed
      await bridge.publish('old/set', '{"power":1}')
      await withTimeout(writeStarted, 2000, 'Timeout waiting for the write')
      await bridge.stop()

      const topics: string[] = []
      broker.broker.on('publish', ({ topic }) => topics.push(topic))
      await bridge.start()
      // On the same connection. Its polls do not wait for the old write.
      const data = waitForPublish(broker, 'modbus/new/data', 2000)
      await bridge.addDevice(device('new'))
      await data

      endWrite()
      await waitForPublish(broker, 'modbus/new/data', 2000)
      expect(topics.filter((topic) => topic.startsWith('modbus/old/'))).toEqual([])
      // The driver is destroyed, so it is not read after the write
      expect(mockDriver.readDataPoints).not.toHaveBeenCalled()
    } finally {
      await bridge.stop()
    }
  })

  test('forgets the devices of the first run also when a driver fails to unload', async () => {
    const { config, driverLoader, mockDriver } = createTestBridgeWithMockDriver(broker)
    mockDriver.destroy = () => Promise.reject(new Error('destroy failed'))
    const bridge = createBridge(config, { driverLoader })

    await bridge.start()
    await bridge.addDevice(device('old'))
    await expect(bridge.stop()).rejects.toThrow('destroy failed')

    expect(bridge.listDevices()).toEqual([])
    await bridge.start()
    await bridge.stop()
  })
})
