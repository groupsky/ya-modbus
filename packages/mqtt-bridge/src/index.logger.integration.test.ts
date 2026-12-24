import { createServer, type AddressInfo } from 'node:net'

import { jest } from '@jest/globals'
import { loadDriver } from '@ya-modbus/driver-loader'
import type * as DriverLoaderModule from '@ya-modbus/driver-loader'

import {
  createMockDriver,
  createTestBridgeConfig,
  startTestBroker,
  waitForPublish,
  withTimeout,
  type TestBroker,
} from './utils/test-utils.js'

import { createBridge, type Logger } from './index.js'

jest.mock('@ya-modbus/driver-loader', () => ({
  ...jest.requireActual<typeof DriverLoaderModule>('@ya-modbus/driver-loader'),
  loadDriver: jest.fn(),
}))

/** Keeps the messages. The methods use `this`, as those of pino and winston do. */
class MemoryLogger implements Logger {
  readonly lines: string[] = []
  debug(message: string): void {
    this.lines.push(`debug ${message}`)
  }
  info(message: string): void {
    this.lines.push(`info ${message}`)
  }
  warn(message: string): void {
    this.lines.push(`warn ${message}`)
  }
  error(message: string): void {
    this.lines.push(`error ${message}`)
  }
}

/** A port that nothing listens on: the server that had it is closed */
async function closedPort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  await new Promise((resolve) => server.close(resolve))
  return port
}

describe('Bridge logger', () => {
  let broker: TestBroker
  let port: number

  beforeEach(async () => {
    broker = await startTestBroker()
    port = await closedPort()
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    await broker.close()
  })

  test('every part of the bridge logs to the logger of the config, and not to the console', async () => {
    const consoleSpies = (['debug', 'log', 'info', 'warn', 'error'] as const).map((method) =>
      jest.spyOn(console, method).mockImplementation(() => undefined)
    )
    // Dynamic points work. The static point fails, which the polling scheduler logs.
    const driver = createMockDriver()
    Object.assign(driver.dataPoints, [
      { id: 'power', name: 'Power', type: 'number' },
      { id: 'serial', name: 'Serial', type: 'string', pollType: 'static' },
    ])
    driver.readDataPoints.mockImplementation((ids) =>
      ids.includes('serial')
        ? Promise.reject(new Error('Timed out'))
        : Promise.resolve({ power: 5 })
    )
    jest.mocked(loadDriver).mockResolvedValue({ createDriver: () => Promise.resolve(driver) })
    const logger = new MemoryLogger()
    const bridge = createBridge(
      createTestBridgeConfig(broker, { logger, statsInterval: 1, statsLog: true })
    )

    await bridge.start()
    try {
      const stats = waitForPublish(broker, 'modbus/meter1/stats', 3000)
      await bridge.addDevice({
        deviceId: 'meter1',
        driver: 'test',
        // The bridge warns that the device is not connected
        connection: { type: 'tcp', host: '127.0.0.1', port, slaveId: 1 },
        polling: { interval: 100 },
      })
      await stats
    } finally {
      await bridge.stop()
    }

    expect(logger.lines).toEqual(
      expect.arrayContaining([
        // driver-loader.ts, index.ts, polling-scheduler.ts and device-stats.ts
        'info Device meter1 uses driver @ya-modbus/driver-test',
        expect.stringMatching(/^warn Device meter1 is not connected/),
        expect.stringMatching(/^warn Failed to read static data points of device meter1/),
        expect.stringMatching(/^info Stats of device meter1: /),
      ])
    )
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled()
  })

  test('YA_MODBUS_DEBUG=1 gives the logger the full error of a failed poll as text', async () => {
    const debug = process.env['YA_MODBUS_DEBUG']
    process.env['YA_MODBUS_DEBUG'] = '1'
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const driver = createMockDriver()
    driver.readDataPoints.mockRejectedValue(
      new Error('Timed out', { cause: new Error('socket closed') })
    )
    jest.mocked(loadDriver).mockResolvedValue({ createDriver: () => Promise.resolve(driver) })
    const logger = new MemoryLogger()
    const bridge = createBridge(createTestBridgeConfig(broker, { logger }))

    try {
      await bridge.start()
      const failed = new Promise<void>((resolve) => {
        jest.spyOn(logger, 'error').mockImplementation((message) => {
          logger.lines.push(message)
          if (message.includes('[cause]')) resolve()
        })
      })
      await bridge.addDevice({
        deviceId: 'meter1',
        driver: 'test',
        connection: { type: 'tcp', host: '127.0.0.1', port, slaveId: 1 },
        polling: { interval: 100 },
      })
      await withTimeout(failed, 2000, () => logger.lines.join('\n'))
    } finally {
      await bridge.stop()
      if (debug === undefined) delete process.env['YA_MODBUS_DEBUG']
      else process.env['YA_MODBUS_DEBUG'] = debug
    }

    expect(logger.lines.join('\n')).toContain('[cause]: Error: socket closed')
    expect(consoleError).not.toHaveBeenCalled()
  })

  test('without a logger the bridge logs to the console', async () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined)
    jest
      .mocked(loadDriver)
      .mockResolvedValue({ createDriver: () => Promise.resolve(createMockDriver()) })
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const bridge = createBridge(createTestBridgeConfig(broker))

    await bridge.start()
    await bridge.addDevice({
      deviceId: 'meter1',
      driver: 'test',
      connection: { type: 'tcp', host: '127.0.0.1', port, slaveId: 1 },
    })
    await bridge.stop()

    expect(info).toHaveBeenCalledWith('Device meter1 uses driver @ya-modbus/driver-test')
  })
})
