import { describe, it, expect, jest } from '@jest/globals'
import { DriverNotFoundError, type LoadedDriver, type loadDriver } from '@ya-modbus/driver-loader'
import type { DeviceDriver, CreateDriverFunction, Transport } from '@ya-modbus/driver-types'
import { TransportManager } from '@ya-modbus/transport'

import { DriverLoader } from './driver-loader.js'
import type { DeviceConnection } from './types.js'

// Mock transport for tests
const createMockTransport = (): jest.Mocked<Transport> => ({
  readHoldingRegisters: jest
    .fn<Transport['readHoldingRegisters']>()
    .mockResolvedValue(Buffer.alloc(0)),
  readInputRegisters: jest.fn<Transport['readInputRegisters']>().mockResolvedValue(Buffer.alloc(0)),
  readCoils: jest.fn<Transport['readCoils']>().mockResolvedValue(Buffer.alloc(0)),
  readDiscreteInputs: jest.fn<Transport['readDiscreteInputs']>().mockResolvedValue(Buffer.alloc(0)),
  writeSingleRegister: jest.fn<Transport['writeSingleRegister']>().mockResolvedValue(undefined),
  writeMultipleRegisters: jest
    .fn<Transport['writeMultipleRegisters']>()
    .mockResolvedValue(undefined),
  writeSingleCoil: jest.fn<Transport['writeSingleCoil']>().mockResolvedValue(undefined),
  writeMultipleCoils: jest.fn<Transport['writeMultipleCoils']>().mockResolvedValue(undefined),
  close: jest.fn<Transport['close']>().mockResolvedValue(undefined),
})

