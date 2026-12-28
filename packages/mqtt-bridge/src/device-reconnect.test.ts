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
  const releaseOld = jest.fn()
  const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }
  const driver = createMockDriver()

  const create = (): ReturnType<typeof createDeviceReconnect> =>
    createDeviceReconnect({
      driverLoader: { unloadDriver, loadDriver } as unknown as DriverLoader,
      pollingScheduler: {
        unscheduleDevice: jest.fn(),
        scheduleDevice,
        whenIdle: () => Promise.resolve(),
      } as unknown as PollingScheduler,
      knownPorts: {
        set: () => restorePorts,
        hold: () => releaseOld,
        others: () => [],
        remove: jest.fn(),
        reset: jest.fn(),
      },
      logger,
    })

  beforeEach(() => {
    jest.resetAllMocks()
    loadDriver.mockResolvedValue(driver)
  })

  test('refuses a device that was removed', async () => {
    const device = { config, connection: config.connection }
    await expect(create().move(device, connection('new'), jest.fn())).rejects.toThrow(
      'Device meter1 was removed'
    )
    expect(unloadDriver).not.toHaveBeenCalled()
  })

  test.each([new Error('no answer'), 'no answer'])(
    'moves the device also when its old driver fails to unload with %p',
    async (error) => {
      unloadDriver.mockRejectedValueOnce(error)
      const devices = create()
      devices.add(config, config.connection)

      await devices.move(devices.getDevice('meter1')!, connection('new'), jest.fn())

      expect(logger.warn).toHaveBeenCalledWith(
        'Driver of device meter1 failed to unload: no answer'
      )
      expect(scheduleDevice.mock.calls).toEqual([
        ['meter1', config, driver, { connection: connection('new'), before: [] }],
      ])
      expect(restorePorts).not.toHaveBeenCalled()
      expect(releaseOld).toHaveBeenCalledTimes(1)
    }
  )

  test('goes back to the connection of the last move that worked', async () => {
    const devices = create()
    devices.add(config, config.connection)
    const device = devices.getDevice('meter1')!
    await devices.move(device, connection('second'), jest.fn())
    loadDriver.mockRejectedValueOnce(new Error('broken'))

    await expect(devices.move(device, connection('third'), jest.fn())).rejects.toThrow('broken')

    expect(scheduleDevice).toHaveBeenLastCalledWith('meter1', config, driver, {
      connection: connection('second'),
      before: [],
    })
    expect(restorePorts).toHaveBeenCalledTimes(1)
  })
})
