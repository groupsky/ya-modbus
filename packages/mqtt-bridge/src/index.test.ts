import type { EventEmitter } from 'events'

import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import type { DeviceDriver } from '@ya-modbus/driver-types'
import mqtt from 'mqtt'

import { DeviceManager } from './device-manager.js'
import { DriverLoader } from './driver-loader.js'
import { PollingScheduler } from './polling-scheduler.js'
import type { DeviceConfig } from './types.js'

import { createBridge } from './index.js'

/**
 * Wait for a Jest mock to be called with retry
 * More deterministic than arbitrary setTimeout
 */
async function waitForMockCall(
  mockFn: jest.Mock,
  timeoutMs = 1000,
  intervalMs = 10
): Promise<void> {
  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    if (mockFn.mock.calls.length > 0) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  throw new Error(`Mock was not called within ${timeoutMs}ms`)
}

jest.mock('mqtt')
jest.mock('./device-manager.js')
jest.mock('./driver-loader.js')
jest.mock('./polling-scheduler.js')

const mockedMqtt = mqtt as jest.Mocked<typeof mqtt>
const MockedDeviceManager = DeviceManager as jest.MockedClass<typeof DeviceManager>
const MockedDriverLoader = DriverLoader as jest.MockedClass<typeof DriverLoader>
const MockedPollingScheduler = PollingScheduler as jest.MockedClass<typeof PollingScheduler>

interface MockMqttClient extends EventEmitter {
  end: jest.Mock<(force?: boolean, opts?: object, cb?: () => void) => void>
  publish: jest.Mock<
    (topic: string, payload: string | Buffer, opts: object, cb?: (error?: Error) => void) => void
  >
  subscribe: jest.Mock<
    (topic: string | string[], opts: object, cb?: (error?: Error) => void) => void
  >
  unsubscribe: jest.Mock<(topic: string | string[], cb?: (error?: Error) => void) => void>
  connected: boolean
}

