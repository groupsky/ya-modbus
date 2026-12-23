import { connect, createServer, type AddressInfo, type Socket } from 'node:net'

import { jest } from '@jest/globals'
import type { DeviceDriver } from '@ya-modbus/driver-types'
import type { Client } from 'aedes'

import type { MqttBridge } from './types.js'
import {
  createTestBridgeConfig,
  createTestBridgeWithMockDriver,
  startTestBroker,
  waitForPublish,
  withTimeout,
  type TestBroker,
} from './utils/test-utils.js'

import { createBridge } from './index.js'

const DEVICE = {
  deviceId: 'device1',
  driver: 'ya-modbus-driver-test',
  connection: { type: 'tcp' as const, host: 'localhost', port: 502, slaveId: 1 },
  polling: { interval: 60000 },
}

// The stop gives the broker 2 s
const STOP_LIMIT_MS = 4000

interface Proxy {
  url: string
  /** Forward nothing any more, as when the network or the broker is frozen */
  freeze: () => void
  unfreeze: () => void
  /** Reset the connection when the client sends its DISCONNECT */
  resetAtDisconnect: () => void
  /** Sockets that the bridge did not close. Sends a PINGRESP: a closed socket answers with a reset. */
  openSockets: () => number
  close: () => Promise<void>
}

/** TCP proxy between the bridge and the broker, to break the connection on purpose */
async function startProxy(brokerPort: number): Promise<Proxy> {
  let frozen = false
  let reset = false
  const clients = new Set<Socket>()
  const upstreams = new Set<Socket>()
  const server = createServer({ allowHalfOpen: true }, (client) => {
    const upstream = connect(brokerPort, '127.0.0.1')
    clients.add(client)
    upstreams.add(upstream)
    client.on('data', (data) => {
      // DISCONNECT is the last packet of a client: 0xe0 0x00
      if (reset && data.at(-2) === 0xe0 && data.at(-1) === 0) client.resetAndDestroy()
      else if (!frozen) upstream.write(data)
    })
    upstream.on('data', (data) => {
      if (!frozen) client.write(data)
    })
    // A frozen peer does not answer the end of the connection either
    client.on('end', () => {
      if (!frozen) client.end()
    })
    client.on('error', () => undefined)
    upstream.on('error', () => undefined)
    client.on('close', () => {
      clients.delete(client)
      upstream.destroy()
    })
    upstream.on('close', () => client.destroy())
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `mqtt://127.0.0.1:${(server.address() as AddressInfo).port}`,
    freeze: () => {
      frozen = true
    },
    unfreeze: () => {
      frozen = false
    },
    resetAtDisconnect: () => {
      reset = true
    },
    openSockets: () => {
      for (const client of clients) client.write(Buffer.from([0xd0, 0]))
      return clients.size
    },
    close: async () => {
      for (const socket of [...clients, ...upstreams]) socket.destroy()
      await new Promise((resolve) => server.close(resolve))
    },
  }
}

async function waitUntil(condition: () => boolean, what: string): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const done = new Promise<void>((resolve) => {
    timer = setInterval(() => {
      if (condition()) resolve()
    }, 5)
  })
  await withTimeout(done, 2000, `Timeout waiting for ${what}`).finally(() => clearInterval(timer))
}

