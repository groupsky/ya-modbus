import type { DriverLoader } from './driver-loader.js'
import type { PollingScheduler } from './polling-scheduler.js'
import type { DeviceConfig, DeviceConnection, Logger } from './types.js'
import type { createKnownPorts } from './usb-ports.js'

interface DeviceReconnectOptions {
  driverLoader: DriverLoader
  pollingScheduler: PollingScheduler
  knownPorts: ReturnType<typeof createKnownPorts>
  logger: Logger
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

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
  /** The config of a device that is ready */
  getConfig: (deviceId: string) => DeviceConfig | undefined
  /** On failure the device goes back to its old connection, and the promise rejects */
  move: (deviceId: string, connection: DeviceConnection) => Promise<void>
} {
  interface Entry {
    config: DeviceConfig
    connection: DeviceConnection
  }
  const devices = new Map<string, Entry>()

  const checkCurrent = (deviceId: string, entry: Entry): void => {
    if (devices.get(deviceId) !== entry) {
      throw new Error(`Device ${deviceId} was removed while its adapter changed`)
    }
  }

  const unload = async (deviceId: string): Promise<void> => {
    pollingScheduler.unscheduleDevice(deviceId)
    try {
      await driverLoader.unloadDriver(deviceId)
    } catch (error) {
      // The driver is not used any more, and its connection is released
      logger.warn(`Driver of device ${deviceId} failed to unload: ${reasonOf(error)}`)
    }
  }

  const load = async (
    deviceId: string,
    entry: Entry,
    connection: DeviceConnection
  ): Promise<void> => {
    checkCurrent(deviceId, entry)
    const { config } = entry
    const driver = await driverLoader.loadDriver(config.driver, connection, deviceId, config.device)
    checkCurrent(deviceId, entry)
    pollingScheduler.scheduleDevice(deviceId, { ...config, connection }, driver)
  }

  return {
    add(config, connection) {
      devices.set(config.deviceId, { config, connection })
    },
    remove(deviceId) {
      if (deviceId === undefined) devices.clear()
      else devices.delete(deviceId)
    },
    getConfig: (deviceId) => devices.get(deviceId)?.config,
    async move(deviceId, connection) {
      const entry = devices.get(deviceId)
      if (!entry) throw new Error(`Device ${deviceId} not found`)

      const restorePorts = knownPorts.set(deviceId, connection)
      await unload(deviceId)
      try {
        await load(deviceId, entry, connection)
        entry.connection = connection
      } catch (error) {
        checkCurrent(deviceId, entry)
        restorePorts()
        await unload(deviceId)
        try {
          await load(deviceId, entry, entry.connection)
        } catch (restoreError) {
          checkCurrent(deviceId, entry)
          throw new Error(
            `${reasonOf(error)}. The device is not polled now, because it could not go back to ` +
              `its old adapter: ${reasonOf(restoreError)}`,
            { cause: restoreError }
          )
        }
        throw error
      }
    },
  }
}