// Mock transport manager for tests
const createMockTransportManager = (): jest.Mocked<TransportManager> => {
  const mockTransport = createMockTransport()
  return {
    getTransport: jest.fn<TransportManager['getTransport']>().mockResolvedValue(mockTransport),
    releaseTransport: jest.fn<TransportManager['releaseTransport']>().mockResolvedValue(undefined),
    getStats: jest
      .fn<TransportManager['getStats']>()
      .mockReturnValue({ totalTransports: 0, rtuTransports: 0, tcpTransports: 0 }),
    closeAll: jest.fn<TransportManager['closeAll']>().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<TransportManager>
}

describe('DriverLoader', () => {
  describe('constructor', () => {
    it('should create instance without loadDriver function', () => {
      const loader = new DriverLoader()
      expect(loader).toBeInstanceOf(DriverLoader)
    })

    it('should create instance with custom loadDriver function and transport manager', () => {
      const mockLoadDriver = jest.fn<typeof loadDriver>()
      const mockTransportManager = createMockTransportManager()
      const loader = new DriverLoader(mockLoadDriver, mockTransportManager)
      expect(loader).toBeInstanceOf(DriverLoader)
    })
  })

  describe('loadDriver', () => {
    it('should load and cache a driver package', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadedDriver: LoadedDriver = { createDriver: mockCreateDriver }
      const mockLoadDriver = jest.fn<typeof loadDriver>().mockResolvedValue(mockLoadedDriver)

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      const driver = await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')

      expect(driver).toBe(mockDriver)
      expect(mockCreateDriver).toHaveBeenCalled()
      expect(mockLoadDriver).toHaveBeenCalledWith({ driverPackage: 'ya-modbus-driver-test' })
    })

    it('should accept scoped driver package names', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadedDriver: LoadedDriver = { createDriver: mockCreateDriver }
      const mockLoadDriver = jest.fn<typeof loadDriver>().mockResolvedValue(mockLoadedDriver)

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'tcp',
        host: 'localhost',
        port: 502,
        slaveId: 1,
      }

      const driver = await loader.loadDriver('@ya-modbus/driver-test', connection, 'device1')

      expect(driver).toBe(mockDriver)
      expect(mockLoadDriver).toHaveBeenCalledWith({ driverPackage: '@ya-modbus/driver-test' })
    })

    it('should accept scoped third-party driver package names', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadedDriver: LoadedDriver = { createDriver: mockCreateDriver }
      const mockLoadDriver = jest.fn<typeof loadDriver>().mockResolvedValue(mockLoadedDriver)

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'tcp',
        host: 'localhost',
        port: 502,
        slaveId: 1,
      }

      const driver = await loader.loadDriver('@org/ya-modbus-driver-solar', connection, 'device1')

      expect(driver).toBe(mockDriver)
      expect(mockLoadDriver).toHaveBeenCalledWith({ driverPackage: '@org/ya-modbus-driver-solar' })
    })

    it('should create different instances for different devices', async () => {
      const mockDriver1: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockDriver2: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValueOnce(mockDriver1)
        .mockResolvedValueOnce(mockDriver2)

      const mockLoadedDriver: LoadedDriver = { createDriver: mockCreateDriver }
      const mockLoadDriver = jest.fn<typeof loadDriver>().mockResolvedValue(mockLoadedDriver)

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      const driver1 = await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')
      const driver2 = await loader.loadDriver('ya-modbus-driver-test', connection, 'device2')

      expect(driver1).not.toBe(driver2) // Different instances
      expect(mockCreateDriver).toHaveBeenCalledTimes(2) // Called for each device
      expect(mockLoadDriver).toHaveBeenCalledTimes(2) // Package loaded for each device (caching is in driver-loader package)
    })

    it('should throw error if driver package not found', async () => {
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockRejectedValue(new Error('Driver package not found: ya-modbus-driver-nonexistent'))
      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'tcp',
        host: 'localhost',
        slaveId: 1,
      }

      await expect(loader.loadDriver('ya-modbus-driver-nonexistent', connection)).rejects.toThrow(
        'Driver package not found'
      )
    })

    it('should throw error if driver does not export createDriver', async () => {
      const mockLoadedDriver = { createDriver: undefined as unknown as CreateDriverFunction }
      const mockLoadDriver = jest.fn<typeof loadDriver>().mockResolvedValue(mockLoadedDriver)
      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await expect(loader.loadDriver('ya-modbus-driver-invalid', connection)).rejects.toThrow()
    })

    it('should call initialize method if driver provides it', async () => {
      const mockInitialize = jest
        .fn<NonNullable<DeviceDriver['initialize']>>()
        .mockResolvedValue(undefined)
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
        initialize: mockInitialize,
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')

      expect(mockInitialize).toHaveBeenCalled()
    })

    it('should handle TCP connections', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'tcp',
        host: '192.168.1.100',
        port: 502,
        slaveId: 1,
      }

      const driver = await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')

      expect(driver).toBe(mockDriver)
      expect(mockCreateDriver).toHaveBeenCalledWith(
        expect.objectContaining({
          slaveId: 1,
          transport: expect.any(Object),
        })
      )
    })

    it('should handle non-Error exceptions during driver loading', async () => {
      const mockLoadDriver = jest.fn<typeof loadDriver>().mockRejectedValue('String error')
      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await expect(loader.loadDriver('ya-modbus-driver-bad', connection)).rejects.toEqual(
        'String error'
      )
    })

    it.each([
      ['a scoped package that is not a driver', '@org/not-a-driver'],
      ['an empty name after the monorepo prefix', '@ya-modbus/driver-'],
      ['a parent directory path', '../../malicious-code'],
      ['traversal with backslashes', 'ya-modbus-driver-test\\..\\evil'],
      ['a file: specifier', 'file:../x'],
    ])('should reject %s without loading anything', async (_description, packageName) => {
      const mockLoadDriver = jest.fn<typeof loadDriver>()
      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await expect(loader.loadDriver(packageName, connection)).rejects.toThrow(
        'must be a short name such as xymd1, or @ya-modbus/driver-<name>'
      )
      expect(mockLoadDriver).not.toHaveBeenCalled()
    })

    it.each<DeviceConnection>([
      { type: 'rtu', port: '/dev/ttyUSB0', baudRate: 9600, slaveId: 1, attempts: 1, retryDelay: 0 },
      { type: 'tcp', host: 'localhost', slaveId: 1, attempts: 1, retryDelay: 0 },
    ])(
      'should pass attempts and retryDelay of a $type connection to the transport',
      async (connection) => {
        const mockDriver: DeviceDriver = {
          name: 'test-device',
          manufacturer: 'Test Manufacturer',
          model: 'TEST-001',
          dataPoints: [],
          readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
          writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
          readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
        }
        const transportManager = createMockTransportManager()
        const loader = new DriverLoader(
          jest.fn<typeof loadDriver>().mockResolvedValue({
            createDriver: jest.fn<CreateDriverFunction>().mockResolvedValue(mockDriver),
          }),
          transportManager
        )
        jest.spyOn(console, 'info').mockImplementation(() => undefined)

        await loader.loadDriver('ya-modbus-driver-test', connection, 'meter')

        expect(transportManager.getTransport).toHaveBeenCalledWith(
          expect.objectContaining({ maxRetries: 1, retryDelay: 0 })
        )
      }
    )

    describe('with a short driver name', () => {
      const connection: DeviceConnection = {
        type: 'tcp',
        host: 'localhost',
        port: 502,
        slaveId: 1,
      }
      const mockDriver = { dataPoints: [] } as unknown as DeviceDriver
      const loadedDriver: LoadedDriver = {
        createDriver: jest.fn<CreateDriverFunction>().mockResolvedValue(mockDriver),
      }
      const notFound = (name: string): DriverNotFoundError =>
        new DriverNotFoundError(`Driver package not found: ${name}`, name)

      it('should load @ya-modbus/driver-<name> and log it', async () => {
        const mockLoadDriver = jest.fn<typeof loadDriver>().mockResolvedValue(loadedDriver)
        const log = jest.spyOn(console, 'info').mockImplementation(() => {})
        const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

        await expect(loader.loadDriver('xymd1', connection, 'device1')).resolves.toBe(mockDriver)

        expect(mockLoadDriver.mock.calls).toEqual([[{ driverPackage: '@ya-modbus/driver-xymd1' }]])
        expect(log).toHaveBeenCalledWith('Device device1 uses driver @ya-modbus/driver-xymd1')
        log.mockRestore()
      })

      it('should load ya-modbus-driver-<name> when the scoped package is not installed', async () => {
        const mockLoadDriver = jest
          .fn<typeof loadDriver>()
          .mockRejectedValueOnce(notFound('@ya-modbus/driver-test'))
          .mockResolvedValueOnce(loadedDriver)
        const log = jest.spyOn(console, 'info').mockImplementation(() => {})
        const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

        await loader.loadDriver('test', connection, 'device1')

        expect(mockLoadDriver.mock.calls).toEqual([
          [{ driverPackage: '@ya-modbus/driver-test' }],
          [{ driverPackage: 'ya-modbus-driver-test' }],
        ])
        expect(log).toHaveBeenCalledWith('Device device1 uses driver ya-modbus-driver-test')
        log.mockRestore()
      })

      it('should name both packages, and never try the bare name, when none is installed', async () => {
        const mockLoadDriver = jest
          .fn<typeof loadDriver>()
          .mockImplementation((options) => Promise.reject(notFound(options?.driverPackage ?? '')))
        const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

        await expect(loader.loadDriver('test', connection)).rejects.toThrow(
          'Driver "test" not found: none of @ya-modbus/driver-test, ya-modbus-driver-test is installed'
        )
        expect(mockLoadDriver).toHaveBeenCalledTimes(2)
      })

      it('should not try the next package when an installed one fails to load', async () => {
        const broken = new DriverNotFoundError('Failed to load', '@ya-modbus/driver-test', {
          cause: new Error('syntax error'),
        })
        const mockLoadDriver = jest.fn<typeof loadDriver>().mockRejectedValue(broken)
        const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

        await expect(loader.loadDriver('test', connection)).rejects.toBe(broken)
        expect(mockLoadDriver).toHaveBeenCalledTimes(1)
      })
    })

    it('should not cache driver if deviceId is not provided', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      const driver = await loader.loadDriver('ya-modbus-driver-test', connection)

      expect(driver).toBe(mockDriver)
      expect(loader.getDriver('device1')).toBeUndefined()
    })

    it('should propagate errors when driver creation fails', async () => {
      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockRejectedValue(new Error('Driver creation failed'))
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const transportManager = createMockTransportManager()
      const loader = new DriverLoader(mockLoadDriver, transportManager)

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await expect(
        loader.loadDriver('ya-modbus-driver-test', connection, 'device1')
      ).rejects.toThrow('Driver creation failed')

      // The device is not added, so its port closes unless other devices use it
      const result = transportManager.getTransport.mock.results[0]
      if (result?.type !== 'return') throw new Error('Expected a transport')
      const transport = await result.value
      expect(transportManager.releaseTransport).toHaveBeenCalledWith(transport)
    })

    it('should propagate errors when driver initialization fails', async () => {
      const mockInitialize = jest
        .fn<NonNullable<DeviceDriver['initialize']>>()
        .mockRejectedValue(new Error('Initialization failed'))
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
        initialize: mockInitialize,
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const transportManager = createMockTransportManager()
      const loader = new DriverLoader(mockLoadDriver, transportManager)

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await expect(
        loader.loadDriver('ya-modbus-driver-test', connection, 'device1')
      ).rejects.toThrow('Initialization failed')

      // The device is not added, so its port closes unless other devices use it
      const result = transportManager.getTransport.mock.results[0]
      if (result?.type !== 'return') throw new Error('Expected a transport')
      const transport = await result.value
      expect(transportManager.releaseTransport).toHaveBeenCalledWith(transport)
    })
  })

  describe('unloadDriver', () => {
    it('should call destroy on driver if it exists', async () => {
      const mockDestroy = jest
        .fn<NonNullable<DeviceDriver['destroy']>>()
        .mockResolvedValue(undefined)
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
        destroy: mockDestroy,
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')
      // Also when a second call comes before the first one is done
      await Promise.all([loader.unloadDriver('device1'), loader.unloadDriver('device1')])

      expect(mockDestroy).toHaveBeenCalledTimes(1)
    })

    it('should not throw if driver has no destroy method', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')

      await expect(loader.unloadDriver('device1')).resolves.not.toThrow()
    })

    it('should not throw if device not found', async () => {
      const loader = new DriverLoader()

      await expect(loader.unloadDriver('nonexistent')).resolves.not.toThrow()
    })

    it('should remove driver and release its transport', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const transportManager = createMockTransportManager()
      const loader = new DriverLoader(mockLoadDriver, transportManager)

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')
      expect(transportManager.releaseTransport).not.toHaveBeenCalled()
      await loader.unloadDriver('device1')

      expect(loader.getDriver('device1')).toBeUndefined()
      // TransportManager closes the shared connection when no other device uses it
      const result = transportManager.getTransport.mock.results[0]
      if (result?.type !== 'return') throw new Error('Expected a transport')
      const transport = await result.value
      expect(transportManager.releaseTransport).toHaveBeenCalledTimes(1)
      expect(transportManager.releaseTransport).toHaveBeenCalledWith(transport)

      // A second unload has nothing to release
      await loader.unloadDriver('device1')
      expect(transportManager.releaseTransport).toHaveBeenCalledTimes(1)
    })

    it('should handle driver without destroy method on unload', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
        // No destroy method
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')
      await expect(loader.unloadDriver('device1')).resolves.not.toThrow()
      expect(loader.getDriver('device1')).toBeUndefined()
    })

    it('should propagate driver destroy errors but still remove driver and release its transport', async () => {
      const mockDestroy = jest
        .fn<NonNullable<DeviceDriver['destroy']>>()
        .mockRejectedValue(new Error('Destroy failed'))
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
        destroy: mockDestroy,
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const transportManager = createMockTransportManager()
      const loader = new DriverLoader(mockLoadDriver, transportManager)

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')

      await expect(loader.unloadDriver('device1')).rejects.toThrow('Destroy failed')
      expect(loader.getDriver('device1')).toBeUndefined()
      const result = transportManager.getTransport.mock.results[0]
      if (result?.type !== 'return') throw new Error('Expected a transport')
      const transport = await result.value
      expect(transportManager.releaseTransport).toHaveBeenCalledWith(transport)
    })
  })

  // Note: Factory reference counting tests were removed as that responsibility
  // has been moved to the @ya-modbus/driver-loader package

  describe('getDriver', () => {
    it('should return driver instance if loaded', async () => {
      const mockDriver: DeviceDriver = {
        name: 'test-device',
        manufacturer: 'Test Manufacturer',
        model: 'TEST-001',
        dataPoints: [],
        readDataPoint: jest.fn<DeviceDriver['readDataPoint']>(),
        writeDataPoint: jest.fn<DeviceDriver['writeDataPoint']>(),
        readDataPoints: jest.fn<DeviceDriver['readDataPoints']>(),
      }

      const mockCreateDriver: CreateDriverFunction = jest
        .fn<CreateDriverFunction>()
        .mockResolvedValue(mockDriver)
      const mockLoadDriver = jest
        .fn<typeof loadDriver>()
        .mockResolvedValue({ createDriver: mockCreateDriver })

      const loader = new DriverLoader(mockLoadDriver, createMockTransportManager())

      const connection: DeviceConnection = {
        type: 'rtu',
        port: '/dev/ttyUSB0',
        baudRate: 9600,
        slaveId: 1,
        parity: 'none',
        dataBits: 8,
        stopBits: 1,
      }

      await loader.loadDriver('ya-modbus-driver-test', connection, 'device1')

      const driver = loader.getDriver('device1')
      expect(driver).toBe(mockDriver)
    })

    it('should return undefined if driver not loaded', () => {
      const loader = new DriverLoader()
      const driver = loader.getDriver('nonexistent')
      expect(driver).toBeUndefined()
    })
  })

  describe('closeAllTransports', () => {
    it('should close all transports via TransportManager', async () => {
      const mockCloseAll = jest.fn<TransportManager['closeAll']>().mockResolvedValue(undefined)
      const mockTransportManager = {
        getTransport: jest
          .fn<TransportManager['getTransport']>()
          .mockResolvedValue(createMockTransport()),
        getStats: jest
          .fn()
          .mockReturnValue({ totalTransports: 0, rtuTransports: 0, tcpTransports: 0 }),
        closeAll: mockCloseAll,
      } as unknown as jest.Mocked<TransportManager>

      const loader = new DriverLoader(undefined, mockTransportManager)

      await loader.closeAllTransports()

      expect(mockCloseAll).toHaveBeenCalledTimes(1)
    })
  })
})
