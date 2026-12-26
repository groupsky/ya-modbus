import { jest } from '@jest/globals'

import { createDeviceReconnect } from './device-reconnect.js'
import type { DriverLoader } from './driver-loader.js'
import type { PollingScheduler } from './polling-scheduler.js'
import type { DeviceConfig, DeviceConnection } from './types.js'
import { createMockDriver } from './utils/test-utils.js'

const connection = (location: string): DeviceConnection => ({
  type: 'rtu',
  port: { usb: { vendorId: '1a86', productId: '7523', location } },
  slaveId: 1,
})
const config: DeviceConfig = { deviceId: 'meter1', driver: 'test', connection: connection('old') }

describe('createDeviceReconnect', () => {
  const unloadDriver = jest.fn<DriverLoader['unloadDriver']>()
  const loadDriver = jest.fn<DriverLoader['loadDriver']>()
  const scheduleDevice = jest.fn<PollingScheduler['scheduleDevice']>()
  const restorePorts = jest.fn()
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }
  const driver = createMockDriver()

  const create = (): ReturnType<typeof createDeviceReconnect> =>
    createDeviceReconnect({
      driverLoader: { unloadDriver, loadDriver } as unknown as DriverLoader,
      pollingScheduler: {
        unscheduleDevice: jest.fn(),
        scheduleDevice,
      } as unknown as PollingScheduler,
      knownPorts: { set: () => restorePorts, remove: jest.fn(), reset: jest.fn() },
      logger,
    })

  beforeEach(() => {
    jest.resetAllMocks()
    loadDriver.mockResolvedValue(driver)
  })

  test('refuses a device that is not there', async () => {
    await expect(create().move('meter1', connection('new'))).rejects.toThrow(
      'Device meter1 not found'
    )
    expect(unloadDriver).not.toHaveBeenCalled()
  })

  test.each([new Error('no answer'), 'no answer'])(
    'moves the device also when its old driver fails to unload with %p',
    async (error) => {
      unloadDriver.mockRejectedValueOnce(error)
      const devices = create()
      devices.add(config, config.connection)

      await devices.move('meter1', connection('new'))

      expect(logger.warn).toHaveBeenCalledWith(
        'Driver of device meter1 failed to unload: no answer'
      )
      expect(scheduleDevice.mock.calls).toEqual([
        ['meter1', { ...config, connection: connection('new') }, driver],
      ])
      expect(restorePorts).not.toHaveBeenCalled()
    }
  )

  test('goes back to the connection of the last move that worked', async () => {
    const devices = create()
    devices.add(config, config.connection)
    await devices.move('meter1', connection('second'))
    loadDriver.mockRejectedValueOnce(new Error('broken'))

    await expect(devices.move('meter1', connection('third'))).rejects.toThrow('broken')

    expect(scheduleDevice).toHaveBeenLastCalledWith(
      'meter1',
      { ...config, connection: connection('second') },
      driver
    )
    expect(restorePorts).toHaveBeenCalledTimes(1)
  })
})
