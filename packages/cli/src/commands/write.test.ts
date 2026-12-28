import readline from 'readline/promises'

import * as driverLoader from '@ya-modbus/driver-loader'
import type { DeviceDriver, Transport } from '@ya-modbus/driver-types'
import * as transportFactory from '@ya-modbus/transport'

import { writeCommand } from './write.js'

jest.mock('@ya-modbus/transport')
// Only loading a driver package is mocked; the option validation and driver defaults are real
jest.mock('@ya-modbus/driver-loader', () => ({
  ...jest.requireActual<object>('@ya-modbus/driver-loader'),
  loadDriver: jest.fn(),
}))
jest.mock('readline/promises')

describe('Write Command', () => {
  let mockTransport: jest.Mocked<Transport>
  let mockDriver: jest.Mocked<Omit<DeviceDriver, 'dataPoints'>> & {
    dataPoints: DeviceDriver['dataPoints']
  }
  let mockCreateDriver: jest.MockedFunction<any>
  let consoleLogSpy: jest.SpyInstance
  let consoleWarnSpy: jest.SpyInstance
  let consoleErrorSpy: jest.SpyInstance

  beforeEach(() => {
    process.exitCode = undefined
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation()
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation()
    jest.clearAllMocks()

    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation()

    mockTransport = {
      readHoldingRegisters: jest.fn(),
      readInputRegisters: jest.fn(),
      readCoils: jest.fn(),
      readDiscreteInputs: jest.fn(),
      writeSingleRegister: jest.fn(),
      writeMultipleRegisters: jest.fn(),
      writeSingleCoil: jest.fn(),
      writeMultipleCoils: jest.fn(),
      close: jest.fn().mockResolvedValue(undefined),
    }

    mockDriver = {
      name: 'Test Device',
      manufacturer: 'Test Corp',
      model: 'TEST-001',
      dataPoints: [
        {
          id: 'setpoint',
          name: 'Setpoint Temperature',
          type: 'float',
          unit: '°C',
          decimals: 1,
          access: 'rw',
          min: 0,
          max: 100,
        },
        {
          id: 'enabled',
          name: 'Enabled',
          type: 'boolean',
          access: 'rw',
        },
        {
          id: 'temperature',
          name: 'Current Temperature',
          type: 'float',
          unit: '°C',
          access: 'r', // Read-only
        },
        {
          id: 'device_address',
          name: 'Device Address',
          type: 'integer',
          access: 'rw',
          min: 1,
          max: 247,
        },
      ],
      readDataPoint: jest.fn(),
      writeDataPoint: jest.fn(),
      readDataPoints: jest.fn(),
    }

    mockCreateDriver = jest.fn().mockResolvedValue(mockDriver)

    jest.spyOn(transportFactory, 'createTransport').mockResolvedValue(mockTransport)
    jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
      createDriver: mockCreateDriver,
    })
  })

  afterEach(() => {
    process.exitCode = undefined
    consoleErrorSpy.mockRestore()
    consoleWarnSpy.mockRestore()
    consoleLogSpy.mockRestore()
  })

  test('should write data point value with confirmation', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'setpoint',
      value: '25.5',
      yes: false,
    }

    mockDriver.readDataPoint.mockResolvedValue(20.0)
    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    // Mock user confirmation
    const mockQuestion = jest.fn().mockResolvedValue('y')
    ;(readline.createInterface as jest.Mock).mockReturnValue({
      question: mockQuestion,
      close: jest.fn(),
    })

    await writeCommand(options)

    // Verify current value was read
    expect(mockDriver.readDataPoint).toHaveBeenCalledWith('setpoint')

    // Verify confirmation was requested
    expect(mockQuestion).toHaveBeenCalled()

    // Verify value was written
    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('setpoint', 25.5)

    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Successfully wrote'))
  })

  test('should skip confirmation with --yes flag', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'setpoint',
      value: '30.0',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    const mockQuestion = jest.fn()
    ;(readline.createInterface as jest.Mock).mockReturnValue({
      question: mockQuestion,
      close: jest.fn(),
    })

    await writeCommand(options)

    // Verify no confirmation was requested
    expect(mockQuestion).not.toHaveBeenCalled()

    // Verify value was written
    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('setpoint', 30.0)
  })

  test('should abort write if user declines confirmation', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'setpoint',
      value: '25.5',
      yes: false,
    }

    mockDriver.readDataPoint.mockResolvedValue(20.0)

    // Mock user declining
    const mockQuestion = jest.fn().mockResolvedValue('n')
    ;(readline.createInterface as jest.Mock).mockReturnValue({
      question: mockQuestion,
      close: jest.fn(),
    })

    await writeCommand(options)

    // Verify value was NOT written
    expect(mockDriver.writeDataPoint).not.toHaveBeenCalled()

    expect(consoleLogSpy).toHaveBeenCalledWith('Write aborted')
  })

  test('should verify written value if --verify flag is used', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'setpoint',
      value: '25.5',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    mockDriver.readDataPoint.mockResolvedValue(25.5)

    await writeCommand(options)

    // Verify read was called after write
    expect(mockDriver.readDataPoint).toHaveBeenCalledWith('setpoint')

    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Verification: OK'))
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(process.exitCode).toBeUndefined()
  })

  test('should fail if the value read back is different', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'setpoint',
      value: '25.5',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    mockDriver.readDataPoint.mockResolvedValue(20.0) // Different value

    await writeCommand(options)

    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(process.exitCode).toBe(1)
  })

  test('should write boolean values', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'enabled',
      value: 'true',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('enabled', true)
  })

  test('should throw error if data point does not exist', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'nonexistent',
      value: '100',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow('Data point not found: nonexistent')
  })

  test('should throw error if data point is read-only', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'temperature',
      value: '25.0',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow('Data point is read-only: temperature')
  })

  test('should validate value is within min/max range', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'setpoint',
      value: '150',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow('Value 150 is outside valid range')
  })

  test('should parse integer values', async () => {
    mockDriver.dataPoints = [
      {
        id: 'count',
        type: 'integer',
        access: 'rw',
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      baudRate: 9600,
      parity: 'even',
      dataBits: 8,
      stopBits: 1,
      dataPoint: 'count',
      value: '42',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('count', 42)
  })

  test('should handle TCP connection with the --tcp-port number', async () => {
    // The TCP port comes from tcpPort (--tcp-port), not from the serial port option
    const options = {
      host: '192.168.1.100',
      tcpPort: 5020,
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(transportFactory.createTransport).toHaveBeenCalledWith({
      host: '192.168.1.100',
      port: 5020,
      slaveId: 1,
      logger: expect.any(Function),
    })

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('setpoint', 25.0)
  })

  test('should parse string values', async () => {
    mockDriver.dataPoints = [
      {
        id: 'device_name',
        type: 'string',
        access: 'rw',
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'device_name',
      value: 'My Device',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('device_name', 'My Device')
  })

  test('should parse enum values as numbers', async () => {
    mockDriver.dataPoints = [
      {
        id: 'mode',
        type: 'enum',
        access: 'rw',
        enumValues: {
          0: 'Off',
          1: 'On',
          2: 'Auto',
        },
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'mode',
      value: '2',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('mode', 2)
  })

  test('should parse enum values as strings', async () => {
    mockDriver.dataPoints = [
      {
        id: 'mode',
        type: 'enum',
        access: 'rw',
        enumValues: {
          off: 'Off',
          on: 'On',
        },
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'mode',
      value: 'on',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('mode', 'on')
  })

  test('should validate min value constraint', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '-10',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow('Value -10 is outside valid range')
  })

  test('should validate enum value constraint', async () => {
    mockDriver.dataPoints = [
      {
        id: 'mode',
        type: 'enum',
        access: 'rw',
        enumValues: {
          0: 'Off',
          1: 'On',
        },
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'mode',
      value: '99',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow(
      'Invalid value for mode (enum): "99". Valid values: 0, 1'
    )
  })

  // Each of these wrote another value than the one typed, and reported success
  test.each([
    ['enabled', 'on'],
    ['enabled', 'yes'],
    ['enabled', 'ture'],
    ['setpoint', '1,5'],
    ['device_address', '1e2'],
    ['device_address', '12abc'],
    ['device_address', '5.9'],
    ['device_address', '0x10'],
  ])('should not write to %s when the value is "%s"', async (dataPoint, value) => {
    await expect(
      writeCommand({ port: '/dev/ttyUSB0', slaveId: 1, dataPoint, value, yes: true })
    ).rejects.toThrow(`"${value}"`)

    expect(mockDriver.writeDataPoint).not.toHaveBeenCalled()
  })

  test('should write an enum key that starts with a digit', async () => {
    mockDriver.dataPoints = [
      { id: 'period', type: 'enum', access: 'rw', enumValues: { '12h': '', '24h': '' } },
    ]

    await writeCommand({
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'period',
      value: '24h',
      yes: true,
    })

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('period', '24h')
  })

  test('should handle error when reading current value', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: false,
    }

    mockDriver.readDataPoint.mockRejectedValue(new Error('Read timeout'))

    const mockQuestion = jest.fn().mockResolvedValue('y')
    ;(readline.createInterface as jest.Mock).mockReturnValue({
      question: mockQuestion,
      close: jest.fn(),
    })

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(consoleLogSpy).toHaveBeenCalledWith(
      expect.stringContaining('Could not read current value')
    )
    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('setpoint', 25.0)
  })

  test('should handle verification of write-only data point', async () => {
    mockDriver.dataPoints = [
      {
        id: 'command',
        type: 'integer',
        access: 'w',
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'command',
      value: '5',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('command', 5)
    expect(consoleLogSpy).toHaveBeenCalledWith(
      expect.stringContaining('Cannot verify write-only data point')
    )
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(process.exitCode).toBeUndefined()
  })

  test('should handle verification read error', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    mockDriver.readDataPoint.mockRejectedValue(new Error('Verification read failed'))

    await writeCommand(options)

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining('Verification failed: Verification read failed')
    )
    expect(process.exitCode).toBe(1)
  })

  test('should handle unknown data point type in parseValue', async () => {
    mockDriver.dataPoints = [
      {
        id: 'custom',
        type: 'unknown' as any,
        access: 'rw',
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'custom',
      value: 'custom-value',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('custom', 'custom-value')
  })

  test('should parse boolean value as 1', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'enabled',
      value: '1',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('enabled', true)
  })

  test('should parse boolean value as false', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'enabled',
      value: 'false',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('enabled', false)
  })

  test('should handle data point with no access field (defaults to r)', async () => {
    mockDriver.dataPoints = [
      {
        id: 'readonly',
        type: 'float',
      } as any,
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'readonly',
      value: '25.0',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow('Data point is read-only: readonly')
  })

  test('should handle data point with w access', async () => {
    mockDriver.dataPoints = [
      {
        id: 'writeonly',
        type: 'integer',
        access: 'w',
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'writeonly',
      value: '42',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('writeonly', 42)
  })

  test('should use default TCP port 502 when host is provided without port', async () => {
    const options = {
      host: '192.168.1.100',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(transportFactory.createTransport).toHaveBeenCalledWith({
      host: '192.168.1.100',
      port: 502,
      slaveId: 1,
      logger: expect.any(Function),
    })
  })

  test('should use default RTU parameters when not specified', async () => {
    const options = {
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand(options)

    expect(transportFactory.createTransport).toHaveBeenCalledWith({
      port: '/dev/ttyUSB0',
      baudRate: 9600,
      dataBits: 8,
      parity: 'even',
      stopBits: 1,
      slaveId: 1,
      logger: expect.any(Function),
    })
  })

  test('should verify float values with relative error tolerance for small values', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '0.001',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    // Simulate small floating point error (0.0000001 difference)
    mockDriver.readDataPoint.mockResolvedValue(0.0010000001)

    await writeCommand(options)

    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Verification: OK'))
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(process.exitCode).toBeUndefined()
  })

  test('should verify float values with relative error tolerance for large values', async () => {
    // Add a data point without max constraint for testing large values
    mockDriver.dataPoints = [
      ...mockDriver.dataPoints,
      {
        id: 'large_value',
        type: 'float',
        access: 'rw',
        decimals: 1,
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'large_value',
      value: '10000.0',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    // Simulate small relative error (0.0001% difference, within 1e-6 tolerance)
    mockDriver.readDataPoint.mockResolvedValue(10000.01)

    await writeCommand(options)

    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Verification: OK'))
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(process.exitCode).toBeUndefined()
  })

  test('should detect verification mismatch for float values with large relative error', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    // Large difference (20% error)
    mockDriver.readDataPoint.mockResolvedValue(30.0)

    await writeCommand(options)

    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(process.exitCode).toBe(1)
  })

  test('should verify float values near zero with absolute error tolerance', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '0.0',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    // Very small absolute value (within absolute epsilon)
    mockDriver.readDataPoint.mockResolvedValue(1e-10)

    await writeCommand(options)

    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Verification: OK'))
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(process.exitCode).toBeUndefined()
  })

  // The clock runs on between the write and the read back (#967)
  test.each([
    { written: '2026-12-25T10:00:00', readBack: '2026-12-25T10:00:00', ok: true },
    { written: '2026-12-25T10:00:00', readBack: '2026-12-25T10:00:01', ok: true },
    { written: '2026-12-25T10:00:00', readBack: '2026-12-25T10:00:05', ok: true },
    { written: '2026-12-31T23:59:59', readBack: '2027-01-01T00:00:01', ok: true },
    { written: '2026-12-25T10:00:00Z', readBack: '2026-12-25T12:00:01+02:00', ok: true },
    { written: '2026-12-25T10:00:00', readBack: '2026-12-25T09:59:59', ok: false },
    { written: '2026-12-25T10:00:00', readBack: '2026-12-25T10:00:06', ok: false },
    { written: '2026-12-25T10:00:00', readBack: '2026-12-26T10:00:00', ok: false },
    // Local time and a time with an offset cannot be compared
    { written: '2026-12-25T10:00:00', readBack: '2026-12-25T10:00:01Z', ok: false },
    { written: '2026-12-25T10:00:00', readBack: '2026-45-25T10:00:01', ok: false },
    { written: '2026-12-25T10:00:00', readBack: 'unknown', ok: false },
    { written: '2026-12-25T10:00:00', readBack: null, ok: false },
  ])(
    'should verify a clock set to $written and read back as $readBack: $ok',
    async ({ written, readBack, ok }) => {
      mockDriver.dataPoints = [{ id: 'clock', type: 'timestamp', access: 'rw' }]
      mockDriver.writeDataPoint.mockResolvedValue(undefined)
      mockDriver.readDataPoint.mockResolvedValue(readBack)

      await writeCommand({
        port: '/dev/ttyUSB0',
        slaveId: 1,
        dataPoint: 'clock',
        value: written,
        yes: true,
        verify: true,
      })

      expect(process.exitCode).toBe(ok ? undefined : 1)
      expect(consoleLogSpy.mock.calls.join().includes('Verification: OK')).toBe(ok)
      expect(consoleErrorSpy.mock.calls.join().includes('MISMATCH')).toBe(!ok)
    }
  )

  test('should not accept a later time for a data point that is not a timestamp', async () => {
    mockDriver.dataPoints = [{ id: 'label', type: 'string', access: 'rw' }]
    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    mockDriver.readDataPoint.mockResolvedValue('2026-12-25T10:00:01')

    await writeCommand({
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'label',
      value: '2026-12-25T10:00:00',
      yes: true,
      verify: true,
    })

    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(process.exitCode).toBe(1)
  })

  test('should handle write-only data point in confirmation flow (no current value)', async () => {
    mockDriver.dataPoints = [
      {
        id: 'writeonly',
        type: 'integer',
        access: 'w',
      },
    ]

    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'writeonly',
      value: '100',
      yes: false,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    // Mock user confirmation
    const mockQuestion = jest.fn().mockResolvedValue('y')
    const mockClose = jest.fn()
    const readlineModule = jest.requireMock('readline/promises')
    readlineModule.createInterface.mockReturnValue({
      question: mockQuestion,
      close: mockClose,
    })

    await writeCommand(options)

    expect(mockDriver.writeDataPoint).toHaveBeenCalledWith('writeonly', 100)
    // Should not attempt to read current value for write-only data point
    expect(mockDriver.readDataPoint).not.toHaveBeenCalled()
  })

  test('should verify integer values with strict equality', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'device_address',
      value: '10',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    mockDriver.readDataPoint.mockResolvedValue(10)

    await writeCommand(options)

    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('Verification: OK'))
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(process.exitCode).toBeUndefined()
    expect(consoleLogSpy).toHaveBeenCalledWith(expect.stringContaining('read back 10'))
  })

  test('should detect integer verification mismatch', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      slaveId: 1,
      dataPoint: 'device_address',
      value: '10',
      yes: true,
      verify: true,
    }

    mockDriver.writeDataPoint.mockResolvedValue(undefined)
    mockDriver.readDataPoint.mockResolvedValue(15) // Different value

    await writeCommand(options)

    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(consoleLogSpy).not.toHaveBeenCalledWith(expect.stringContaining('MISMATCH'))
    expect(process.exitCode).toBe(1)
    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('expected 10'))
    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('got 15'))
  })

  test('should reject both --port and --host before loading the driver or connecting', async () => {
    const options = {
      port: '/dev/ttyUSB0',
      host: '192.168.1.100',
      slaveId: 1,
      dataPoint: 'setpoint',
      value: '25.0',
      yes: true,
    }

    await expect(writeCommand(options)).rejects.toThrow(
      'Use either --port (RTU) or --host (TCP), not both'
    )

    expect(driverLoader.loadDriver).not.toHaveBeenCalled()
    expect(transportFactory.createTransport).not.toHaveBeenCalled()
    expect(mockDriver.writeDataPoint).not.toHaveBeenCalled()
  })

  test('should use the driver default slave ID when --slave-id is missing', async () => {
    jest.spyOn(driverLoader, 'loadDriver').mockResolvedValue({
      createDriver: mockCreateDriver,
      defaultConfig: {
        baudRate: 9600,
        parity: 'even',
        dataBits: 8,
        stopBits: 1,
        defaultAddress: 5,
      },
    } as any)
    mockDriver.writeDataPoint.mockResolvedValue(undefined)

    await writeCommand({ port: '/dev/ttyUSB0', dataPoint: 'setpoint', value: '25.0', yes: true })

    expect(mockCreateDriver).toHaveBeenCalledWith({ transport: expect.any(Object), slaveId: 5 })
    expect(consoleWarnSpy).toHaveBeenCalledWith('Using slave ID 5 (driver default)')
  })

  test('should fail naming --slave-id when the driver has no default', async () => {
    await expect(
      writeCommand({ port: '/dev/ttyUSB0', dataPoint: 'setpoint', value: '25.0', yes: true })
    ).rejects.toThrow('--slave-id is required: the driver has no default slave ID')

    expect(transportFactory.createTransport).not.toHaveBeenCalled()
  })

  test('should fail naming --host when --slave-id is missing, as serial defaults do not apply', async () => {
    await expect(
      writeCommand({ host: '192.168.1.100', dataPoint: 'setpoint', value: '25.0', yes: true })
    ).rejects.toThrow(
      '--slave-id is required with --host (driver defaults apply only to serial/RTU)'
    )

    expect(transportFactory.createTransport).not.toHaveBeenCalled()
  })

  test.each([
    {
      packageName: '@ya-modbus/driver-xymd1',
      isLocal: false,
      line: 'Driver: @ya-modbus/driver-xymd1 (Test Device, 1 data point)',
    },
    {
      packageName: 'my-driver',
      isLocal: true,
      line: 'Driver: my-driver from the current directory (Test Device, 1 data point)',
    },
  ])(
    'should show the loaded driver $packageName on stderr only with --verbose',
    async ({ packageName, isLocal, line }) => {
      jest
        .spyOn(driverLoader, 'loadDriver')
        .mockResolvedValue({ createDriver: mockCreateDriver, packageName, isLocal })
      mockDriver.dataPoints = mockDriver.dataPoints.slice(0, 1)
      const dataPoint = mockDriver.dataPoints[0]?.id ?? ''
      const options = { port: '/dev/ttyUSB0', slaveId: 1, dataPoint, value: '25', yes: true }

      await writeCommand(options)
      expect(consoleWarnSpy).not.toHaveBeenCalled()
      const stdout = consoleLogSpy.mock.calls.flat().join('\n')

      consoleLogSpy.mockClear()
      await writeCommand({ ...options, verbose: true })
      expect(consoleWarnSpy.mock.calls).toEqual([[line]])
      expect(consoleLogSpy.mock.calls.flat().join('\n')).toBe(stdout)
    }
  )
})
