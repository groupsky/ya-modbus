import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals'

import packageJson from '../package.json'

import { main, program } from './cli.js'
import type { MqttBridge, MqttBridgeConfig } from './types.js'
import * as configModule from './utils/config.js'
import { processUtils } from './utils/process.js'

import * as indexModule from './index.js'

jest.mock('./utils/config.js')
jest.mock('./utils/process.js')

const { signalHandlers } =
  jest.requireMock<typeof import('./utils/__mocks__/process.js')>('./utils/process.js')
jest.mock('./index.js')

/**
 * CLI integration tests for ya-modbus-bridge
 *
 * Testing Strategy:
 * - Uses program.parseAsync() to simulate command-line usage
 * - Mocks only external boundaries (config loading, bridge creation, process utils)
 * - Uses real config validation to test behavior
 * - Tests error handling and signal handler registration
 */

describe('CLI - ya-modbus-bridge', () => {
  let consoleLogSpy: jest.SpiedFunction<typeof console.log>
  let consoleErrorSpy: jest.SpiedFunction<typeof console.error>
  let mockBridge: any

  beforeEach(() => {
    jest.clearAllMocks()
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined)
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    // Mock bridge instance
    mockBridge = {
      start: jest.fn<MqttBridge['start']>().mockResolvedValue(undefined),
      stop: jest.fn<MqttBridge['stop']>().mockResolvedValue(undefined),
    }

    jest.mocked(indexModule.createBridge).mockReturnValue(mockBridge)
  })

  afterEach(() => {
    consoleLogSpy.mockRestore()
    consoleErrorSpy.mockRestore()
  })

  describe('Help Output', () => {
    let stdoutWriteSpy: jest.SpiedFunction<typeof process.stdout.write>

    beforeEach(() => {
      stdoutWriteSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true)
    })

    afterEach(() => {
      stdoutWriteSpy.mockRestore()
    })

    it('should display root help', async () => {
      await expect(program.parseAsync(['node', 'ya-modbus-bridge', '--help'])).rejects.toThrow(
        Error
      )

      const output = stdoutWriteSpy.mock.calls.map((call) => call[0]).join('')
      expect(output).toMatchInlineSnapshot(`
        "Usage: ya-modbus-bridge [options] [command]

        MQTT bridge for ya-modbus - orchestrates device management, polling, and MQTT
        publishing

        Options:
          -V, --version    output the version number
          -h, --help       display help for command

        Commands:
          run [options]    Run the MQTT bridge
          check [options]  Check a config file and the driver of each device
          help [command]   display help for command
        "
      `)
    })

    it('should display run command help', async () => {
      await expect(
        program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--help'])
      ).rejects.toThrow(Error)

      const output = stdoutWriteSpy.mock.calls.map((call) => call[0]).join('')
      expect(output).toMatchInlineSnapshot(`
        "Usage: ya-modbus-bridge run [options]

        Run the MQTT bridge

        Options:
          -c, --config <path>           Path to configuration file
          --mqtt-url <url>              MQTT broker URL (mqtt://, mqtts://, ws://,
                                        wss://)
          --mqtt-client-id <id>         MQTT client identifier
          --mqtt-username <username>    MQTT authentication username
          --mqtt-password <password>    MQTT authentication password
          --mqtt-reconnect-period <ms>  Reconnection interval in milliseconds
          --topic-prefix <prefix>       Topic prefix for all MQTT topics (default:
                                        modbus)
          --state-dir <path>            Not used yet: the bridge keeps no state on disk
          --stats-interval <seconds>    Publish device stats on
                                        {prefix}/{deviceId}/stats every N seconds
                                        (default: off)
          --stats-log                   Also log one line per device at every stats
                                        interval
          -h, --help                    display help for command

        Set YA_MODBUS_DEBUG=1 to log the full error (stack and cause) of failed polls and each request that is sent again.
        "
      `)
    })
  })

  describe('main (bin entry point)', () => {
    let stdoutWriteSpy: jest.SpiedFunction<typeof process.stdout.write>
    let stderrWriteSpy: jest.SpiedFunction<typeof process.stderr.write>

    beforeEach(() => {
      stdoutWriteSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true)
      stderrWriteSpy = jest.spyOn(process.stderr, 'write').mockImplementation(() => true)
    })

    afterEach(() => {
      stdoutWriteSpy.mockRestore()
      stderrWriteSpy.mockRestore()
    })

    // exitOverride() makes commander throw on --help/--version; the bin used to
    // crash with an uncaught CommanderError and exit code 1 instead of exiting 0
    it.each([
      [['--help'], 0],
      [['--version'], 0],
      [['run', '--help'], 0],
      [['--unknown-option'], 1],
    ])('%j exits with code %i', async (args, exitCode) => {
      await main(['node', 'ya-modbus-bridge', ...args])

      expect(processUtils.exit).toHaveBeenCalledTimes(1)
      expect(processUtils.exit).toHaveBeenCalledWith(exitCode)
    })

    it('rethrows errors that do not come from commander', async () => {
      const parseSpy = jest.spyOn(program, 'parseAsync').mockRejectedValueOnce(new Error('boom'))

      await expect(main(['node', 'ya-modbus-bridge'])).rejects.toThrow('boom')
      expect(processUtils.exit).not.toHaveBeenCalled()

      parseSpy.mockRestore()
    })
  })

  describe('Program Configuration', () => {
    it('should have correct name', () => {
      expect(program.name()).toBe('ya-modbus-bridge')
    })

    it('should have correct description', () => {
      expect(program.description()).toBe(
        'MQTT bridge for ya-modbus - orchestrates device management, polling, and MQTT publishing'
      )
    })

    it('should have the version from package.json', () => {
      expect(program.version()).toBe(packageJson.version)
    })
  })

  describe('Run Command - Config File', () => {
    it('should load config from file and start bridge', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
          clientId: 'test-bridge',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(configModule.loadConfig).toHaveBeenCalledWith('config.json')
      expect(indexModule.createBridge).toHaveBeenCalledWith(mockConfig)
      expect(mockBridge.start).toHaveBeenCalled()
    })

    it('should override config with CLI options', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync([
        'node',
        'ya-modbus-bridge',
        'run',
        '--config',
        'config.json',
        '--mqtt-url',
        'mqtt://broker.example.com:1883',
        '--mqtt-client-id',
        'override-client',
        '--topic-prefix',
        'test',
      ])

      expect(indexModule.createBridge).toHaveBeenCalledWith(
        expect.objectContaining({
          mqtt: expect.objectContaining({
            url: 'mqtt://broker.example.com:1883',
            clientId: 'override-client',
          }),
          topicPrefix: 'test',
        })
      )
      expect(mockBridge.start).toHaveBeenCalled()
    })

    it('should override config with authentication and state options', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync([
        'node',
        'ya-modbus-bridge',
        'run',
        '--config',
        'config.json',
        '--mqtt-username',
        'testuser',
        '--mqtt-password',
        'testpass',
        '--mqtt-reconnect-period',
        '5000',
        '--state-dir',
        '/tmp/test-state',
      ])

      expect(indexModule.createBridge).toHaveBeenCalledWith(
        expect.objectContaining({
          mqtt: expect.objectContaining({
            url: 'mqtt://localhost:1883',
            username: 'testuser',
            password: 'testpass',
            reconnectPeriod: 5000,
          }),
          stateDir: '/tmp/test-state',
        })
      )
      expect(mockBridge.start).toHaveBeenCalled()
    })
  })

  describe('Run Command - stats interval', () => {
    it('should set statsLog from --stats-log', async () => {
      await program.parseAsync([
        'node',
        'bridge',
        'run',
        '--mqtt-url',
        'mqtt://b:1883',
        '--stats-interval',
        '15',
        '--stats-log',
      ])
      expect(indexModule.createBridge).toHaveBeenLastCalledWith({
        mqtt: { url: 'mqtt://b:1883' },
        statsInterval: 15,
        statsLog: true,
      })
    })

    it('should set statsInterval from --stats-interval, with and without a config file', async () => {
      jest
        .mocked(configModule.loadConfig)
        .mockResolvedValue({ mqtt: { url: 'mqtt://localhost:1883' }, statsInterval: 30 })
      await program.parseAsync([
        'node',
        'bridge',
        'run',
        '--config',
        'c.json',
        '--stats-interval',
        '60',
      ])
      expect(indexModule.createBridge).toHaveBeenLastCalledWith(
        expect.objectContaining({ statsInterval: 60 })
      )

      await program.parseAsync([
        'node',
        'bridge',
        'run',
        '--mqtt-url',
        'mqtt://b:1883',
        '--stats-interval',
        '15',
      ])
      expect(indexModule.createBridge).toHaveBeenLastCalledWith({
        mqtt: { url: 'mqtt://b:1883' },
        statsInterval: 15,
      })
    })
  })

  describe('Run Command - number flags', () => {
    // Explicit zero disables reconnects or stats, even when the file enables them.
    it.each<[string, MqttBridgeConfig]>([
      ['--mqtt-reconnect-period', { mqtt: { url: 'mqtt://b:1883', reconnectPeriod: 0 } }],
      ['--stats-interval', { mqtt: { url: 'mqtt://b:1883' }, statsInterval: 0 }],
    ])('should keep %s set to zero with and without a config file', async (flag, expected) => {
      await program.parseAsync(['node', 'bridge', 'run', '--mqtt-url', 'mqtt://b:1883', flag, '0'])
      expect(indexModule.createBridge).toHaveBeenLastCalledWith(expected)

      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://b:1883', reconnectPeriod: 5000 },
        statsInterval: 30,
      })
      await program.parseAsync(['node', 'bridge', 'run', '--config', 'config.json', flag, '0'])

      expect(indexModule.createBridge).toHaveBeenLastCalledWith({
        mqtt: { reconnectPeriod: 5000, ...expected.mqtt },
        statsInterval: expected.statsInterval ?? 30,
      })
    })

    it.each([
      ['--mqtt-reconnect-period', '<ms>'],
      ['--stats-interval', '<seconds>'],
    ])('should stop with a clear message when %s is not a whole number', async (flag, arg) => {
      const stderr = jest.spyOn(process.stderr, 'write').mockReturnValue(true)
      try {
        for (const bad of ['abc', '1.5', '100ms']) {
          await expect(
            program.parseAsync(['node', 'bridge', 'run', '--mqtt-url', 'mqtt://b:1883', flag, bad])
          ).rejects.toThrow(
            `option '${flag} ${arg}' argument '${bad}' is invalid. Expected a whole number (0, 1, 2, ...).`
          )
        }
      } finally {
        stderr.mockRestore()
      }
      expect(indexModule.createBridge).not.toHaveBeenCalled()
    })
  })

  describe('Run Command - CLI Options Only', () => {
    it('should build config from CLI options when no config file', async () => {
      await program.parseAsync([
        'node',
        'ya-modbus-bridge',
        'run',
        '--mqtt-url',
        'mqtt://localhost:1883',
      ])

      expect(configModule.loadConfig).not.toHaveBeenCalled()
      expect(indexModule.createBridge).toHaveBeenCalledWith({
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      })
      expect(mockBridge.start).toHaveBeenCalled()
    })

    it('should build config with all CLI options', async () => {
      await program.parseAsync([
        'node',
        'ya-modbus-bridge',
        'run',
        '--mqtt-url',
        'mqtt://broker:1883',
        '--mqtt-client-id',
        'cli-client',
        '--mqtt-username',
        'user',
        '--mqtt-password',
        'pass',
        '--mqtt-reconnect-period',
        '10000',
        '--topic-prefix',
        'test',
        '--state-dir',
        '/tmp/state',
      ])

      expect(indexModule.createBridge).toHaveBeenCalledWith({
        mqtt: {
          url: 'mqtt://broker:1883',
          clientId: 'cli-client',
          username: 'user',
          password: 'pass',
          reconnectPeriod: 10000,
        },
        topicPrefix: 'test',
        stateDir: '/tmp/state',
      })
      expect(mockBridge.start).toHaveBeenCalled()
    })

    it('should fail when neither config nor mqtt-url provided', async () => {
      await program.parseAsync(['node', 'ya-modbus-bridge', 'run'])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'Either --config or --mqtt-url must be provided'
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })
  })

  describe('Error Handling', () => {
    it('should handle config loading errors', async () => {
      jest.mocked(configModule.loadConfig).mockRejectedValue(new Error('File not found'))

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'missing.json'])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'File not found'
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    it('should reject invalid MQTT URL protocol', async () => {
      await program.parseAsync([
        'node',
        'ya-modbus-bridge',
        'run',
        '--mqtt-url',
        'http://localhost:1883',
      ])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        expect.stringContaining('URL must start with mqtt://')
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    it('should reject invalid URL format', async () => {
      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--mqtt-url', 'not-a-url'])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        expect.stringContaining('Invalid configuration')
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    it('should handle bridge start errors', async () => {
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
      })
      mockBridge.start.mockRejectedValue(new Error('Connection refused'))

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'Connection refused'
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })
  })

  describe('URL Sanitization', () => {
    it('should sanitize URL with credentials', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://user:password@broker.example.com:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('mqtt://user:****@broker.example.com:1883')
      )
    })

    it('should not modify URL without credentials', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('mqtt://localhost:1883'))
    })
  })

  describe('Device Loading from Config', () => {
    it('should load devices from config after bridge starts', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
        devices: [
          {
            deviceId: 'device1',
            driver: '@ya-modbus/driver-ex9em',
            connection: {
              type: 'rtu' as const,
              port: '/dev/ttyUSB0',
              baudRate: 9600,
              slaveId: 1,
            },
            polling: {
              interval: 2000,
            },
          },
        ],
      }

      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.start).toHaveBeenCalled()
      expect(mockBridge.addDevice).toHaveBeenCalledWith(mockConfig.devices[0])
    })

    it('should load multiple devices from config', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
        devices: [
          {
            deviceId: 'rtu-device',
            driver: '@ya-modbus/driver-ex9em',
            connection: {
              type: 'rtu' as const,
              port: '/dev/ttyUSB0',
              baudRate: 9600,
              slaveId: 1,
            },
          },
          {
            deviceId: 'tcp-device',
            driver: '@ya-modbus/driver-xymd1',
            connection: {
              type: 'tcp' as const,
              host: 'localhost',
              port: 502,
              slaveId: 2,
            },
          },
        ],
      }

      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.start).toHaveBeenCalled()
      expect(mockBridge.addDevice).toHaveBeenCalledTimes(2)
      expect(mockBridge.addDevice).toHaveBeenCalledWith(mockConfig.devices[0])
      expect(mockBridge.addDevice).toHaveBeenCalledWith(mockConfig.devices[1])
    })

    it('should not call addDevice when config has no devices array', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.start).toHaveBeenCalled()
      expect(mockBridge.addDevice).not.toHaveBeenCalled()
    })

    it('should not call addDevice when devices array is empty', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
        devices: [],
      }

      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.start).toHaveBeenCalled()
      expect(mockBridge.addDevice).not.toHaveBeenCalled()
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('device(s)'))
    })

    it('should handle device loading errors gracefully', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
        devices: [
          {
            deviceId: 'device1',
            driver: '@ya-modbus/driver-ex9em',
            connection: {
              type: 'rtu' as const,
              port: '/dev/ttyUSB0',
              baudRate: 9600,
              slaveId: 1,
            },
          },
        ],
      }

      mockBridge.addDevice = jest
        .fn<MqttBridge['addDevice']>()
        .mockRejectedValue(new Error('Failed to load driver'))

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.start).toHaveBeenCalled()
      expect(mockBridge.addDevice).toHaveBeenCalled()
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'devices[0] (device1): Failed to load driver'
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    const rtuDevice = (
      deviceId: string,
      slaveId = 1
    ): { deviceId: string; driver: string; connection: object } => ({
      deviceId,
      driver: '@ya-modbus/driver-ex9em',
      connection: { type: 'rtu' as const, port: '/dev/ttyUSB0', baudRate: 9600, slaveId },
    })

    const loadingMessages = (): string[] =>
      consoleLogSpy.mock.calls
        .map((call) => String(call[0]))
        .filter((message) => /device/.test(message))

    // The first device of a serial port opens the transport that the next ones share, so the
    // devices have to load one after another in the order of the config
    it.each([3, 12])('should load %p devices one after another in config order', async (count) => {
      const devices = Array.from({ length: count }, (_, i) => rtuDevice(`device${i + 1}`, i + 1))
      const events: string[] = []
      mockBridge.addDevice = jest.fn(async (device: { deviceId: string }) => {
        events.push(`start ${device.deviceId}`)
        // Gives a parallel load the chance to start before this one is done
        await new Promise((resolve) => setImmediate(resolve))
        events.push(`end ${device.deviceId}`)
      })
      jest
        .mocked(configModule.loadConfig)
        .mockResolvedValue({ mqtt: { url: 'mqtt://localhost:1883' }, devices } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(events).toEqual(
        devices.flatMap((device) => [`start ${device.deviceId}`, `end ${device.deviceId}`])
      )
      expect(processUtils.exit).not.toHaveBeenCalled()
    })

    it('should report the number of devices and each loaded device', async () => {
      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1'), rtuDevice('device2', 2)],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(loadingMessages()).toEqual([
        expect.stringContaining('Loading 2 device(s) from configuration...'),
        expect.stringContaining('✓ Loaded device: device1'),
        expect.stringContaining('✓ Loaded device: device2'),
      ])
      expect(mockBridge.stop).not.toHaveBeenCalled()
    })

    it('should print the success message after all devices are loaded', async () => {
      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1'), rtuDevice('device2', 2)],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleLogSpy.mock.calls.map((call) => String(call[0]))).toEqual([
        expect.stringContaining('Loading configuration...'),
        expect.stringContaining('Starting MQTT bridge'),
        expect.stringContaining('Loading 2 device(s) from configuration...'),
        expect.stringContaining('✓ Loaded device: device1'),
        expect.stringContaining('✓ Loaded device: device2'),
        expect.stringContaining('Bridge started successfully'),
      ])
    })

    // The order in which the devices take turns on a line with connection.pollOrder 'fixed'
    it('should list the polled devices of each line with a fixed poll order', async () => {
      const fixed = (deviceId: string, slaveId: number, enabled = true): object => {
        const device = rtuDevice(deviceId, slaveId)
        return {
          ...device,
          connection: { ...device.connection, pollOrder: 'fixed' },
          ...(!enabled && { enabled }),
        }
      }
      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [
          fixed('meter3', 3),
          {
            ...rtuDevice('other'),
            connection: { type: 'tcp' as const, host: 'meter', slaveId: 1 },
          },
          fixed('meter1', 1),
          fixed('off', 4, false),
          fixed('meter2', 2),
        ],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleLogSpy.mock.calls.map((call) => String(call[0])).slice(-2)).toEqual([
        expect.stringContaining(
          'The devices on rtu:/dev/ttyUSB0 take turns in a fixed order: meter3, meter1, meter2'
        ),
        expect.stringContaining('Bridge started successfully'),
      ])
    })

    it('should not print the success message when a device fails to load', async () => {
      mockBridge.addDevice = jest
        .fn<MqttBridge['addDevice']>()
        .mockRejectedValue(new Error('Failed to load driver'))
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1')],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleLogSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Bridge started successfully')
      )
    })

    // Bug: the error did not say which device was wrong, so with many devices the operator had
    // to guess. A startup error now names the position in `devices` and the deviceId.
    it.each([
      [
        'an unsupported serial setting',
        2,
        'xymd1',
        "Invalid parity 'odd'. This driver supports: even, none (default: none)",
      ],
      ['a driver that cannot be loaded', 0, 'meter7', "Cannot find package '@ya-modbus/driver-x'"],
    ])('should name the device and its index for %s', async (_name, index, deviceId, message) => {
      const devices = Array.from({ length: index }, (_, i) => rtuDevice(`device${i}`, i + 1))
      devices.push(rtuDevice(deviceId, index + 1))
      mockBridge.addDevice = jest.fn((device: { deviceId: string }) =>
        device.deviceId === deviceId ? Promise.reject(new Error(message)) : Promise.resolve()
      )
      jest
        .mocked(configModule.loadConfig)
        .mockResolvedValue({ mqtt: { url: 'mqtt://localhost:1883' }, devices } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        `devices[${index}] (${deviceId}): ${message}`
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    it('should stop loading at the first device that fails and exit with 1', async () => {
      mockBridge.addDevice = jest
        .fn<MqttBridge['addDevice']>()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('Failed to load driver'))
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1'), rtuDevice('device2', 2), rtuDevice('device3', 3)],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.addDevice).toHaveBeenCalledTimes(2)
      expect(mockBridge.addDevice).toHaveBeenNthCalledWith(2, rtuDevice('device2', 2))
      expect(loadingMessages()).toEqual([
        expect.stringContaining('Loading 3 device(s) from configuration...'),
        expect.stringContaining('✓ Loaded device: device1'),
      ])
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'devices[1] (device2): Failed to load driver'
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    // The devices that loaded keep their serial ports and the MQTT connection open until the
    // bridge stops, so the bridge has to stop before the process exits
    it('should stop the bridge before exiting when a device fails to load', async () => {
      const events: string[] = []
      mockBridge.addDevice = jest
        .fn<MqttBridge['addDevice']>()
        .mockRejectedValue(new Error('Failed to load driver'))
      mockBridge.stop.mockImplementation(async () => {
        await new Promise((resolve) => setImmediate(resolve))
        events.push('stopped')
      })
      jest.mocked(processUtils.exit).mockImplementationOnce((code) => {
        events.push(`exit ${code}`)
      })
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1')],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(events).toEqual(['stopped', 'exit 1'])
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'devices[0] (device1): Failed to load driver'
      )
    })

    it('should report the device error and exit with 1 when stopping the bridge fails too', async () => {
      mockBridge.addDevice = jest
        .fn<MqttBridge['addDevice']>()
        .mockRejectedValue(new Error('Failed to load driver'))
      mockBridge.stop.mockRejectedValue(new Error('Failed to close port'))
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1')],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Shutdown error:'),
        expect.objectContaining({ message: 'Failed to close port' })
      )
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'devices[0] (device1): Failed to load driver'
      )
      expect(processUtils.exit).toHaveBeenCalledTimes(1)
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    it('should not load devices when the bridge fails to start', async () => {
      mockBridge.start.mockRejectedValue(new Error('Connection refused'))
      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1'), rtuDevice('device2', 2)],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(mockBridge.addDevice).not.toHaveBeenCalled()
      expect(loadingMessages()).toEqual([])
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        'Connection refused'
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    // The config is validated before the bridge connects, so no device loads when one of them
    // is invalid. The error names the position of the invalid device.
    it('should reject an invalid device before the bridge starts', async () => {
      mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
        devices: [rtuDevice('device1'), rtuDevice(''), rtuDevice('device3', 3)],
      } as any)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(indexModule.createBridge).not.toHaveBeenCalled()
      expect(mockBridge.start).not.toHaveBeenCalled()
      expect(mockBridge.addDevice).not.toHaveBeenCalled()
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Error:'),
        expect.stringContaining('devices.1.deviceId: Device ID must not be empty')
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    // stateDir is accepted but nothing uses it yet (#88), so an operator who sets it must
    // not think that the bridge keeps state (#621)
    it.each([
      { from: 'the config file', config: { stateDir: '/tmp/state' }, args: [] },
      {
        from: '--state-dir with --config',
        config: {},
        args: ['--state-dir', '/tmp/state'],
      },
      {
        from: '--state-dir without --config',
        config: undefined,
        args: ['--mqtt-url', 'mqtt://localhost:1883', '--state-dir', '/tmp/state'],
      },
    ])(
      'should warn at startup that stateDir is not used, set from $from',
      async ({ config, args }) => {
        jest.mocked(configModule.loadConfig).mockResolvedValue({
          mqtt: { url: 'mqtt://localhost:1883' },
          ...config,
        })
        const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined)

        try {
          const configArgs = config ? ['--config', 'config.json'] : []
          await program.parseAsync(['node', 'ya-modbus-bridge', 'run', ...configArgs, ...args])

          expect(consoleWarnSpy.mock.calls).toEqual([
            [expect.stringContaining('stateDir is set, but the bridge does not use it yet')],
          ])
          expect(mockBridge.start).toHaveBeenCalled()
        } finally {
          consoleWarnSpy.mockRestore()
        }
      }
    )

    it('should not warn about stateDir when it is not set', async () => {
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
      })
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined)

      try {
        await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

        expect(consoleWarnSpy).not.toHaveBeenCalled()
      } finally {
        consoleWarnSpy.mockRestore()
      }
    })

    // On Node.js 26.4+ serial requests time out (#507), so the bridge says why its serial
    // devices fail: once, also for several serial devices, and not for TCP devices
    it.each([
      {
        devices: 'serial devices',
        config: [rtuDevice('device1'), rtuDevice('device2', 2)],
        warnings: [[expect.stringContaining('issues/507')]],
      },
      {
        devices: 'only TCP devices',
        config: [
          {
            deviceId: 'device1',
            driver: '@ya-modbus/driver-ex9em',
            connection: { type: 'tcp' as const, host: 'localhost', slaveId: 1 },
          },
        ],
        warnings: [],
      },
    ])(
      'should warn about Node.js 26.4+ on stderr at startup as needed with $devices',
      async ({ config, warnings }) => {
        mockBridge.addDevice = jest.fn<MqttBridge['addDevice']>().mockResolvedValue(undefined)
        jest.mocked(configModule.loadConfig).mockResolvedValue({
          mqtt: { url: 'mqtt://localhost:1883' },
          devices: config,
        } as any)
        const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
        const realVersion = process.version
        Object.defineProperty(process, 'version', { value: 'v26.4.0' })

        try {
          await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

          expect(consoleWarnSpy.mock.calls).toEqual(warnings)
          expect(mockBridge.addDevice).toHaveBeenCalledTimes(config.length)
        } finally {
          Object.defineProperty(process, 'version', { value: realVersion })
          consoleWarnSpy.mockRestore()
        }
      }
    )
  })

  describe('Signal Handlers', () => {
    it('should register SIGINT handler', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(processUtils.onSignal).toHaveBeenCalledWith('SIGINT', expect.any(Function))
    })

    it('should register SIGTERM handler', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      expect(processUtils.onSignal).toHaveBeenCalledWith('SIGTERM', expect.any(Function))
    })

    it('should handle SIGINT shutdown gracefully', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      const sigintHandler = signalHandlers.get('SIGINT')
      expect(sigintHandler).toBeDefined()

      sigintHandler!()
      // Wait for async shutdown to complete
      await new Promise((resolve) => setImmediate(resolve))

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('Received SIGINT, shutting down...')
      )
      expect(mockBridge.stop).toHaveBeenCalled()
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Bridge stopped'))
      expect(processUtils.exit).toHaveBeenCalledWith(0)
    })

    it('should handle SIGTERM shutdown gracefully', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      const sigtermHandler = signalHandlers.get('SIGTERM')
      expect(sigtermHandler).toBeDefined()

      sigtermHandler!()
      // Wait for async shutdown to complete
      await new Promise((resolve) => setImmediate(resolve))

      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('Received SIGTERM, shutting down...')
      )
      expect(mockBridge.stop).toHaveBeenCalled()
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Bridge stopped'))
      expect(processUtils.exit).toHaveBeenCalledWith(0)
    })

    it('should handle SIGINT shutdown errors', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)
      mockBridge.stop.mockRejectedValue(new Error('Stop failed'))

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      const sigintHandler = signalHandlers.get('SIGINT')
      expect(sigintHandler).toBeDefined()

      // Call the handler and wait for async error handling to complete
      sigintHandler!()
      // Wait for the promise rejection to be handled
      await new Promise((resolve) => setImmediate(resolve))

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Shutdown error:'),
        expect.any(Error)
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    it('should handle SIGTERM shutdown errors', async () => {
      const mockConfig = {
        mqtt: {
          url: 'mqtt://localhost:1883',
        },
      }

      jest.mocked(configModule.loadConfig).mockResolvedValue(mockConfig)
      mockBridge.stop.mockRejectedValue(new Error('Stop failed'))

      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])

      const sigtermHandler = signalHandlers.get('SIGTERM')
      expect(sigtermHandler).toBeDefined()

      // Call the handler and wait for async error handling to complete
      sigtermHandler!()
      // Wait for the promise rejection to be handled
      await new Promise((resolve) => setImmediate(resolve))

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Shutdown error:'),
        expect.any(Error)
      )
      expect(processUtils.exit).toHaveBeenCalledWith(1)
    })

    // stop() that finishes only when the test says so, and a clock that the test moves
    const startWithSlowStop = async (): Promise<{
      finishStop: () => void
      clock: jest.Spied<any>
    }> => {
      jest.mocked(configModule.loadConfig).mockResolvedValue({
        mqtt: { url: 'mqtt://localhost:1883' },
      })
      let finishStop = (): void => undefined
      mockBridge.stop.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            finishStop = resolve
          })
      )
      await program.parseAsync(['node', 'ya-modbus-bridge', 'run', '--config', 'config.json'])
      return {
        finishStop: () => finishStop(),
        clock: jest.spyOn(performance, 'now').mockReturnValue(1000),
      }
    }

    // Under npx, one Ctrl-C arrives twice: from the terminal and from npm
    it('should treat a signal that comes twice at once as one signal', async () => {
      const { finishStop, clock } = await startWithSlowStop()
      try {
        signalHandlers.get('SIGINT')!()
        clock.mockReturnValue(1010)
        signalHandlers.get('SIGINT')!()
        expect(processUtils.exit).not.toHaveBeenCalled()

        finishStop()
        await new Promise((resolve) => setImmediate(resolve))

        expect(mockBridge.stop).toHaveBeenCalledTimes(1)
        expect(processUtils.exit).toHaveBeenCalledTimes(1)
        expect(processUtils.exit).toHaveBeenCalledWith(0)
      } finally {
        clock.mockRestore()
      }
    })

    it.each([
      ['SIGINT', 'SIGINT', 1000],
      ['SIGTERM', 'SIGTERM', 1000],
      ['SIGTERM', 'SIGINT', 10],
    ])('should exit at once on %s and %s %i ms later', async (first, second, wait) => {
      const { clock } = await startWithSlowStop()
      try {
        signalHandlers.get(first)!()
        clock.mockReturnValue(1000 + wait)
        signalHandlers.get(second)!()

        expect(mockBridge.stop).toHaveBeenCalledTimes(1)
        expect(processUtils.exit).toHaveBeenCalledWith(1)
        expect(consoleErrorSpy).toHaveBeenCalledWith(
          expect.stringContaining(
            `Received ${second} during the shutdown, exiting without a clean stop`
          )
        )
      } finally {
        clock.mockRestore()
      }
    })
  })
})
