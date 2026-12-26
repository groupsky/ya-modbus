import { jest } from '@jest/globals'
import type { Client } from 'aedes'
import mqtt from 'mqtt'

import {
  createTestBridgeConfig,
  startTestBroker,
  waitForPublish,
  waitForSubscribe,
  withTimeout,
  withBridgeAndMockDriver,
  type TestBroker,
} from './utils/test-utils.js'

import { createBridge } from './index.js'

/** Read the retained message of a topic, as a new subscriber sees it */
async function readRetained(url: string, topic: string): Promise<string | undefined> {
  const reader = await mqtt.connectAsync(url)
  try {
    const message = new Promise<string>((resolve) => {
      reader.on('message', (_topic, payload, packet) => {
        if (packet.retain) resolve(payload.toString())
      })
    })
    await reader.subscribeAsync(topic)
    // A topic without a retained message sends nothing
    return await Promise.race([
      message,
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 300)),
    ])
  } finally {
    await reader.endAsync()
  }
}

describe('Bridge availability', () => {
  let broker: TestBroker
  test('a refused first login rejects start and stops retries', async () => {
    let attempts = 0
    broker.broker.authenticate = (_client, _user, _pass, done) => {
      attempts++
      done(null, false)
    }
    const bridge = createBridge(
      createTestBridgeConfig(broker, {
        mqtt: { url: broker.url, reconnectPeriod: 30 },
      })
    )
    try {
      await expect(bridge.start()).rejects.toThrow(/not authorized/i)
      await new Promise((resolve) => setTimeout(resolve, 200))
      expect(attempts).toBe(1)
    } finally {
      await bridge.stop()
    }
  })

  test('repeated login refusals log once and publishing resumes after reconnect', async () => {
    const bridge = createBridge(
      createTestBridgeConfig(broker, {
        mqtt: { url: broker.url, reconnectPeriod: 30 },
      })
    )
    const ready = new Promise<Client>((resolve) => broker.broker.once('clientReady', resolve))
    const online = waitForPublish(broker, 'modbus/bridge/status')
    await bridge.start()
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const client = await ready
      await online
      let attempts = 0
      broker.broker.authenticate = (_client, _user, _pass, done) => {
        done(null, ++attempts > 2)
      }
      client.conn.destroy()
      for (const expected of ['offline', 'online']) {
        const packet = await waitForPublish(broker, 'modbus/bridge/status', 2000)
        expect(packet.payload.toString()).toBe(expected)
      }
      expect(log.mock.calls.filter((args) => /not authorized/i.test(args.join(' ')))).toHaveLength(
        1
      )
    } finally {
      log.mockRestore()
      await bridge.stop()
    }
  })

  beforeEach(async () => {
    broker = await startTestBroker()
  })

  let old: mqtt.MqttClient | undefined

  afterEach(async () => {
    old?.end(true)
    old = undefined
    await broker.close()
  })

  test('the retained bridge status is online while running and offline after a stop', async () => {
    const config = createTestBridgeConfig(broker)

    // A restart: the status follows every start and stop
    for (let run = 0; run < 2; run++) {
      const bridge = createBridge(config)
      await bridge.start()
      expect(await readRetained(broker.url, 'modbus/bridge/status')).toBe('online')

      await bridge.stop()
      expect(await readRetained(broker.url, 'modbus/bridge/status')).toBe('offline')
    }
  })

  test('the last-will sets the retained bridge status to offline when the connection is lost', async () => {
    const config = createTestBridgeConfig(broker, { mqtt: { url: broker.url, reconnectPeriod: 0 } })
    const clientReady = new Promise<Client>((resolve) => broker.broker.once('clientReady', resolve))
    const bridge = createBridge(config)
    await bridge.start()
    try {
      const client = await clientReady
      expect(await readRetained(broker.url, 'modbus/bridge/status')).toBe('online')

      // Close the connection of the bridge on the broker side, without a clean disconnect
      client.conn.destroy()

      expect(await readRetained(broker.url, 'modbus/bridge/status')).toBe('offline')
    } finally {
      await bridge.stop()
    }
  })

  test('a late last-will of an old session does not leave the bridge status offline', async () => {
    // The host of the old bridge lost its power: the broker notices it only after the keepalive
    const oldSession = await new Promise<Client>((resolve) => {
      broker.broker.once('clientReady', resolve)
      old = mqtt.connect(broker.url, {
        reconnectPeriod: 0,
        will: {
          topic: 'modbus/bridge/status',
          payload: Buffer.from('offline'),
          qos: 1,
          retain: true,
        },
      })
    })
    const bridge = createBridge(createTestBridgeConfig(broker))
    const online = waitForPublish(broker, 'modbus/bridge/status')
    const subscribed = waitForSubscribe(broker, 'modbus/bridge/status')
    await bridge.start()
    await online
    await subscribed

    const statuses: string[] = []
    const corrected = new Promise<void>((resolve) => {
      broker.broker.on('publish', (packet) => {
        if (packet.topic !== 'modbus/bridge/status') return
        statuses.push(packet.payload.toString())
        if (statuses.length === 2) resolve()
      })
    })
    oldSession.conn.destroy()
    await withTimeout(corrected, 2000, () => `Only got ${statuses.join(', ')}`)

    expect(statuses).toEqual(['offline', 'online'])
    expect(await readRetained(broker.url, 'modbus/bridge/status')).toBe('online')

    // Its own offline is not corrected
    await bridge.stop()
    expect(await readRetained(broker.url, 'modbus/bridge/status')).toBe('offline')
  })

  test('a user of the bridge who subscribes to the bridge status gets the retained value', async () => {
    const bridge = createBridge(createTestBridgeConfig(broker))
    const subscribed = waitForSubscribe(broker, 'modbus/bridge/status')
    await bridge.start()
    try {
      await subscribed
      const status = new Promise<string>((resolve) => {
        void bridge.subscribe('bridge/status', ({ payload, retain }) => {
          if (retain) resolve(payload.toString())
        })
      })

      expect(await withTimeout(status, 1000, 'No retained status')).toBe('online')
    } finally {
      await bridge.stop()
    }
  })

  test('a user gets the error when the broker refuses the bridge status topic', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    broker.broker.authorizeSubscribe = (_client, _subscription, done) => done(null, null)
    const bridge = createBridge(createTestBridgeConfig(broker))
    await bridge.start()
    try {
      // The first one waits for the subscribe of the bridge, the second one is sent to the broker
      for (let run = 0; run < 2; run++) {
        await expect(bridge.subscribe('bridge/status', () => {})).rejects.toThrow()
      }
    } finally {
      await bridge.stop()
      log.mockRestore()
    }
  })

  test('the correction still works after the broker refuses a subscription of a user', async () => {
    const bridge = createBridge(createTestBridgeConfig(broker))
    const subscribed = waitForSubscribe(broker, 'modbus/bridge/status')
    await bridge.start()
    try {
      await subscribed
      broker.broker.authorizeSubscribe = (_client, subscription, done) => {
        done(null, subscription.qos === 0 ? subscription : null)
      }
      await expect(bridge.subscribe('bridge/status', () => {}, { qos: 1 })).rejects.toThrow()

      const corrected = new Promise<void>((resolve) => {
        let offline = false
        broker.broker.on('publish', ({ topic, payload }) => {
          if (topic !== 'modbus/bridge/status') return
          if (payload.toString() === 'offline') offline = true
          else if (offline) resolve()
        })
      })
      await bridge.publish('bridge/status', 'offline', { retain: true })
      await withTimeout(corrected, 1000, 'The status stayed offline')
    } finally {
      await bridge.stop()
    }
  })

  test('a subscription to the bridge status still works after a reconnect', async () => {
    const bridge = createBridge(
      createTestBridgeConfig(broker, { mqtt: { url: broker.url, reconnectPeriod: 30 } })
    )
    const ready = new Promise<Client>((resolve) => broker.broker.once('clientReady', resolve))
    const subscribed = waitForSubscribe(broker, 'modbus/bridge/status')
    await bridge.start()
    try {
      const client = await ready
      await subscribed
      const seen: string[] = []
      await bridge.subscribe('bridge/status', ({ payload }) => seen.push(payload.toString()))

      const subscribedAgain = waitForSubscribe(broker, 'modbus/bridge/status')
      client.conn.destroy()
      await subscribedAgain
      seen.length = 0

      const online = waitForPublish(broker, 'modbus/bridge/status')
      await bridge.publish('bridge/status', 'online', { retain: true })
      await online
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(seen).toContain('online')
    } finally {
      await bridge.stop()
    }
  })

  test.each([
    { value: 'custom', expected: [['custom', true]] },
    // An empty retained message removes the retained value
    { value: '', expected: [] },
  ])(
    'a subscribe after the bridge status "$value" came gets the current retained value',
    async ({ value, expected }) => {
      const bridge = createBridge(createTestBridgeConfig(broker))
      await bridge.start()
      try {
        const came = new Promise<void>((resolve) => {
          void bridge.subscribe('bridge/status', ({ payload, retain }) => {
            // Not retained: a live message, sent after the subscription
            if (!retain && payload.toString() === value) resolve()
          })
        })
        await bridge.publish('bridge/status', value, { retain: true })
        await withTimeout(came, 1000, 'The status did not come')

        const seen: Array<[string, boolean]> = []
        await bridge.subscribe('bridge/status', ({ payload, retain }) =>
          seen.push([payload.toString(), retain])
        )
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(seen).toEqual(expected)
      } finally {
        await bridge.stop()
      }
    }
  )

  test('a user of the bridge cannot turn the correction off with unsubscribe', async () => {
    const bridge = createBridge(createTestBridgeConfig(broker))
    const subscribed = waitForSubscribe(broker, 'modbus/bridge/status')
    await bridge.start()
    try {
      await subscribed
      const seen: string[] = []
      await bridge.subscribe('bridge/status', ({ payload }) => seen.push(payload.toString()))
      await bridge.unsubscribe('bridge/status')
      seen.length = 0

      const corrected = new Promise<void>((resolve) => {
        let offline = false
        broker.broker.on('publish', ({ topic, payload }) => {
          if (topic !== 'modbus/bridge/status') return
          if (payload.toString() === 'offline') offline = true
          else if (offline) resolve()
        })
      })
      await bridge.publish('bridge/status', 'offline', { retain: true })
      await withTimeout(corrected, 1000, 'The status stayed offline')

      expect(seen).toEqual([])
    } finally {
      await bridge.stop()
    }
  })

  test('the retained device status has the first state, and a removed device has none', async () => {
    const device = {
      deviceId: 'device1',
      driver: 'ya-modbus-driver-test',
      connection: { type: 'tcp' as const, host: 'localhost', port: 502, slaveId: 1 },
      polling: { interval: 60000 },
    }
    const readStatus = async (): Promise<unknown> => {
      const payload = await readRetained(broker.url, 'modbus/device1/status')
      return payload === undefined ? undefined : JSON.parse(payload)
    }

    // A restart: each start publishes the first state again
    for (let run = 0; run < 2; run++) {
      await withBridgeAndMockDriver(broker, async (bridge) => {
        const published = waitForPublish(broker, 'modbus/device1/status')
        await bridge.addDevice(device)
        await published
        expect(await readStatus()).toEqual({
          deviceId: 'device1',
          timestamp: expect.any(Number),
          state: 'connected',
        })
      })
    }

    await withBridgeAndMockDriver(broker, async (bridge) => {
      const published = waitForPublish(broker, 'modbus/device1/status')
      await bridge.addDevice(device)
      await published
      const cleared = waitForPublish(broker, 'modbus/device1/status')
      await bridge.removeDevice('device1')
      expect((await cleared).payload).toHaveLength(0)
      expect(await readStatus()).toBeUndefined()
    })
  })
})
