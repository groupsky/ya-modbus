import type { DriverLoader } from './driver-loader.js'
import type { PollingScheduler } from './polling-scheduler.js'
import { toError } from './to-error.js'
import type { DeviceConfig, DeviceConnection, Logger } from './types.js'
import { usbPortOf, type createKnownPorts } from './usb-ports.js'

interface DeviceReconnectOptions {
  driverLoader: DriverLoader
  pollingScheduler: PollingScheduler
  knownPorts: ReturnType<typeof createKnownPorts>
  logger: Logger
}

/** A device that is ready. An ID that is removed and added again gets a new one. */
export interface ReadyDevice {
  config: DeviceConfig
  /** The connection in use: the one in the config, or one with a selected adapter */
  connection: DeviceConnection
}

const reasonOf = (error: unknown): string => toError(error).message

/**
 * Moves a device to another connection while the bridge runs, with a new instance of its driver:
 * what a driver remembers can belong to the device on the old bus.
 *
 * `add` is called when a device is ready, and `remove` before it is unloaded. A move that runs at
 * that time ends without touching the device again.
 */
export function createDeviceReconnect({
  driverLoader,
  pollingScheduler,
  knownPorts,
  logger,
}: DeviceReconnectOptions): {
  add: (config: DeviceConfig, connection: DeviceConnection) => void
  /** Without an ID, removes all devices */
  remove: (deviceId?: string) => void
  getDevice: (deviceId: string) => ReadyDevice | undefined
  /**
   * Calls `finish` when the driver is loaded. On failure, also of `finish`, the device goes back
   * to its old connection, and the promise rejects.
   */
  move: (device: ReadyDevice, connection: DeviceConnection, finish: () => void) => Promise<void>
} {
  const devices = new Map<string, ReadyDevice>()

  const checkCurrent = (device: ReadyDevice): void => {
    const { deviceId } = device.config
    if (devices.get(deviceId) !== device) {
      throw new Error(`Device ${deviceId} was removed while its adapter changed`)
    }
  }

  const unload = async (deviceId: string): Promise<void> => {
    try {
      await driverLoader.unloadDriver(deviceId)
    } catch (error) {
      // The driver is not used any more, and its connection is released
      logger.warn(`Driver of device ${deviceId} failed to unload: ${reasonOf(error)}`)
    }
  }

  const load = async (
    device: ReadyDevice,
    connection: DeviceConnection,
    finish?: () => void
  ): Promise<void> => {
    checkCurrent(device)
    const { config } = device
    const { deviceId } = config
    const driver = await driverLoader.loadDriver(config.driver, connection, deviceId, config.device)
    checkCurrent(device)
    finish?.()
    // With a fixed poll order the devices take turns in the order they were added
    const ids = [...devices.keys()]
    const before = ids.slice(ids.indexOf(deviceId) + 1)
    pollingScheduler.scheduleDevice(deviceId, config, driver, { connection, before })
  }

  return {
    add(config, connection) {
      devices.set(config.deviceId, { config, connection })
    },
    remove(deviceId) {
      if (deviceId === undefined) devices.clear()
      else devices.delete(deviceId)
    },
    getDevice: (deviceId) => devices.get(deviceId),
    async move(device, connection, finish) {
      checkCurrent(device)
      const { deviceId } = device.config
      pollingScheduler.unscheduleDevice(deviceId)
      // A write of several data points must end before the port closes, also when the new adapter
      // is the one in use
      await pollingScheduler.whenIdle(device.connection)
      // The ID can belong to another device now
      checkCurrent(device)

      // Another device must not open the old adapter before the move worked. Without a location
      // the new port can be the same adapter, and then this would block the device itself.
      const oldPort = usbPortOf(device.connection)
      const releaseOld =
        oldPort && usbPortOf(connection)?.usb.location ? knownPorts.hold(oldPort) : undefined
      const restorePorts = knownPorts.set(deviceId, connection)
      try {
        await unload(deviceId)
        await load(device, connection, finish)
        device.connection = connection
      } catch (error) {
        checkCurrent(device)
        restorePorts()
        try {
          await unload(deviceId)
          await load(device, device.connection)
        } catch (restoreError) {
          checkCurrent(device)
          throw new Error(
            `${reasonOf(error)}. The device is not polled now, because it could not go back to ` +
              `its old adapter: ${reasonOf(restoreError)}`,
            { cause: restoreError }
          )
        }
        throw error
      } finally {
        releaseOld?.()
      }
    },
  }
}