describe('Bridge stop while the broker is away or does not answer', () => {
  let broker: TestBroker
  let proxy: Proxy

  beforeEach(async () => {
    broker = await startTestBroker()
    proxy = await startProxy(broker.port)
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    await proxy.close()
    await broker.close()
  })

  const proxyConfig = (reconnectPeriod = 30): ReturnType<typeof createTestBridgeConfig> =>
    createTestBridgeConfig(broker, { mqtt: { url: proxy.url, reconnectPeriod } })

  // Resolves when the broker has sent the message and the bridge had time to get it
  const publishFromBroker = async (topic: string): Promise<void> => {
    await new Promise<void>((resolve, reject) => {
      broker.broker.publish(
        { cmd: 'publish', topic, payload: Buffer.from('x'), qos: 0, retain: false, dup: false },
        (error) => (error ? reject(error) : resolve())
      )
    })
    await new Promise((resolve) => setTimeout(resolve, 50))
  }

  const bridgeWithDriver = (
    reconnectPeriod?: number
  ): { bridge: MqttBridge; mockDriver: jest.Mocked<DeviceDriver> } => {
    const { config, driverLoader, mockDriver } = createTestBridgeWithMockDriver(
      broker,
      proxyConfig(reconnectPeriod)
    )
    return { bridge: createBridge(config, { driverLoader }), mockDriver }
  }

  test('a frozen connection does not hold up the stop', async () => {
    const bridge = createBridge(proxyConfig())
    await bridge.start()
    proxy.freeze()

    await withTimeout(bridge.stop(), STOP_LIMIT_MS, 'stop() did not finish')

    expect(bridge.getStatus()).toMatchObject({ state: 'stopped', mqttConnected: false })
    await waitUntil(() => proxy.openSockets() === 0, 'the socket to close')
  })

  test('a frozen connection with an open subscribe does not hold up the stop', async () => {
    const { bridge } = bridgeWithDriver()
    await bridge.start()
    proxy.freeze()
    await bridge.addDevice(DEVICE)

    await withTimeout(bridge.stop(), STOP_LIMIT_MS, 'stop() did not finish')

    expect(bridge.getStatus().state).toBe('stopped')
    await waitUntil(() => proxy.openSockets() === 0, 'the socket to close')
  })

  test('a device added while the broker is away does not hold up the stop', async () => {
    const { bridge } = bridgeWithDriver(60000)
    await bridge.start()
    await proxy.close()
    await waitUntil(() => bridge.getStatus().mqttConnected === false, 'the lost connection')
    await bridge.addDevice(DEVICE)

    // Not even the 2 s for a broker that does not answer
    await withTimeout(bridge.stop(), 1000, 'stop() did not finish')

    expect(bridge.getStatus().state).toBe('stopped')
  })

  test('a connection reset during the stop does not crash the process', async () => {
    const bridge = createBridge(proxyConfig())
    await bridge.start()
    proxy.resetAtDisconnect()

    // An 'error' event without a listener is an uncaught exception, which fails the test
    await withTimeout(bridge.stop(), 1000, 'stop() did not finish')

    expect(bridge.getStatus().state).toBe('stopped')
  })

  test('a stop during a connect attempt closes the socket and causes no error', async () => {
    const ready = new Promise<Client>((resolve) => broker.broker.once('clientReady', resolve))
    const bridge = createBridge(proxyConfig())
    await bridge.start()
    const client = await ready

    // The next login is refused, but only after the stop
    let refuse: (() => void) | undefined
    broker.broker.authenticate = (_client, _user, _pass, done) => {
      refuse = () => done(null, false)
    }
    client.conn.destroy()
    await waitUntil(() => refuse !== undefined, 'the login of the reconnect')

    await withTimeout(bridge.stop(), 1000, 'stop() did not finish')
    // The bridge closes the socket, not the refused login
    await waitUntil(() => proxy.openSockets() === 0, 'the socket to close')
    refuse?.()

    // Time for the answer to arrive: an uncaught exception fails the test
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(bridge.getStatus().state).toBe('stopped')
  })

  test('a reconnect during the stop does not start the polls again', async () => {
    const { bridge, mockDriver } = bridgeWithDriver()
    const ready = new Promise<Client>((resolve) => broker.broker.once('clientReady', resolve))
    await bridge.start()
    const client = await ready
    await bridge.addDevice({ ...DEVICE, polling: { interval: 100 } })
    client.conn.destroy()
    await waitUntil(() => bridge.getStatus().mqttConnected === false, 'the lost connection')

    const statuses: string[] = []
    broker.broker.on('publish', (packet) => {
      if (packet.topic === 'modbus/bridge/status') statuses.push(packet.payload.toString())
    })
    // Unloading the driver takes until the bridge is connected again
    mockDriver.destroy = jest.fn(() =>
      waitUntil(() => bridge.getStatus().mqttConnected === true, 'the reconnect')
    )
    await bridge.stop()
    mockDriver.readDataPoints.mockClear()
    await new Promise((resolve) => setTimeout(resolve, 250))

    expect(mockDriver.readDataPoints).not.toHaveBeenCalled()
    expect(statuses).not.toContain('online')
    expect(statuses.at(-1)).toBe('offline')
    expect(bridge.getStatus().state).toBe('stopped')
  })

  test('a stop before the first connect rejects the start', async () => {
    broker.broker.authenticate = () => undefined
    const bridge = createBridge(proxyConfig())
    const startError = bridge.start().then(
      () => undefined,
      (error: Error) => error.message
    )
    await waitUntil(() => proxy.openSockets() === 1, 'the connect attempt')

    await withTimeout(bridge.stop(), 1000, 'stop() did not finish')

    expect(await withTimeout(startError, 1000, 'start() did not settle')).toBe(
      'The bridge was stopped before it connected'
    )
    await waitUntil(() => proxy.openSockets() === 0, 'the socket to close')
  })

  test('two stops at once finish together, and the bridge can start again', async () => {
    const bridge = createBridge(proxyConfig())
    await bridge.start()
    proxy.freeze()

    // The second one must not finish while the first one still closes the client
    let firstDone = false
    void bridge.stop().then(() => {
      firstDone = true
    })
    await withTimeout(bridge.stop(), STOP_LIMIT_MS, 'stop() did not finish')
    expect(firstDone).toBe(true)

    proxy.unfreeze()
    await bridge.start()
    expect(bridge.getStatus()).toMatchObject({ state: 'running', mqttConnected: true })
    await bridge.stop()
  })

  test('a start during the stop is refused and leaves no connection open', async () => {
    const bridge = createBridge(proxyConfig())
    await bridge.start()

    const stopped = bridge.stop()
    await expect(bridge.start()).rejects.toThrow('The bridge is still stopping')
    await stopped

    expect(bridge.getStatus()).toMatchObject({ state: 'stopped', mqttConnected: false })
    await waitUntil(() => proxy.openSockets() === 0, 'the socket to close')
  })

  test('a driver that fails to unload does not leave the MQTT client open', async () => {
    const { bridge, mockDriver } = bridgeWithDriver()
    await bridge.start()
    await bridge.addDevice(DEVICE)
    mockDriver.destroy = jest.fn(() => Promise.reject(new Error('destroy failed')))

    await expect(bridge.stop()).rejects.toThrow('destroy failed')

    expect(bridge.getStatus()).toMatchObject({ state: 'stopped', mqttConnected: false })
    await waitUntil(() => proxy.openSockets() === 0, 'the socket to close')
  })

  test('a subscribe that the broker answers during the stop calls no handler', async () => {
    let answer: (() => void) | undefined
    broker.broker.authorizeSubscribe = (_client, subscription, done) => {
      if (subscription.topic === 'modbus/cmd') answer = () => done(null, subscription)
      else done(null, subscription)
    }
    const { bridge, mockDriver } = bridgeWithDriver()
    await bridge.start()
    await bridge.addDevice(DEVICE)
    const handler = jest.fn()
    const subscribed = bridge.subscribe('cmd', handler)
    await waitUntil(() => answer !== undefined, 'the subscribe')

    // The answer and a message arrive while the driver unloads
    mockDriver.destroy = jest.fn(async () => {
      answer?.()
      await subscribed
      await publishFromBroker('modbus/cmd')
    })
    await bridge.stop()
    expect(mockDriver.destroy).toHaveBeenCalled()

    // The next start knows nothing of the subscription
    broker.broker.authorizeSubscribe = (_client, subscription, done) => done(null, subscription)
    await bridge.start()
    await publishFromBroker('modbus/cmd')
    await bridge.stop()

    expect(handler).not.toHaveBeenCalled()
  })

  test('a clean stop publishes offline before the disconnect', async () => {
    const bridge = createBridge(proxyConfig())
    const online = waitForPublish(broker, 'modbus/bridge/status')
    await bridge.start()
    await online
    const events: string[] = []
    broker.broker.on('publish', (packet) => {
      if (packet.topic === 'modbus/bridge/status') events.push(packet.payload.toString())
    })
    broker.broker.on('clientDisconnect', () => events.push('disconnected'))

    await bridge.stop()
    await waitUntil(() => events.includes('disconnected'), 'the disconnect')

    // Once: a clean disconnect does not use the last-will
    expect(events).toEqual(['offline', 'disconnected'])
  })
})
