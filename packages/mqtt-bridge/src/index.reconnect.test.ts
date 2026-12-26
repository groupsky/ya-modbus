import { EventEmitter } from 'events'

import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals'
import type { DeviceDriver } from '@ya-modbus/driver-types'
import mqtt from 'mqtt'

import type { DeviceManager } from './device-manager.js'
import type { DriverLoader } from './driver-loader.js'
import type { DeviceConfig } from './types.js'

import { createBridge } from './index.js'

jest.mock('mqtt')

const mockedMqtt = mqtt as jest.Mocked<typeof mqtt>

/**
 * The bridge starts its polling scheduler on every MQTT connect event, which includes every
 * reconnect. The real scheduler is used here because a reconnect must not add poll chains.
 */
describe('createBridge MQTT reconnect', () => {
  const INTERVAL = 1000

  const deviceConfig: DeviceConfig = {
    deviceId: 'device1',
    driver: 'ya-modbus-driver-test',
    connection: { type: 'rtu', port: '/dev/ttyUSB0', baudRate: 9600, slaveId: 1 },
    polling: { interval: INTERVAL },
  }

  let client: EventEmitter & {
    connected: boolean
    publish: jest.Mock<(topic: string, payload: unknown, opts: object, cb?: () => void) => void>
  }
  let readDataPoints: jest.Mock<DeviceDriver['readDataPoints']>

  beforeEach(() => {
    jest.useFakeTimers()

    client = Object.assign(new EventEmitter(), {
      connected: false,
      end: jest.fn((_force: boolean, _opts: object, cb?: () => void) => cb?.()),
      publish: jest.fn((_topic: string, _payload: unknown, _opts: object, cb?: () => void) =>
        cb?.()
      ),
      subscribe: jest.fn(),
      unsubscribe: jest.fn(),
    })
    mockedMqtt.connect.mockReturnValue(client as unknown as mqtt.MqttClient)

    readDataPoints = jest.fn<DeviceDriver['readDataPoints']>().mockResolvedValue({ temp: 25.5 })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  const connect = (): void => {
    client.connected = true
    client.emit('connect')
  }

  // The state the device manager returns: errors of an error state go with the status
  const errorDevice = {
    deviceId: 'device1',
    state: 'error',
    errors: ['Timeout'],
    enabled: true,
    connected: false,
  }

  const startBridgeWithDevice = async (): Promise<ReturnType<typeof createBridge>> => {
    const driver: DeviceDriver = {
      name: 'test',
      manufacturer: 'Test',
      model: 'TEST-001',
      dataPoints: [{ id: 'temp', name: 'Temperature', type: 'float', unit: '°C' }],
      readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
      writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
      readDataPoints,
    }

    const bridge = createBridge(
      { mqtt: { url: 'mqtt://localhost:1883' } },
      {
        driverLoader: {
          getDriver: jest.fn().mockReturnValue(driver),
          getConnectionError: jest.fn(),
          closeAllTransports: jest.fn(),
        } as unknown as DriverLoader,
        deviceManager: {
          addDevice: jest.fn(),
          removeDevice: jest.fn(),
          listDevices: jest.fn(() => [errorDevice]),
          getDevice: jest.fn(() => errorDevice),
          getDeviceConfig: jest.fn(() => deviceConfig),
          updateDeviceState: jest.fn(),
          clear: jest.fn(),
        } as unknown as DeviceManager,
      }
    )

    const startPromise = bridge.start()
    connect()
    await startPromise
    await bridge.addDevice(deviceConfig)

    return bridge
  }

  it('should poll a device once per interval after MQTT reconnects', async () => {
    const bridge = await startBridgeWithDevice()

    client.emit('offline')
    client.emit('reconnect')
    connect()
    client.emit('offline')
    client.emit('reconnect')
    connect()

    await jest.advanceTimersByTimeAsync(INTERVAL)
    expect(readDataPoints).toHaveBeenCalledTimes(1)

    await jest.advanceTimersByTimeAsync(INTERVAL)
    expect(readDataPoints).toHaveBeenCalledTimes(2)

    await bridge.stop()
  })

  it('should keep polling a device once per interval when MQTT reconnects between polls', async () => {
    const bridge = await startBridgeWithDevice()

    await jest.advanceTimersByTimeAsync(INTERVAL)
    expect(readDataPoints).toHaveBeenCalledTimes(1)

    connect()

    await jest.advanceTimersByTimeAsync(INTERVAL)
    expect(readDataPoints).toHaveBeenCalledTimes(2)

    await bridge.stop()
  })

  it('should publish the retained status of every device again after MQTT reconnects', async () => {
    const bridge = await startBridgeWithDevice()
    const statusMessages = (): unknown[] =>
      client.publish.mock.calls
        .filter(([topic]) => topic === 'modbus/device1/status')
        .map(([, payload, options]) => ({ payload: JSON.parse(payload as string), options }))

    client.publish.mockClear()
    connect()

    expect(statusMessages()).toEqual([
      {
        payload: {
          deviceId: 'device1',
          timestamp: expect.any(Number),
          state: 'error',
          errors: ['Timeout'],
        },
        options: { qos: 0, retain: true },
      },
    ])

    await bridge.stop()
  })

  it('should delete the retained status of a device removed while MQTT is offline', async () => {
    const bridge = await startBridgeWithDevice()
    client.connected = false
    client.emit('offline')

    await bridge.removeDevice('device1')

    // mqtt.js keeps a QoS 0 message while offline and sends it at the connect
    expect(client.publish).toHaveBeenCalledWith(
      'modbus/device1/status',
      '',
      { qos: 0, retain: true },
      expect.any(Function)
    )

    await bridge.stop()
  })
})