describe('createBridge', () => {
  let mockClient: MockMqttClient
  let eventHandlers: Map<string, ((...args: unknown[]) => void)[]>

  beforeEach(() => {
    eventHandlers = new Map()

    // Reset all mocks
    jest.clearAllMocks()

    // Setup DeviceManager mock
    MockedDeviceManager.mockImplementation(() => {
      const devices = new Map()
      return {
        addDevice: jest.fn<DeviceManager['addDevice']>().mockImplementation((config) => {
          if (devices.has(config.deviceId)) {
            return Promise.reject(new Error(`Device ${config.deviceId} already exists`))
          }
          devices.set(config.deviceId, {
            deviceId: config.deviceId,
            state: config.enabled !== false ? 'connected' : 'disconnected',
            enabled: config.enabled ?? true,
            connected: config.enabled !== false,
          })
          return Promise.resolve()
        }),
        removeDevice: jest
          .fn<DeviceManager['removeDevice']>()
          .mockImplementation((deviceId: string) => {
            if (!devices.has(deviceId)) {
              return Promise.reject(new Error(`Device ${deviceId} not found`))
            }
            devices.delete(deviceId)
            return Promise.resolve()
          }),
        getDevice: jest
          .fn<DeviceManager['getDevice']>()
          .mockImplementation((deviceId) => devices.get(deviceId)),
        listDevices: jest.fn().mockImplementation(() => Array.from(devices.values())),
        getDeviceCount: jest.fn().mockImplementation(() => devices.size),
        updateDeviceState: jest.fn(),
        clear: jest.fn().mockImplementation(() => {
          devices.clear()
          return Promise.resolve()
        }),
        getDeviceConfig: jest.fn(),
      } as any
    })

    // Setup DriverLoader mock
    MockedDriverLoader.mockImplementation(() => {
      const mockDriver = {
        name: 'test-device',
        manufacturer: 'Test',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }
      return {
        loadDriver: jest.fn(),
        unloadDriver: jest.fn(),
        getDriver: jest.fn().mockReturnValue(mockDriver),
        getConnectionError: jest.fn(),
        closeAllTransports: jest.fn(),
      } as any
    })

    // Setup PollingScheduler mock
    MockedPollingScheduler.mockImplementation(() => {
      return {
        scheduleDevice: jest.fn(),
        unscheduleDevice: jest.fn(),
        whenIdle: () => Promise.resolve(),
        start: jest.fn(),
        stop: jest.fn(),
        clear: jest.fn(),
        isScheduled: jest.fn(),
      } as any
    })

    mockClient = {
      on: jest.fn((event: string, handler: (...args: unknown[]) => void) => {
        if (!eventHandlers.has(event)) {
          eventHandlers.set(event, [])
        }
        eventHandlers.get(event)?.push(handler)
        return mockClient
      }),
      removeAllListeners: jest.fn(() => {
        eventHandlers.clear()
        return mockClient
      }),
      end: jest.fn((_force, _opts, cb) => {
        if (typeof cb === 'function') {
          cb()
        }
      }),
      publish: jest.fn((_topic, _payload, _opts, cb) => {
        if (typeof cb === 'function') {
          cb()
        }
      }),
      subscribe: jest.fn((_topic, _opts, cb) => {
        if (typeof cb === 'function') {
          cb()
        }
      }),
      unsubscribe: jest.fn((_topic, cb) => {
        if (typeof cb === 'function') {
          cb()
        }
      }),
      connected: false,
    } as unknown as MockMqttClient

    mockedMqtt.connect.mockReturnValue(mockClient as unknown as mqtt.MqttClient)
  })

  const emitEvent = (event: string, ...args: unknown[]): void => {
    // Update connected state based on events
    if (event === 'connect') {
      mockClient.connected = true
    } else if (event === 'disconnect' || event === 'offline' || event === 'error') {
      mockClient.connected = false
    }

    const handlers = eventHandlers.get(event) ?? []
    handlers.forEach((handler) => handler(...args))
  }

  it('should create a bridge instance', () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    expect(bridge).toBeDefined()
    expect(bridge.start).toBeInstanceOf(Function)
    expect(bridge.stop).toBeInstanceOf(Function)
    expect(bridge.getStatus).toBeInstanceOf(Function)
  })

  it('should have initial status as stopped and not connected', () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    const status = bridge.getStatus()
    expect(status.state).toBe('stopped')
    expect(status.deviceCount).toBe(0)
    expect(status.mqttConnected).toBe(false)
  })

  it('should connect to MQTT broker when started', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://test-broker:1883',
        clientId: 'test-client',
        username: 'user',
        password: 'pass',
      },
    })

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    expect(mockedMqtt.connect).toHaveBeenCalledWith('mqtt://test-broker:1883', {
      clientId: 'test-client',
      username: 'user',
      password: 'pass',
      clean: true,
      reconnectPeriod: 5000,
      reconnectOnConnackError: true,
      resubscribe: true,
      will: {
        topic: 'modbus/bridge/status',
        payload: Buffer.from('offline'),
        qos: 1,
        retain: true,
      },
    })
    expect(mockClient.publish).toHaveBeenCalledWith(
      'modbus/bridge/status',
      'online',
      { qos: 0, retain: true },
      expect.any(Function)
    )

    const status = bridge.getStatus()
    expect(status.state).toBe('running')
    expect(status.mqttConnected).toBe(true)
  })

  it('should log to the logger of the config when the bridge status is not published', async () => {
    const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }
    const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' }, logger })
    const error = new Error('Not authorized')
    mockClient.publish.mockImplementationOnce((_topic, _payload, _opts, cb) => cb?.(error))

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    expect(logger.error).toHaveBeenCalledWith('Failed to publish modbus/bridge/status:', error)
  })

  it('should handle MQTT connection errors', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    const startPromise = bridge.start()
    const error = new Error('Connection failed')
    emitEvent('error', error)

    await expect(startPromise).rejects.toThrow('Connection failed')
    expect(mockClient.end).toHaveBeenCalledWith(true)

    const status = bridge.getStatus()
    expect(status.state).toBe('error')
    expect(status.mqttConnected).toBe(false)
    expect(status.errors).toEqual(['Connection failed'])
  })

  // Node gives an AggregateError without a message when every address of a host name fails
  it('should name the error code when a connection error has no message', async () => {
    const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
    const refused = (): Error => Object.assign(new AggregateError([]), { code: 'ECONNREFUSED' })

    const failedStart = bridge.start()
    emitEvent('error', refused())
    await expect(failedStart).rejects.toThrow('ECONNREFUSED')

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      emitEvent('error', refused())
      expect(errorSpy).toHaveBeenCalledWith('MQTT connection error: ECONNREFUSED')
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('should forget the write topics when stopped after a failed start', async () => {
    const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
    await bridge.addDevice({
      deviceId: 'device1',
      driver: 'ya-modbus-driver-test',
      connection: { type: 'rtu', port: '/dev/ttyUSB0', slaveId: 1 },
    })
    const failedStart = bridge.start()
    emitEvent('error', new Error('Connection failed'))
    await expect(failedStart).rejects.toThrow('Connection failed')
    await bridge.stop()
    mockClient.subscribe.mockClear()

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    expect(mockClient.subscribe).not.toHaveBeenCalledWith(
      'modbus/device1/set',
      expect.anything(),
      expect.anything()
    )
  })

  it('should disconnect from MQTT broker when stopped', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    await bridge.stop()

    expect(mockClient.end).toHaveBeenCalled()

    const status = bridge.getStatus()
    expect(status.state).toBe('stopped')
    expect(status.mqttConnected).toBe(false)
  })

  it('should handle stop when not connected', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    await bridge.stop()

    const status = bridge.getStatus()
    expect(status.state).toBe('stopped')
    expect(status.mqttConnected).toBe(false)
  })

  it('should update status when MQTT disconnects', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    emitEvent('disconnect')

    const status = bridge.getStatus()
    expect(status.mqttConnected).toBe(false)
  })

  it('should update status when MQTT goes offline', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    emitEvent('offline')

    const status = bridge.getStatus()
    expect(status.mqttConnected).toBe(false)
  })

  it('should handle reconnection after disconnect', async () => {
    const bridge = createBridge({
      mqtt: {
        url: 'mqtt://localhost:1883',
      },
    })

    const startPromise = bridge.start()
    emitEvent('connect')
    await startPromise

    let status = bridge.getStatus()
    expect(status.state).toBe('running')
    expect(status.mqttConnected).toBe(true)

    emitEvent('disconnect')

    status = bridge.getStatus()
    expect(status.mqttConnected).toBe(false)

    emitEvent('reconnect')
    emitEvent('connect')

    status = bridge.getStatus()
    expect(status.state).toBe('running')
    expect(status.mqttConnected).toBe(true)
  })

  describe('publish', () => {
    it('should publish message to topic with prefix', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      await bridge.publish('device1/data', 'test payload')

      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/device1/data',
        'test payload',
        {},
        expect.any(Function)
      )
    })

    it('should publish message with custom topic prefix', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
        topicPrefix: 'custom',
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      await bridge.publish('device1/status', 'status payload')

      expect(mockClient.publish).toHaveBeenCalledWith(
        'custom/device1/status',
        'status payload',
        {},
        expect.any(Function)
      )
    })

    it('should publish message with QoS option', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      await bridge.publish('device1/data', 'test payload', { qos: 1 })

      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/device1/data',
        'test payload',
        { qos: 1 },
        expect.any(Function)
      )
    })

    it('should publish message with retain option', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      await bridge.publish('device1/status', 'status', { retain: true })

      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/device1/status',
        'status',
        { retain: true },
        expect.any(Function)
      )
    })

    it('should publish message with QoS and retain options', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      await bridge.publish('bridge/status', 'online', {
        qos: 2,
        retain: true,
      })

      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/bridge/status',
        'online',
        { qos: 2, retain: true },
        expect.any(Function)
      )
    })

    it('should publish Buffer payload', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const buffer = Buffer.from('binary data')
      await bridge.publish('device1/data', buffer)

      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/device1/data',
        buffer,
        {},
        expect.any(Function)
      )
    })

    it('should reject when client not initialized', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      await expect(bridge.publish('device1/data', 'payload')).rejects.toThrow(
        'MQTT client not initialized'
      )
    })

    it('should reject when client not connected', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      emitEvent('disconnect')

      await expect(bridge.publish('device1/data', 'payload')).rejects.toThrow(
        'MQTT client not connected'
      )
    })

    it('should reject when publish fails', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const publishError = new Error('Publish failed')
      mockClient.publish.mockImplementationOnce((_topic, _payload, _opts, cb) => {
        if (typeof cb === 'function') {
          cb(publishError)
        }
      })

      await expect(bridge.publish('device1/data', 'payload')).rejects.toThrow('Publish failed')
    })
  })

  describe('subscribe', () => {
    it('should subscribe to topic with prefix', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('config/devices/add', handler)

      expect(mockClient.subscribe).toHaveBeenCalledWith(
        'modbus/config/devices/add',
        { qos: 0 },
        expect.any(Function)
      )
    })

    it('should subscribe with custom topic prefix', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
        topicPrefix: 'custom',
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('config/devices/add', handler)

      expect(mockClient.subscribe).toHaveBeenCalledWith(
        'custom/config/devices/add',
        { qos: 0 },
        expect.any(Function)
      )
    })

    it('should subscribe with QoS option', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('device1/data', handler, { qos: 1 })

      expect(mockClient.subscribe).toHaveBeenCalledWith(
        'modbus/device1/data',
        { qos: 1 },
        expect.any(Function)
      )
    })

    it('should call handler when message received', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('device1/data', handler)

      const payload = Buffer.from('test message')
      const packet = { qos: 1, retain: false }
      emitEvent('message', 'modbus/device1/data', payload, packet)

      expect(handler).toHaveBeenCalledWith({
        topic: 'modbus/device1/data',
        payload,
        qos: 1,
        retain: false,
      })
    })

    it('should not call handler for unsubscribed topic', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler1 = jest.fn()
      const handler2 = jest.fn()
      await bridge.subscribe('device1/data', handler1)
      await bridge.subscribe('device2/data', handler2)

      const payload = Buffer.from('test message')
      const packet = { qos: 0, retain: false }
      emitEvent('message', 'modbus/device1/data', payload, packet)

      expect(handler1).toHaveBeenCalled()
      expect(handler2).not.toHaveBeenCalled()
    })

    it('should report a value that is not an Error when a message handler throws it', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise
      await bridge.subscribe('device1/data', () => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error
        throw 'plain text'
      })

      emitEvent('message', 'modbus/device1/data', Buffer.from('x'), { qos: 0, retain: false })

      expect(bridge.getStatus().errors).toEqual([
        'Handler error for modbus/device1/data: plain text',
      ])
      consoleErrorSpy.mockRestore()
    })

    it('should handle errors in message handlers without crashing bridge', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn(() => {
        throw new Error('Handler error')
      })
      await bridge.subscribe('device1/data', handler)

      const payload = Buffer.from('test message')
      const packet = { qos: 0, retain: false }
      emitEvent('message', 'modbus/device1/data', payload, packet)

      expect(handler).toHaveBeenCalled()
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Error in message handler for topic modbus/device1/data:',
        expect.any(Error)
      )

      const status = bridge.getStatus()
      expect(status.errors).toContain('Handler error for modbus/device1/data: Handler error')

      consoleErrorSpy.mockRestore()
    })

    it('should accumulate multiple handler errors', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn(() => {
        throw new Error('Handler error')
      })
      await bridge.subscribe('device1/data', handler)

      const payload = Buffer.from('test message')
      const packet = { qos: 0, retain: false }

      emitEvent('message', 'modbus/device1/data', payload, packet)
      emitEvent('message', 'modbus/device1/data', payload, packet)

      const status = bridge.getStatus()
      expect(status.errors).toHaveLength(2)
      expect(status.errors?.[0]).toBe('Handler error for modbus/device1/data: Handler error')
      expect(status.errors?.[1]).toBe('Handler error for modbus/device1/data: Handler error')

      consoleErrorSpy.mockRestore()
    })

    it('should reject when client not initialized', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const handler = jest.fn()
      await expect(bridge.subscribe('device1/data', handler)).rejects.toThrow(
        'MQTT client not initialized'
      )
    })

    it('should reject when client not connected', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      emitEvent('disconnect')

      const handler = jest.fn()
      await expect(bridge.subscribe('device1/data', handler)).rejects.toThrow(
        'MQTT client not connected'
      )
    })

    it('should reject when subscribe fails', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const subscribeError = new Error('Subscribe failed')
      mockClient.subscribe.mockImplementationOnce((_topic, _opts, cb) => {
        if (typeof cb === 'function') {
          cb(subscribeError)
        }
      })

      const handler = jest.fn()
      await expect(bridge.subscribe('device1/data', handler)).rejects.toThrow('Subscribe failed')
    })

    it('should forget the handlers when a subscribe and an unsubscribe fail after a stop', async () => {
      const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise
      const handler = jest.fn()
      const second = jest.fn()
      await bridge.subscribe('device1/data', handler)

      // The broker answers neither of them before the stop
      let failSubscribe: (() => void) | undefined
      let failUnsubscribe: (() => void) | undefined
      mockClient.unsubscribe.mockImplementationOnce((_topic, cb) => {
        failUnsubscribe = () => cb?.(new Error('Connection closed'))
      })
      mockClient.subscribe.mockImplementationOnce((_topic, _opts, cb) => {
        failSubscribe = () => cb?.(new Error('Connection closed'))
      })
      const unsubscribed = bridge.unsubscribe('device1/data').catch((error: Error) => error)
      const subscribed = bridge.subscribe('device2/data', second).catch((error: Error) => error)
      await bridge.stop()
      failUnsubscribe?.()
      failSubscribe?.()
      expect(await unsubscribed).toEqual(new Error('Connection closed'))
      expect(await subscribed).toEqual(new Error('Connection closed'))

      const restarted = bridge.start()
      emitEvent('connect')
      await restarted
      for (const topic of ['modbus/device1/data', 'modbus/device2/data']) {
        emitEvent('message', topic, Buffer.from('x'), { qos: 0, retain: false })
      }
      expect(handler).not.toHaveBeenCalled()
      expect(second).not.toHaveBeenCalled()
    })

    it('should keep the previous handler when a second subscribe fails', async () => {
      const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise
      const first = jest.fn()
      const second = jest.fn()
      await bridge.subscribe('device1/data', first)
      mockClient.subscribe.mockImplementationOnce((_topic, _opts, cb) =>
        cb?.(new Error('Subscribe failed'))
      )

      await expect(bridge.subscribe('device1/data', second)).rejects.toThrow('Subscribe failed')
      emitEvent('message', 'modbus/device1/data', Buffer.from('x'), { qos: 0, retain: false })

      expect(first).toHaveBeenCalledTimes(1)
      expect(second).not.toHaveBeenCalled()
    })
  })

  describe('unsubscribe', () => {
    it('should unsubscribe from topic with prefix', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('device1/data', handler)
      await bridge.unsubscribe('device1/data')

      expect(mockClient.unsubscribe).toHaveBeenCalledWith(
        'modbus/device1/data',
        expect.any(Function)
      )
    })

    it('should not call handler after unsubscribe', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('device1/data', handler)
      await bridge.unsubscribe('device1/data')

      const payload = Buffer.from('test message')
      const packet = { qos: 0, retain: false }
      emitEvent('message', 'modbus/device1/data', payload, packet)

      expect(handler).not.toHaveBeenCalled()
    })

    it('should reject when client not initialized', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      await expect(bridge.unsubscribe('device1/data')).rejects.toThrow(
        'MQTT client not initialized'
      )
    })

    it('should reject when client not connected', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      emitEvent('disconnect')

      await expect(bridge.unsubscribe('device1/data')).rejects.toThrow('MQTT client not connected')
    })

    it('should reject when unsubscribe fails', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const handler = jest.fn()
      await bridge.subscribe('device1/data', handler)
      const unsubscribeError = new Error('Unsubscribe failed')
      mockClient.unsubscribe.mockImplementationOnce((_topic, cb) => {
        if (typeof cb === 'function') {
          cb(unsubscribeError)
        }
      })

      await expect(bridge.unsubscribe('device1/data')).rejects.toThrow('Unsubscribe failed')

      // Still subscribed, so the handler stays
      emitEvent('message', 'modbus/device1/data', Buffer.from('x'), { qos: 0, retain: false })
      expect(handler).toHaveBeenCalledTimes(1)
    })
  })

  describe('Device Management', () => {
    describe('addDevice', () => {
      it('should add a new device', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        await bridge.addDevice(deviceConfig)

        const device = bridge.getDevice('device1')
        expect(device).toBeDefined()
        expect(device?.deviceId).toBe('device1')
        expect(device?.state).toBe('connected')
        expect(device?.enabled).toBe(true)
        expect(device?.connected).toBe(true)
      })

      it('warns that device ID "bridge" clashes with the bridge status topic', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
        try {
          const bridge = createBridge({
            mqtt: { url: 'mqtt://localhost:1883' },
            topicPrefix: 'home/modbus',
          })
          const startPromise = bridge.start()
          emitEvent('connect')
          await startPromise

          await bridge.addDevice({
            deviceId: 'bridge',
            driver: 'ya-modbus-driver-test',
            connection: { type: 'rtu', port: '/dev/ttyUSB0', baudRate: 9600, slaveId: 1 },
          })

          expect(warnSpy).toHaveBeenCalledWith(
            expect.stringContaining(
              'Device ID "bridge" clashes with the bridge status topic home/modbus/bridge/status'
            )
          )
        } finally {
          warnSpy.mockRestore()
        }
      })

      it('does not warn about the bridge status topic for other device IDs', async () => {
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
        try {
          const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
          const startPromise = bridge.start()
          emitEvent('connect')
          await startPromise

          await bridge.addDevice({
            deviceId: 'bridge2',
            driver: 'ya-modbus-driver-test',
            connection: { type: 'rtu', port: '/dev/ttyUSB0', baudRate: 9600, slaveId: 1 },
          })

          expect(warnSpy).not.toHaveBeenCalledWith(expect.stringContaining('bridge status topic'))
        } finally {
          warnSpy.mockRestore()
        }
      })

      it('should add device with enabled=false', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'tcp',
            host: 'localhost',
            port: 502,
            slaveId: 1,
          },
          enabled: false,
        }

        await bridge.addDevice(deviceConfig)

        const device = bridge.getDevice('device1')
        expect(device?.enabled).toBe(false)
      })

      it('should reject when device already exists', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        await bridge.addDevice(deviceConfig)

        await expect(bridge.addDevice(deviceConfig)).rejects.toThrow(
          'Device device1 already exists'
        )
      })
    })

    describe('removeDevice', () => {
      it('should remove an existing device', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        await bridge.addDevice(deviceConfig)
        await bridge.removeDevice('device1')

        const device = bridge.getDevice('device1')
        expect(device).toBeUndefined()
      })

      it('should reject when device not found', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        await expect(bridge.removeDevice('nonexistent')).rejects.toThrow(
          'Device nonexistent not found'
        )
      })
    })

    describe('getDevice', () => {
      it('should return device status', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        await bridge.addDevice(deviceConfig)

        const device = bridge.getDevice('device1')
        expect(device).toBeDefined()
        expect(device?.deviceId).toBe('device1')
      })

      it('should return undefined for nonexistent device', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const device = bridge.getDevice('nonexistent')
        expect(device).toBeUndefined()
      })
    })

    describe('listDevices', () => {
      it('should return empty array when no devices', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const devices = bridge.listDevices()
        expect(devices).toEqual([])
      })

      it('should return all devices', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const config1: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        const config2: DeviceConfig = {
          deviceId: 'device2',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'tcp',
            host: 'localhost',
            port: 502,
            slaveId: 2,
          },
        }

        await bridge.addDevice(config1)
        await bridge.addDevice(config2)

        const devices = bridge.listDevices()
        expect(devices).toHaveLength(2)
        expect(devices.map((d) => d.deviceId)).toContain('device1')
        expect(devices.map((d) => d.deviceId)).toContain('device2')
      })
    })

    describe('getStatus with devices', () => {
      it('should include correct deviceCount', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        let status = bridge.getStatus()
        expect(status.deviceCount).toBe(0)

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        await bridge.addDevice(deviceConfig)

        status = bridge.getStatus()
        expect(status.deviceCount).toBe(1)
      })
    })

    describe('getDeviceConfig', () => {
      it('should return device config', async () => {
        const bridge = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise

        const deviceConfig: DeviceConfig = {
          deviceId: 'device1',
          driver: 'ya-modbus-driver-test',
          connection: {
            type: 'rtu',
            port: '/dev/ttyUSB0',
            baudRate: 9600,
            slaveId: 1,
          },
        }

        const mockDeviceManager = new MockedDeviceManager(new MockedDriverLoader())
        mockDeviceManager.getDeviceConfig = jest
          .fn<DeviceManager['getDeviceConfig']>()
          .mockReturnValue(deviceConfig)
        MockedDeviceManager.mockReturnValue(mockDeviceManager as any)

        const bridge2 = createBridge({
          mqtt: {
            url: 'mqtt://localhost:1883',
          },
        })

        const config = bridge2.getDeviceConfig('device1')
        expect(config).toEqual(deviceConfig)
        expect(mockDeviceManager.getDeviceConfig).toHaveBeenCalledWith('device1')
      })
    })
  })

  describe('stop before start', () => {
    it('should handle stop when never started', async () => {
      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      // Stop without starting - client will be null
      await expect(bridge.stop()).resolves.not.toThrow()

      const status = bridge.getStatus()
      expect(status.state).toBe('stopped')
    })
  })

  describe('polling callbacks', () => {
    it('should call handlePollingData and publish data', async () => {
      let dataCallback:
        | ((deviceId: string, data: Record<string, unknown>, info: { readMs: number }) => void)
        | undefined

      const mockDeviceManager = new MockedDeviceManager(new MockedDriverLoader())
      MockedDeviceManager.mockReturnValue(mockDeviceManager as any)

      MockedPollingScheduler.mockImplementation((onData) => {
        dataCallback = onData
        return {
          scheduleDevice: jest.fn(),
          unscheduleDevice: jest.fn(),
          whenIdle: () => Promise.resolve(),
          start: jest.fn(),
          stop: jest.fn(),
          clear: jest.fn(),
          isScheduled: jest.fn(),
        } as any
      })

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      // Call the data callback
      expect(dataCallback).toBeDefined()
      const testData = { temperature: 25.5, humidity: 60 }
      dataCallback!('device1', testData, { readMs: 120 })

      // Verify publish was called
      await new Promise((resolve) => setTimeout(resolve, 10))
      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/device1/data',
        expect.stringContaining('"deviceId":"device1"'),
        expect.objectContaining({ qos: 0 }),
        expect.any(Function)
      )

      const publishCall = (mockClient.publish as jest.Mock).mock.calls.find(
        ([topic]) => topic === 'modbus/device1/data'
      )
      const payload = JSON.parse(publishCall?.[1] as string)
      expect(payload.deviceId).toBe('device1')
      expect(payload.data).toEqual(testData)
      expect(payload.readMs).toBe(120)
      expect(payload.timestamp).toBeGreaterThan(0)

      // Verify device state is updated with reset consecutiveFailures
      expect(mockDeviceManager.updateDeviceState).toHaveBeenCalledWith(
        'device1',
        expect.objectContaining({
          consecutiveFailures: 0,
          lastPoll: expect.any(Number),
          lastUpdate: expect.any(Number),
        })
      )
    })

    it('should call handlePollingError and update device state', async () => {
      let errorCallback:
        ((deviceId: string, error: Error, failureCount: number) => void) | undefined

      const mockDeviceManager = new MockedDeviceManager(new MockedDriverLoader())
      MockedDeviceManager.mockReturnValue(mockDeviceManager as any)

      MockedPollingScheduler.mockImplementation((_onData, onError) => {
        errorCallback = onError
        return {
          scheduleDevice: jest.fn(),
          unscheduleDevice: jest.fn(),
          whenIdle: () => Promise.resolve(),
          start: jest.fn(),
          stop: jest.fn(),
          clear: jest.fn(),
          isScheduled: jest.fn(),
        } as any
      })

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      // Call the error callback with failureCount = 1
      expect(errorCallback).toBeDefined()
      const testError = new Error('Device communication failed')
      errorCallback!('device1', testError, 1)

      // Verify updateDeviceState was called with the provided failure count
      expect(mockDeviceManager.updateDeviceState).toHaveBeenCalledWith(
        'device1',
        expect.objectContaining({
          consecutiveFailures: 1,
          errors: ['Device communication failed'],
        })
      )
    })

    describe('polling logs', () => {
      let errorCallback: (deviceId: string, error: Error, failureCount: number) => void
      let mockDeviceManager: any
      let errorSpy: jest.SpiedFunction<typeof console.error>
      const originalDebug = process.env['YA_MODBUS_DEBUG']

      beforeEach(async () => {
        delete process.env['YA_MODBUS_DEBUG']
        errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
        mockDeviceManager = new MockedDeviceManager(new MockedDriverLoader())
        MockedDeviceManager.mockReturnValue(mockDeviceManager)
        MockedPollingScheduler.mockImplementation((_onData, onError) => {
          errorCallback = onError
          return {
            scheduleDevice: jest.fn(),
            unscheduleDevice: jest.fn(),
            whenIdle: () => Promise.resolve(),
            start: jest.fn(),
            stop: jest.fn(),
            clear: jest.fn(),
            isScheduled: jest.fn(),
          } as any
        })
        const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
        const startPromise = bridge.start()
        emitEvent('connect')
        await startPromise
      })

      afterEach(() => {
        errorSpy.mockRestore()
        if (originalDebug === undefined) {
          delete process.env['YA_MODBUS_DEBUG']
        } else {
          process.env['YA_MODBUS_DEBUG'] = originalDebug
        }
      })

      it('should log one line with device, failure count and message, without the stack', () => {
        const error = new Error('Timed out', { cause: new Error('socket closed') })

        errorCallback('device1', error, 2)

        expect(errorSpy).toHaveBeenCalledTimes(1)
        expect(errorSpy).toHaveBeenCalledWith(
          'Polling error for device device1 (failure 2): Timed out'
        )
      })

      it('should not print the full error when YA_MODBUS_DEBUG is not 1', () => {
        process.env['YA_MODBUS_DEBUG'] = '0'

        errorCallback('device1', new Error('Timed out'), 1)

        expect(errorSpy).toHaveBeenCalledTimes(1)
      })

      it('should log the full error and its cause when YA_MODBUS_DEBUG is set', () => {
        process.env['YA_MODBUS_DEBUG'] = '1'
        const error = new Error('Timed out', { cause: new Error('socket closed') })

        errorCallback('device1', error, 2)

        expect(errorSpy).toHaveBeenCalledWith(
          'Polling error for device device1 (failure 2): Timed out'
        )
        expect(errorSpy).toHaveBeenCalledWith(error)
      })

      it('should put the same text in the status errors as in the log line', () => {
        errorCallback('device1', new Error('Timed out on /dev/ttyUSB0'), 1)

        expect(errorSpy.mock.calls[0]?.[0]).toContain('Timed out on /dev/ttyUSB0')
        expect(mockDeviceManager.updateDeviceState).toHaveBeenCalledWith(
          'device1',
          expect.objectContaining({ errors: ['Timed out on /dev/ttyUSB0'] })
        )
      })
    })

    it('should handle publish error in data callback', async () => {
      let dataCallback:
        | ((deviceId: string, data: Record<string, unknown>, info: { readMs: number }) => void)
        | undefined

      MockedPollingScheduler.mockImplementation((onData) => {
        dataCallback = onData
        return {
          scheduleDevice: jest.fn(),
          unscheduleDevice: jest.fn(),
          whenIdle: () => Promise.resolve(),
          start: jest.fn(),
          stop: jest.fn(),
          clear: jest.fn(),
          isScheduled: jest.fn(),
        } as any
      })

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      // Make publish fail
      mockClient.publish.mockImplementation((_topic, _payload, _opts, cb) => {
        if (cb) {
          cb(new Error('Publish failed'))
        }
      })

      // Call the data callback - should not throw
      expect(dataCallback).toBeDefined()
      expect(() => dataCallback!('device1', { test: 'data' }, { readMs: 0 })).not.toThrow()

      await new Promise((resolve) => setTimeout(resolve, 10))
    })
  })

  describe('device scheduling', () => {
    it('should schedule device when enabled is true', async () => {
      const mockDriver = {
        name: 'test-device',
        manufacturer: 'Test',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockDriverLoader = new MockedDriverLoader()
      mockDriverLoader.getDriver = jest.fn<DriverLoader['getDriver']>().mockReturnValue(mockDriver)
      MockedDriverLoader.mockReturnValue(mockDriverLoader as any)

      const mockPollingScheduler = new MockedPollingScheduler(jest.fn(), jest.fn())
      MockedPollingScheduler.mockReturnValue(mockPollingScheduler as any)

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const deviceConfig: DeviceConfig = {
        deviceId: 'device1',
        driver: 'ya-modbus-driver-test',
        connection: {
          type: 'rtu',
          port: '/dev/ttyUSB0',
          baudRate: 9600,
          slaveId: 1,
        },
        enabled: true,
      }

      await bridge.addDevice(deviceConfig)

      // Verify scheduleDevice was called
      expect(mockPollingScheduler.scheduleDevice).toHaveBeenCalledWith(
        'device1',
        deviceConfig,
        mockDriver,
        { connection: deviceConfig.connection }
      )
    })

    it('should not schedule device when enabled is false', async () => {
      const mockPollingScheduler = new MockedPollingScheduler(jest.fn(), jest.fn())
      MockedPollingScheduler.mockReturnValue(mockPollingScheduler as any)

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const deviceConfig: DeviceConfig = {
        deviceId: 'device1',
        driver: 'ya-modbus-driver-test',
        connection: {
          type: 'rtu',
          port: '/dev/ttyUSB0',
          baudRate: 9600,
          slaveId: 1,
        },
        enabled: false,
      }

      await bridge.addDevice(deviceConfig)

      // Verify scheduleDevice was NOT called
      expect(mockPollingScheduler.scheduleDevice).not.toHaveBeenCalled()
    })

    // For example a device whose connection.pollOrder differs from the other devices on its line
    it('should remove the device again when the scheduler refuses it', async () => {
      const bridge = createBridge({ mqtt: { url: 'mqtt://localhost:1883' } })
      const scheduler = MockedPollingScheduler.mock.results[0]?.value as PollingScheduler
      jest.mocked(scheduler.scheduleDevice).mockImplementation(() => {
        throw new Error('The devices on rtu:/dev/ttyUSB0 must have the same connection.pollOrder')
      })
      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise
      const deviceConfig: DeviceConfig = {
        deviceId: 'device1',
        driver: 'ya-modbus-driver-test',
        connection: { type: 'rtu', port: '/dev/ttyUSB0', slaveId: 1, pollOrder: 'fixed' },
      }

      await expect(bridge.addDevice(deviceConfig)).rejects.toThrow(
        'The devices on rtu:/dev/ttyUSB0 must have the same connection.pollOrder'
      )

      expect(bridge.getDevice('device1')).toBeUndefined()
      expect(mockClient.subscribe).not.toHaveBeenCalledWith(
        'modbus/device1/set',
        expect.anything(),
        expect.anything()
      )
    })
  })

  describe('race conditions', () => {
    beforeEach(() => {
      // Reset all mocks before each test to ensure clean state
      // This prevents mock pollution between tests
      jest.clearAllMocks()
    })

    it('should throw error if driver not found after loading', async () => {
      const mockDriverLoader = new MockedDriverLoader()
      // Simulate race condition: driver is unloaded between addDevice and getDriver
      mockDriverLoader.getDriver = jest.fn<DriverLoader['getDriver']>().mockReturnValue(undefined)
      MockedDriverLoader.mockReturnValue(mockDriverLoader as any)

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      const deviceConfig: DeviceConfig = {
        deviceId: 'device1',
        driver: 'ya-modbus-driver-test',
        connection: {
          type: 'rtu',
          port: '/dev/ttyUSB0',
          baudRate: 9600,
          slaveId: 1,
        },
        enabled: true,
      }

      // Should throw error instead of silently failing
      await expect(bridge.addDevice(deviceConfig)).rejects.toThrow(
        'Driver for device1 not found after loading. This may indicate the device was removed during initialization.'
      )
    })

    it('should handle polling data callback before bridge is fully initialized', async () => {
      let dataCallback:
        | ((deviceId: string, data: Record<string, unknown>, info: { readMs: number }) => void)
        | undefined

      // Capture the data callback when scheduler is created
      MockedPollingScheduler.mockImplementation((onData) => {
        dataCallback = onData
        return {
          scheduleDevice: jest.fn(),
          unscheduleDevice: jest.fn(),
          whenIdle: () => Promise.resolve(),
          start: jest.fn(),
          stop: jest.fn(),
          clear: jest.fn(),
          isScheduled: jest.fn(),
        } as any
      })

      const bridge = createBridge({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })

      // Call the data callback BEFORE bridge.start() is called
      // This simulates polling starting before bridge is fully initialized
      // The publishData function should safely return early when bridgeRef is null
      expect(dataCallback).toBeDefined()
      const testData = { temperature: 25.5 }

      // Should not throw error even if called before bridge is initialized
      expect(() => dataCallback!('device1', testData, { readMs: 0 })).not.toThrow()

      // Verify publish was NOT called (bridge not initialized)
      expect(mockClient.publish).not.toHaveBeenCalled()

      // Now start the bridge
      const startPromise = bridge.start()
      emitEvent('connect')
      await startPromise

      // Call callback again after bridge is initialized
      dataCallback!('device1', testData, { readMs: 0 })

      // Wait for async publish to be called (more deterministic than setTimeout)
      await waitForMockCall(mockClient.publish as jest.Mock)

      // Verify publish WAS called this time (bridge initialized)
      expect(mockClient.publish).toHaveBeenCalledWith(
        'modbus/device1/data',
        expect.stringContaining('"temperature":25.5'),
        expect.objectContaining({ qos: 0 }),
        expect.any(Function)
      )
    })
  })
})
