import type { DriverLoader } from './driver-loader.js'
import { connectionKey } from './poll-lines.js'
import type { PollingScheduler } from './polling-scheduler.js'
import type { DeviceConfig, DeviceConnection, Logger } from './types.js'
import type { createKnownPorts } from './usb-ports.js'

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
  getDevice: (deviceId: string) => ReadyDevice | undefined
  /**
   * The connection with a poll order that fits the other devices on its line. The config is
   * checked for this, but a selected adapter can bring devices of two lines together.
   */
  fitPollOrder: (config: DeviceConfig, connection: DeviceConnection) => DeviceConnection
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
    pollingScheduler.unscheduleDevice(deviceId)
    try {
      await driverLoader.unloadDriver(deviceId)
    } catch (error) {
      // The driver is not used any more, and its connection is released
      logger.warn(`Driver of device ${deviceId} failed to unload: ${reasonOf(error)}`)
    }
  }

  const fitPollOrder = (config: DeviceConfig, connection: DeviceConnection): DeviceConnection => {
    const pollOrder = pollingScheduler.pollOrderOn(connection)
    if (!pollOrder || pollOrder === (connection.pollOrder ?? 'arrival')) return connection
    const line = connectionKey(connection)
    const hasSelection =
      connection !== config.connection ||
      [...devices.values()].some(
        (other) =>
          other.connection !== other.config.connection && connectionKey(other.connection) === line
      )
    // Without a selection the config is wrong, and scheduleDevice() refuses it
    if (!hasSelection) return connection
    logger.warn(
      `Device ${config.deviceId} uses pollOrder '${pollOrder}', as the other devices on ${line}`
    )
    return { ...connection, pollOrder }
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
    pollingScheduler.scheduleDevice(
      deviceId,
      { ...config, connection: fitPollOrder(config, connection) },
      driver,
      ids.slice(ids.indexOf(deviceId) + 1)
    )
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
    fitPollOrder,
    async move(device, connection, finish) {
      checkCurrent(device)
      const { deviceId } = device.config

      const restorePorts = knownPorts.set(deviceId, connection)
      await unload(deviceId)
      try {
        await load(device, connection, finish)
        device.connection = connection
      } catch (error) {
        checkCurrent(device)
        restorePorts()
        await unload(deviceId)
        try {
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
      }
    },
  }
}
