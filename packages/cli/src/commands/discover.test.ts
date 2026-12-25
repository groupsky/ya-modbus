import * as driverLoader from '@ya-modbus/driver-loader'
import type { DefaultSerialConfig, SupportedSerialConfig } from '@ya-modbus/driver-types'

import type { DiscoveredDevice } from '../discovery/scanner.js'
import * as scanner from '../discovery/scanner.js'

import { discoverCommand } from './discover.js'

jest.mock('../discovery/scanner.js')
jest.mock('@ya-modbus/driver-loader')

describe('Discover Command', () => {
  let consoleLogSpy: jest.SpyInstance
  let consoleErrorSpy: jest.SpyInstance
  let stdoutWriteSpy: jest.SpyInstance

  beforeEach(() => {
    jest.clearAllMocks()

    // Mock console methods to capture output
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation()
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()
    stdoutWriteSpy = jest.spyOn(process.stdout, 'write').mockImplementation()
  })

  afterEach(() => {
    consoleLogSpy.mockRestore()
    consoleErrorSpy.mockRestore()
    stdoutWriteSpy.mockRestore()
  })

  const mockDevices: DiscoveredDevice[] = [
    {
      slaveId: 52,
      baudRate: 9600,
      parity: 'none',
      dataBits: 8,
      stopBits: 1,
      identification: {
        present: true,
        responseTimeMs: 45.67,
      },
    },
  ]

  describe('silent mode', () => {
    beforeEach(() => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })
    })

    test('should suppress all progress messages in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        silent: true,
        format: 'table',
      })

      // Should NOT log any progress messages
      expect(consoleLogSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Starting Modbus device discovery')
      )
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Strategy:'))
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Timeout:'))
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Testing'))
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Discovery complete'))

      // Should NOT write progress to stdout
      expect(stdoutWriteSpy).not.toHaveBeenCalled()

      // Should still output the final result table
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Slave ID'))
    })

    test('should suppress driver loading messages in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        driver: 'ya-modbus-driver-test',
        silent: true,
        format: 'table',
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Using driver:'))
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('DEFAULT_CONFIG'))
      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('SUPPORTED_CONFIG'))
    })

    test('should suppress device found messages in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        silent: true,
        format: 'table',
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('✓ Found device:'))
    })

    test('should output JSON in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        silent: true,
        format: 'json',
      })

      // Should NOT log progress messages
      expect(consoleLogSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Starting Modbus device discovery')
      )

      // Should output JSON result
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('"slaveId": 52'))
    })

    test('should suppress fallback message in silent mode when driver fails to load', async () => {
      jest.spyOn(driverLoader, 'loadDriver').mockRejectedValue(new Error('Driver not found'))

      await discoverCommand({
        port: '/dev/ttyUSB0',
        silent: true,
        format: 'table',
      })

      // Should NOT log fallback messages
      expect(consoleLogSpy).not.toHaveBeenCalledWith(
        'No driver available, using generic Modbus parameters...'
      )
    })

    test('should not show progress bar in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        silent: true,
        format: 'table',
      })

      // Verify onProgress callback doesn't write to stdout
      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Call the onProgress callback
      scanOptions.onProgress(10, 100, 1)

      // Should not have written to stdout
      expect(stdoutWriteSpy).not.toHaveBeenCalled()
    })

    test('should disable verbose mode when silent is enabled', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        silent: true,
        format: 'table',
      })

      // Verify onTestAttempt callback is not set
      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      expect(scanOptions.onTestAttempt).toBeUndefined()
    })
  })

  describe('normal mode (not silent)', () => {
    beforeEach(() => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })
    })

    test('should show all progress messages in normal mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      // Should log progress messages
      expect(consoleLogSpy).toHaveBeenCalledWith(
        expect.stringContaining('Starting Modbus device discovery')
      )
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Strategy:'))
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Timeout:'))
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Testing'))
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Discovery complete'))
    })

    test('should show device found messages in normal mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      // Verify onDeviceFound callback shows message
      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Call the onDeviceFound callback
      scanOptions.onDeviceFound(mockDevices[0])

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('✓ Found device:'))
    })

    test('should show progress bar in normal mode', async () => {
      // Mock clearLine and cursorTo before running command
      const mockClearLine = jest.fn()
      const mockCursorTo = jest.fn()
      process.stdout.clearLine = mockClearLine
      process.stdout.cursorTo = mockCursorTo

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Call onProgress callback
      scanOptions.onProgress(10, 100, 1)

      // Should write progress to stdout
      expect(stdoutWriteSpy).toHaveBeenCalled()
      expect(mockClearLine).toHaveBeenCalledWith(0)
      expect(mockCursorTo).toHaveBeenCalledWith(0)
    })

    test('should not show progress bar in json format', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'json',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Call onProgress callback
      scanOptions.onProgress(10, 100, 1)

      // Should not write to stdout in JSON format
      expect(stdoutWriteSpy).not.toHaveBeenCalled()
    })
  })

  describe('maxDevices parameter', () => {
    beforeEach(() => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
    })

    test('should show "Find all devices" when maxDevices = 0', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        maxDevices: 0,
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Mode: Find all devices')
    })

    test('should show "Find up to N device(s)" when maxDevices > 0', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        maxDevices: 3,
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Mode: Find up to 3 device(s)')
    })
  })

  describe('driver loading', () => {
    test('should show local driver message when auto-detected', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Using local driver package')
    })

    test('should show driver name when using specific driver', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })

      await discoverCommand({
        port: '/dev/ttyUSB0',
        driver: 'ya-modbus-driver-test',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Using driver: ya-modbus-driver-test')
    })

    test('should show DEFAULT_CONFIG message when driver provides it', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
        defaultConfig: {
          baudRate: 9600,
          parity: 'none',
          dataBits: 8,
          stopBits: 1,
          defaultAddress: 52,
        },
      })

      await discoverCommand({
        port: '/dev/ttyUSB0',
        driver: 'ya-modbus-driver-test',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith(
        'Using driver DEFAULT_CONFIG for parameter prioritization'
      )
    })

    test('should show SUPPORTED_CONFIG message when driver provides it', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
        supportedConfig: {
          validBaudRates: [9600, 19200],
          validParity: ['none', 'even'],
          validDataBits: [8],
          validStopBits: [1],
          validAddressRange: [1, 247],
        },
      })

      await discoverCommand({
        port: '/dev/ttyUSB0',
        driver: 'ya-modbus-driver-test',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith(
        'Using driver SUPPORTED_CONFIG to limit parameter combinations'
      )
    })

    test('should use both configs of a driver and pass them to the scanner', async () => {
      const defaultConfig: DefaultSerialConfig = {
        baudRate: 19200,
        parity: 'even',
        dataBits: 8,
        stopBits: 1,
        defaultAddress: 52,
      }
      const supportedConfig: SupportedSerialConfig = {
        validBaudRates: [9600, 19200],
        validParity: ['none', 'even'],
        validDataBits: [8],
        validStopBits: [1],
        validAddressRange: [1, 247],
      }
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest
        .spyOn(driverLoader, 'loadDriver')
        .mockResolvedValue({ createDriver: jest.fn(), defaultConfig, supportedConfig })

      await discoverCommand({ port: '/dev/ttyUSB0', format: 'table' })

      expect(consoleLogSpy).toHaveBeenCalledWith(
        'Using driver DEFAULT_CONFIG for parameter prioritization'
      )
      expect(consoleLogSpy).toHaveBeenCalledWith(
        'Using driver SUPPORTED_CONFIG to limit parameter combinations'
      )
      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({ defaultConfig, supportedConfig }),
        expect.any(Object)
      )
    })

    test('should continue with generic parameters when driver fails to load', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest.spyOn(driverLoader, 'loadDriver').mockRejectedValue(new Error('Driver not found'))

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith(
        'No driver available, using generic Modbus parameters...'
      )
    })

    test('should show error details in verbose mode when driver fails to load', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest
        .spyOn(driverLoader, 'loadDriver')
        .mockRejectedValue(new Error('package.json not found in current directory'))

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
        verbose: true,
      })

      expect(consoleLogSpy).toHaveBeenCalledWith(
        'No driver available, using generic Modbus parameters...'
      )
      expect(consoleLogSpy).toHaveBeenCalledWith('  (package.json not found in current directory)')
    })

    test('should fallback gracefully when explicit --driver fails to load', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
      jest
        .spyOn(driverLoader, 'loadDriver')
        .mockRejectedValue(new Error('Driver package not found: nonexistent-driver'))

      // Even with explicit --driver, discover gracefully falls back
      // (unlike list-devices/show-defaults which require a driver)
      await discoverCommand({
        port: '/dev/ttyUSB0',
        driver: 'nonexistent-driver',
        format: 'table',
        verbose: true,
      })

      expect(consoleLogSpy).toHaveBeenCalledWith(
        'No driver available, using generic Modbus parameters...'
      )
      expect(consoleLogSpy).toHaveBeenCalledWith('  (Driver package not found: nonexistent-driver)')
      // Verify scan still executed with generic parameters
      expect(scanner.scanForDevices).toHaveBeenCalled()
    })
  })

  describe('verbose mode', () => {
    beforeEach(() => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
    })

    test('should show verbose message when enabled', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Verbose: Enabled')
    })

    test('should call onTestAttempt callback in verbose mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      expect(scanOptions.onTestAttempt).toBeDefined()
    })

    test('should write testing status to stdout in verbose mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Simulate testing callback
      scanOptions.onTestAttempt(
        {
          slaveId: 52,
          baudRate: 9600,
          parity: 'none',
          dataBits: 8,
          stopBits: 1,
        },
        'testing'
      )

      expect(stdoutWriteSpy).toHaveBeenCalledWith(expect.stringContaining('· Testing: 52@9600'))
    })

    test('should write found status to stdout in verbose mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Simulate found callback
      scanOptions.onTestAttempt(
        {
          slaveId: 52,
          baudRate: 9600,
          parity: 'none',
          dataBits: 8,
          stopBits: 1,
        },
        'found'
      )

      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('✓ Found:   52@9600'))
    })

    test('should not show verbose output in JSON format', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'json',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Simulate testing callback
      scanOptions.onTestAttempt(
        {
          slaveId: 52,
          baudRate: 9600,
          parity: 'none',
          dataBits: 8,
          stopBits: 1,
        },
        'testing'
      )

      // Should not write to stdout in JSON format
      expect(stdoutWriteSpy).not.toHaveBeenCalled()
    })
  })

  // `--id ,` scanned 0 combinations and ended with "Found 0 device(s)"
  test.each([{ id: ',' }, { parity: ' , ' }, { baudRate: ',,' }])(
    'should fail without a scan for a list that has no value: %j',
    async (options) => {
      await expect(
        discoverCommand({ port: '/dev/ttyUSB0', format: 'table', ...options })
      ).rejects.toThrow('no value in')

      expect(scanner.scanForDevices).not.toHaveBeenCalled()
    }
  )

  describe('--id option (slave ID filtering)', () => {
    test('should show filtered IDs when --id is specified', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        id: '1,2,3',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Slave IDs: 1, 2, 3 (3 IDs)')
    })

    test('should show "all" when --id is not specified', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Slave IDs: 1-247 (all)')
    })

    test('should parse ID ranges correctly', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        id: '1-5,10',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Slave IDs: 1, 2, 3, 4, 5, 10 (6 IDs)')
    })

    test('should merge multiple --id specifications', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        id: ['1,2', '3-5'],
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Slave IDs: 1, 2, 3, 4, 5 (5 IDs)')
    })

    test('should deduplicate merged ID specifications', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        id: ['1-3', '2-4'],
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Slave IDs: 1, 2, 3, 4 (4 IDs)')
    })

    test('should pass filtered IDs to scanner', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        id: '1,5,10',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          slaveIds: [1, 5, 10],
        }),
        expect.anything()
      )
    })

    test('should not pass slaveIds to scanner when --id not specified', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      // Should not have slaveIds property in generator options
      expect(scanSpy).toHaveBeenCalledTimes(1)
      const generatorOptions = scanSpy.mock.calls[0]?.[0]
      expect(generatorOptions).not.toHaveProperty('slaveIds')
    })

    test('should handle invalid ID specification with error', async () => {
      await expect(
        discoverCommand({
          port: '/dev/ttyUSB0',
          id: 'invalid',
          format: 'table',
        })
      ).rejects.toThrow(/invalid/i)
    })

    test('should handle out-of-range IDs with error', async () => {
      await expect(
        discoverCommand({
          port: '/dev/ttyUSB0',
          id: '0,1,2',
          format: 'table',
        })
      ).rejects.toThrow(/valid Modbus slave address/i)
    })

    test('should not show filtered IDs in silent mode', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        id: '1,2,3',
        format: 'table',
        silent: true,
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Slave IDs'))
    })
  })

  describe('--parity option (parity filtering)', () => {
    beforeEach(() => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
    })

    test('should show filtered parities when --parity is specified', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        parity: 'none,even',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Parities: none, even (2 values)')
    })

    test('should not show parities when --parity is not specified', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Parities'))
    })

    test('should parse parity values correctly', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        parity: 'odd,none',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          parities: ['none', 'odd'], // Should be sorted in standard order
        }),
        expect.anything()
      )
    })

    test('should merge multiple --parity specifications', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        parity: ['none', 'even,odd'],
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          parities: ['none', 'even', 'odd'],
        }),
        expect.anything()
      )
    })

    test('should deduplicate merged parity specifications', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        parity: ['none,even', 'even,odd'],
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          parities: ['none', 'even', 'odd'],
        }),
        expect.anything()
      )
    })

    test('should pass filtered parities to scanner', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        parity: 'even',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          parities: ['even'],
        }),
        expect.anything()
      )
    })

    test('should not pass parities to scanner when --parity not specified', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledTimes(1)
      const generatorOptions = scanSpy.mock.calls[0]?.[0]
      expect(generatorOptions).not.toHaveProperty('parities')
    })

    test('should handle invalid parity specification with error', async () => {
      await expect(
        discoverCommand({
          port: '/dev/ttyUSB0',
          parity: 'invalid',
          format: 'table',
        })
      ).rejects.toThrow(/invalid parity/i)
    })

    test('should not show filtered parities in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        parity: 'none,even',
        format: 'table',
        silent: true,
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Parities'))
    })
  })

  describe('--baud-rate option (baud rate filtering)', () => {
    beforeEach(() => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
    })

    test('should show filtered baud rates when --baud-rate is specified', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: '9600,19200',
        format: 'table',
      })

      expect(consoleLogSpy).toHaveBeenCalledWith('Baud rates: 9600, 19200 (2 rates)')
    })

    test('should not show baud rates when --baud-rate is not specified', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Baud rates'))
    })

    test('should parse baud rate values correctly', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: '19200,9600',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          baudRates: [9600, 19200], // Should be sorted
        }),
        expect.anything()
      )
    })

    test('should parse baud rate ranges correctly', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: '9600-19200',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          baudRates: [9600, 14400, 19200],
        }),
        expect.anything()
      )
    })

    test('should merge multiple --baud-rate specifications', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: ['9600', '19200,38400'],
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          baudRates: [9600, 19200, 38400],
        }),
        expect.anything()
      )
    })

    test('should deduplicate merged baud rate specifications', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: ['9600,19200', '19200,38400'],
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          baudRates: [9600, 19200, 38400],
        }),
        expect.anything()
      )
    })

    test('should pass filtered baud rates to scanner', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: '9600',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          baudRates: [9600],
        }),
        expect.anything()
      )
    })

    test('should not pass baudRates to scanner when --baud-rate not specified', async () => {
      const scanSpy = jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      expect(scanSpy).toHaveBeenCalledTimes(1)
      const generatorOptions = scanSpy.mock.calls[0]?.[0]
      expect(generatorOptions).not.toHaveProperty('baudRates')
    })

    test('should handle invalid baud rate specification with error', async () => {
      await expect(
        discoverCommand({
          port: '/dev/ttyUSB0',
          baudRate: 'invalid',
          format: 'table',
        })
      ).rejects.toThrow(/invalid/i)
    })

    test('should handle unsupported baud rate with error', async () => {
      await expect(
        discoverCommand({
          port: '/dev/ttyUSB0',
          baudRate: '1200',
          format: 'table',
        })
      ).rejects.toThrow(/unsupported baud rate/i)
    })

    test('should not show filtered baud rates in silent mode', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        baudRate: '9600,19200',
        format: 'table',
        silent: true,
      })

      expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Baud rates'))
    })
  })

  describe('parity character display', () => {
    beforeEach(() => {
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })
    })

    test('should display odd parity as "O" in device found message', async () => {
      const oddParityDevice: DiscoveredDevice = {
        slaveId: 1,
        baudRate: 9600,
        parity: 'odd',
        dataBits: 8,
        stopBits: 1,
        identification: { present: true, responseTimeMs: 50 },
      }

      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([oddParityDevice])

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Trigger onDeviceFound callback
      scanOptions.onDeviceFound(oddParityDevice)

      // Verify odd parity is displayed as 'O'
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('9600,O,8,1'))
    })

    test('should display even parity as "E" in device found message', async () => {
      const evenParityDevice: DiscoveredDevice = {
        slaveId: 2,
        baudRate: 19200,
        parity: 'even',
        dataBits: 8,
        stopBits: 1,
        identification: { present: true, responseTimeMs: 50 },
      }

      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([evenParityDevice])

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Trigger onDeviceFound callback
      scanOptions.onDeviceFound(evenParityDevice)

      // Verify even parity is displayed as 'E'
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('19200,E,8,1'))
    })

    test('should display odd parity as "O" in verbose mode', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([])

      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Simulate testing with odd parity
      scanOptions.onTestAttempt(
        {
          slaveId: 1,
          baudRate: 9600,
          parity: 'odd',
          dataBits: 8,
          stopBits: 1,
        },
        'testing'
      )

      // Verify odd parity is displayed as 'O' in verbose output
      expect(stdoutWriteSpy).toHaveBeenCalledWith(expect.stringContaining('1@9600,O,8,1'))
    })

    test('should display even parity as "E" in verbose mode', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([])

      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Simulate testing with even parity
      scanOptions.onTestAttempt(
        {
          slaveId: 2,
          baudRate: 19200,
          parity: 'even',
          dataBits: 8,
          stopBits: 1,
        },
        'found'
      )

      // Verify even parity is displayed as 'E' in verbose output
      expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('2@19200,E,8,1'))
    })
  })

  test('should pass on an error of the scan without saying that it is complete', async () => {
    jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({ createDriver: jest.fn() })
    jest.spyOn(scanner, 'scanForDevices').mockRejectedValue(new Error('Port access denied'))

    await expect(discoverCommand({ port: '/dev/ttyUSB0', format: 'table' })).rejects.toThrow(
      'Port access denied'
    )

    expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('Discovery complete!'))
  })

  describe('no devices found', () => {
    beforeEach(() => {
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })
    })

    test('should not display results table when no devices found', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([])

      await discoverCommand({
        port: '/dev/ttyUSB0',
        format: 'table',
      })

      // Should show completion message
      expect(consoleLogSpy).toHaveBeenCalledWith('Discovery complete! Found 0 device(s).')

      // Should NOT show table (check for table formatting characters)
      const tableCalls = consoleLogSpy.mock.calls.filter((call) => {
        const str = call[0]
        return str?.includes('─') === true || str?.includes('│') === true
      })
      expect(tableCalls).toHaveLength(0)
    })

    test('should not output JSON array when no devices found in JSON format', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([])

      await discoverCommand({
        port: '/dev/ttyUSB0',
        silent: true,
        format: 'json',
      })

      // Should NOT output JSON array when no devices found
      const jsonCalls = consoleLogSpy.mock.calls.filter((call) => call[0]?.includes('['))
      expect(jsonCalls).toHaveLength(0)
    })

    // On Node.js 26.4+ serial requests time out (#507), so the scan finds nothing: say why
    test('should warn on stderr, also in silent mode, when serial requests time out on this Node.js version', async () => {
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue([])
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation()
      const realVersion = process.version
      Object.defineProperty(process, 'version', { value: 'v26.4.0' })

      try {
        await discoverCommand({ port: '/dev/ttyUSB0', silent: true, format: 'json' })

        expect(consoleWarnSpy).toHaveBeenCalledTimes(1)
        expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('issues/507'))
      } finally {
        Object.defineProperty(process, 'version', { value: realVersion })
        consoleWarnSpy.mockRestore()
      }
    })
  })

  describe('onDeviceFound in verbose mode', () => {
    beforeEach(() => {
      jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
        createDriver: jest.fn(),
      })
      jest.spyOn(scanner, 'scanForDevices').mockResolvedValue(mockDevices)
    })

    test('should not clear progress line in verbose mode when device found', async () => {
      await discoverCommand({
        port: '/dev/ttyUSB0',
        verbose: true,
        format: 'table',
      })

      const scanCall = (scanner.scanForDevices as jest.Mock).mock.calls[0]
      const scanOptions = scanCall[1]

      // Clear mock calls from setup
      jest.clearAllMocks()

      const clearLineSpy = jest.spyOn(process.stdout, 'clearLine').mockImplementation()
      const cursorToSpy = jest.spyOn(process.stdout, 'cursorTo').mockImplementation()

      // Trigger onDeviceFound callback
      scanOptions.onDeviceFound(mockDevices[0])

      // In verbose mode, should NOT clear/move cursor (already on new line from verbose output)
      expect(clearLineSpy).not.toHaveBeenCalled()
      expect(cursorToSpy).not.toHaveBeenCalled()

      clearLineSpy.mockRestore()
      cursorToSpy.mockRestore()
    })
  })
})
