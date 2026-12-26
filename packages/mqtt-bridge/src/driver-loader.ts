import {
  applyDriverDefaults,
  getEffectiveDriverMetadata,
  DriverNotFoundError,
  loadDriver as loadDriverPackage,
  ValidationError,
  validateSerialOptions,
  type LoadedDriver,
} from '@ya-modbus/driver-loader'
import type { DeviceDriver, Transport } from '@ya-modbus/driver-types'
import {
  describeSerialPort,
  TransportManager,
  type ModbusError,
  type PortResolution,
  type RetryLogger,
  type RTUConfig,
  type SerialPortInfo,
  type TransportConfig,
  type UsbSerialPort,
} from '@ya-modbus/transport'

import { DRIVER_NAME_RULE, getDriverPackageCandidates } from './driver-name.js'
import { readOnlyTransport } from './read-only-transport.js'
import type { DeviceConfig, DeviceConnection, Logger, RTUConnection } from './types.js'

/** Loads a driver package by name; the default is `loadDriver` from `@ya-modbus/driver-loader`. Tests pass a fake. */
type LoadDriverFunction = typeof loadDriverPackage

/**
 * Load the first package that is installed for a driver name (see getDriverPackageCandidates)
 *
 * @returns The loaded driver and the name of its package
 * @throws ValidationError if the name is not allowed, or DriverNotFoundError if no package is
 *   installed. A package that is installed but fails to load throws its own error.
 */
async function loadDriverByName(
  name: string,
  loadDriverFn: LoadDriverFunction
): Promise<{ loadedDriver: LoadedDriver; packageName: string }> {
  // Security validation: the name becomes an import specifier, so only npm package names
  // of the allowed driver forms pass (never paths)
  const candidates = getDriverPackageCandidates(name)
  const [first] = candidates
  if (first === undefined) {
    throw new ValidationError(
      `Invalid driver name ${JSON.stringify(name)}: must be ${DRIVER_NAME_RULE}`,
      'driverPackage'
    )
  }

  for (const packageName of candidates) {
    try {
      return { loadedDriver: await loadDriverFn({ driverPackage: packageName }), packageName }
    } catch (error) {
      // Try the next form only when this package is not installed at all
      if (!(error instanceof DriverNotFoundError) || error.cause !== undefined) throw error
      if (candidates.length === 1) throw error
    }
  }

  throw new DriverNotFoundError(
    `Driver ${JSON.stringify(name)} not found: none of ${candidates.join(', ')} is installed`,
    first
  )
}

/**
 * Pause in ms before a request to a device after a request to another device on its port. Some
 * meters do not answer a request that comes sooner (DDS519MR: 50 ms fails, 100 ms works).
 */
const DEFAULT_INTER_DEVICE_DELAY_MS = 150

/**
 * Log of requests that the transport sends again, with YA_MODBUS_DEBUG=1. Without it, a request
 * that works on a later try is not seen, even when every try waits for the timeout.
 */
function retryLogger(logger: Logger, device: string, slaveId: number): RetryLogger | undefined {
  if (process.env['YA_MODBUS_DEBUG'] !== '1') return undefined
  return (attempt, error, request) => {
    logger.warn(
      `Device ${device}: request failed (try ${attempt}), sending it again: ${error.message} ` +
        `(slave ${slaveId}, ${request})`
    )
  }
}

/**
 * The driver with the defaults and supported settings of the selected model (the `device` key of
 * the device config). Without a key, the driver as it is.
 *
 * @throws Error if the key is not in the driver's DEVICES, or the driver has no DEVICES
 */
function selectModel(
  loadedDriver: LoadedDriver,
  packageName: string,
  model: string | undefined
): LoadedDriver {
  if (model === undefined) return loadedDriver
  if (!loadedDriver.devices) {
    throw new Error(
      `Unknown device "${model}": ${packageName} supports one model only (it has no DEVICES). ` +
        'Remove "device" from the device config'
    )
  }
  const validDevices = Object.keys(loadedDriver.devices)
  if (!validDevices.includes(model)) {
    throw new Error(
      `Unknown device "${model}" for ${packageName}. Valid devices: ${validDevices.join(', ')}`
    )
  }
  return getEffectiveDriverMetadata(loadedDriver, model)
}

/**
 * Transport config of an RTU connection. Serial settings that are not set come from the driver's
 * DEFAULT_CONFIG. A driver without one gets 8 data bits, no parity and 1 stop bit, and needs
 * `baudRate`. The final settings are checked against the driver's SUPPORTED_CONFIG.
 *
 * @throws ValidationError if the driver does not support a setting
 */
function toRTUConfig(
  connection: RTUConnection,
  driver: LoadedDriver,
  packageName: string
): RTUConfig {
  const merged = applyDriverDefaults(connection, driver)

  if (merged.baudRate === undefined) {
    throw new Error(`baudRate is required: ${packageName} has no DEFAULT_CONFIG`)
  }

  const config: RTUConfig = {
    port: merged.port,
    baudRate: merged.baudRate,
    dataBits: merged.dataBits ?? 8,
    parity: merged.parity ?? 'none',
    stopBits: merged.stopBits ?? 1,
    slaveId: merged.slaveId,
    timeout: merged.timeout,
    maxRetries: connection.attempts,
    retryDelay: connection.retryDelay,
    interDeviceDelay: merged.interDeviceDelay ?? DEFAULT_INTER_DEVICE_DELAY_MS,
  }
  validateSerialOptions(config, driver)

  return config
}

/**
 * Check a device as DriverLoader.loadDriver() does, but without opening a port or creating the
 * driver: the driver name, that its package loads, the device key, and the serial settings
 * against the driver.
 *
 * @throws Error if the name is not a driver name, the package does not load, the device key is
 *   not one of the driver's DEVICES, or the
 *   driver does not support a serial setting or the slave ID
 */
export async function checkDriver(
  device: Pick<DeviceConfig, 'driver' | 'connection' | 'device'>,
  loadDriverFn: LoadDriverFunction = loadDriverPackage
): Promise<void> {
  const loaded = await loadDriverByName(device.driver, loadDriverFn)
  const loadedDriver = selectModel(loaded.loadedDriver, loaded.packageName, device.device)
  if (device.connection.type === 'rtu') {
    toRTUConfig(device.connection, loadedDriver, loaded.packageName)
  }
}

/**
 * Manages dynamic loading and lifecycle of device drivers
 * Uses TransportManager to pool RTU transports and prevent bus collisions
 *
 * A port that cannot be opened (for example a USB adapter that is not plugged in) does not
 * stop a driver from loading, unless the driver uses the port while it loads. The connection
 * starts lost, and a later poll opens the port (see getConnectionError).
 *
 * A device that is unloaded releases its transport, so the port closes when no other device
 * uses it.
 */
export class DriverLoader {
  private readonly driverInstances = new Map<string, DeviceDriver>()
  private readonly devicePackages = new Map<string, string>()
  private readonly deviceTransports = new Map<string, Transport>()
  private readonly deviceTransportConfigs = new Map<string, TransportConfig>()
  private readonly unloads = new Map<string, Promise<void>>()
  // Loads that are not finished, by device ID; unloadDriver() marks them removed
  private readonly loads = new Map<
    string,
    { state: { removed: boolean }; done: Promise<unknown> }
  >()
  // Reads of readOnce() that are not finished, by device ID
  private readonly singleReads = new Map<string, { cancel: () => Promise<void> }>()
  private readonly loadDriverFn: LoadDriverFunction
  private readonly transportManager: TransportManager
  private readonly onCloseError = (error: unknown): void =>
    this.logger.error('Error closing connection:', error)

  constructor(
    loadDriverFn?: LoadDriverFunction,
    transportManager?: TransportManager,
    private readonly logger: Logger = console
  ) {
    this.loadDriverFn = loadDriverFn ?? loadDriverPackage
    this.transportManager =
      transportManager ?? new TransportManager({ startLost: true, onCloseError: this.onCloseError })
  }

  /**
   * Load a driver package and create an instance for a device
   *
   * @param driverName - Short driver name (e.g., 'xymd1', which loads '@ya-modbus/driver-xymd1',
   *   else 'ya-modbus-driver-xymd1') or npm package name (e.g., '@ya-modbus/driver-xymd1',
   *   'ya-modbus-driver-test' or '@org/ya-modbus-driver-test'). The package that a short name
   *   loads is logged.
   * @param connection - Device connection configuration. Serial settings that it does not set
   *   come from the driver (see toRTUConfig). The settings used are logged.
   * @param deviceId - Unique device identifier for tracking the instance. Without it,
   *   unloadDriver() cannot release the transport, and its port stays open until
   *   closeAllTransports().
   * @param model - Key of the model in the driver's DEVICES (the `device` field of the device
   *   config). Its defaults and supported settings are used, and it is passed to createDriver.
   * @returns Driver instance
   * @throws ValidationError if the name is not allowed, or the driver does not support a serial
   *   setting or the slave ID
   * @throws Error if the model is not one of the driver's DEVICES
   * @throws DriverNotFoundError if no package of the name is installed
   * @throws Error if unloadDriver() is called for the device while it loads. The transport of
   *   the load is released.
   */
  async loadDriver(
    driverName: string,
    connection: DeviceConnection,
    deviceId?: string,
    model?: string
  ): Promise<DeviceDriver> {
    if (deviceId === undefined) return this.createInstance(driverName, connection, deviceId, model)
    const state = { removed: false }
    const instance = this.createInstance(driverName, connection, deviceId, model, state)
    const load = { state, done: instance.catch(() => undefined) }
    this.loads.set(deviceId, load)
    try {
      return await instance
    } finally {
      if (this.loads.get(deviceId) === load) this.loads.delete(deviceId)
    }
  }

  private async createInstance(
    driverName: string,
    connection: DeviceConnection,
    deviceId: string | undefined,
    model: string | undefined,
    load?: { removed: boolean }
  ): Promise<DeviceDriver> {
    const loaded = await loadDriverByName(driverName, this.loadDriverFn)
    const { packageName } = loaded
    const loadedDriver = selectModel(loaded.loadedDriver, packageName, model)

    const device = deviceId ?? packageName
    if (packageName !== driverName) this.logger.info(`Device ${device} uses driver ${packageName}`)
    let config: TransportConfig
    if (connection.type === 'rtu') {
      config = {
        ...toRTUConfig(connection, loadedDriver, packageName),
        logger: retryLogger(this.logger, device, connection.slaveId),
      }
      this.logger.info(
        `Device ${device} uses ${describeSerialPort(connection.port)}: baud rate ${config.baudRate}, ` +
          `data bits ${config.dataBits}, parity ${config.parity}, stop bits ${config.stopBits}, ` +
          `inter-device delay ${config.interDeviceDelay} ms`
      )
    } else {
      config = {
        host: connection.host,
        port: connection.port,
        slaveId: connection.slaveId,
        timeout: connection.timeout,
        maxRetries: connection.attempts,
        retryDelay: connection.retryDelay,
        logger: retryLogger(this.logger, device, connection.slaveId),
      }
    }

    // Get transport from manager (shared for RTU, unique for TCP)
    const transport = await this.transportManager.getTransport(config)

    let driver: DeviceDriver
    try {
      // Create driver instance
      driver = await loadedDriver.createDriver({
        transport,
        slaveId: connection.slaveId,
        ...(model !== undefined ? { device: model } : {}),
      })

      // Call initialize if available
      if (driver.initialize) {
        await driver.initialize()
      }
    } catch (error) {
      // The port closes unless other devices use it
      await this.transportManager.releaseTransport(transport)
      throw error
    }

    if (load?.removed) {
      try {
        await driver.destroy?.()
      } finally {
        await this.transportManager.releaseTransport(transport)
      }
      throw new Error(`Device ${deviceId} was removed while its driver was loading`)
    }

    // Cache instance if deviceId provided
    if (deviceId) {
      this.driverInstances.set(deviceId, driver)
      this.devicePackages.set(deviceId, packageName)
      this.deviceTransports.set(deviceId, transport)
      this.deviceTransportConfigs.set(deviceId, config)
    }

    return driver
  }

  /**
   * Read a device with a new instance of its driver, on a connection that only this read uses. The
   * driver cannot write. The connection is closed at the end, also when the device is unloaded.
   *
   * @param device - Driver and model, as in loadDriver()
   * @param connection - Serial connection to use instead of the one of the device
   * @param read - Reads with the driver
   * @throws Error of the read, or when the port does not open or the device is unloaded meanwhile
   */
  async readOnce(
    { deviceId, driver: driverName, device: model }: DeviceConfig,
    connection: RTUConnection,
    read: (driver: DeviceDriver) => Promise<void>
  ): Promise<void> {
    const manager = new TransportManager({ onCloseError: this.onCloseError })
    let cancelled = false
    const checkCancelled = (): void => {
      if (cancelled) throw new Error(`Device ${deviceId} was removed while it was read`)
    }

    const run = async (): Promise<void> => {
      const loaded = await loadDriverByName(driverName, this.loadDriverFn)
      const loadedDriver = selectModel(loaded.loadedDriver, loaded.packageName, model)
      checkCancelled()
      const transport = await manager.getTransport({
        ...toRTUConfig(connection, loadedDriver, loaded.packageName),
        logger: retryLogger(this.logger, deviceId, connection.slaveId),
      })
      checkCancelled()
      const driver = await loadedDriver.createDriver({
        transport: readOnlyTransport(transport),
        slaveId: connection.slaveId,
        ...(model !== undefined ? { device: model } : {}),
      })
      try {
        await driver.initialize?.()
        await read(driver)
      } finally {
        try {
          await driver.destroy?.()
        } catch {
          // What the read found is still true
        }
      }
      checkCancelled()
    }

    const done = run().finally(() => manager.closeAll())
    const singleRead = {
      cancel: async () => {
        cancelled = true
        // Requests that run now reject
        await manager.closeAll()
        await done.catch(() => undefined)
      },
    }
    this.singleReads.set(deviceId, singleRead)
    try {
      await done
    } finally {
      this.singleReads.delete(deviceId)
    }
  }

  /**
   * Unload a driver instance and release its transport. The port closes when no other device
   * uses it. A driver that is still loading is stopped: this waits until its load ends and
   * releases its transport, and the load fails.
   *
   * @param deviceId - Device identifier
   */
  unloadDriver(deviceId: string): Promise<void> {
    // A driver is destroyed once, also when its device is removed while it is unloaded
    const running = this.unloads.get(deviceId)
    if (running) return running
    const unload = this.unloadOnce(deviceId).finally(() => this.unloads.delete(deviceId))
    this.unloads.set(deviceId, unload)
    return unload
  }

  private async unloadOnce(deviceId: string): Promise<void> {
    await this.singleReads.get(deviceId)?.cancel()

    const load = this.loads.get(deviceId)
    if (load) {
      load.state.removed = true
      await load.done
    }

    const driver = this.driverInstances.get(deviceId)
    const transport = this.deviceTransports.get(deviceId)

    try {
      if (driver?.destroy) {
        await driver.destroy()
      }
    } finally {
      // Always remove from cache and release the transport, even if destroy fails
      this.driverInstances.delete(deviceId)
      this.devicePackages.delete(deviceId)
      this.deviceTransports.delete(deviceId)
      this.deviceTransportConfigs.delete(deviceId)
      if (transport) await this.transportManager.releaseTransport(transport)
    }
  }

  /**
   * Get a loaded driver instance
   *
   * @param deviceId - Device identifier
   * @returns Driver instance or undefined if not loaded
   */
  getDriver(deviceId: string): DeviceDriver | undefined {
    return this.driverInstances.get(deviceId)
  }

  /**
   * Get the error of the connection of a device that is lost, for example because its port could
   * not be opened when the driver was loaded
   *
   * @param deviceId - Device identifier
   * @returns The error that requests on the connection reject with, or undefined while it works
   *   or when the device is not loaded
   */
  getConnectionError(deviceId: string): ModbusError | undefined {
    const config = this.deviceTransportConfigs.get(deviceId)
    return config && this.transportManager.getConnectionError(config)
  }

  /**
   * Get the result of the last search for the USB adapter of a device
   *
   * @param deviceId - Device identifier
   * @returns The adapter or the candidates, or undefined for a device whose `port` is not a USB
   *   identity, or that is not loaded
   */
  getAdapter(deviceId: string): PortResolution | undefined {
    const config = this.deviceTransportConfigs.get(deviceId)
    return config && this.transportManager.getPortResolution(config)
  }

  /** List the serial ports, see TransportManager.listPorts() */
  listPorts(): Promise<SerialPortInfo[]> {
    return this.transportManager.listPorts()
  }

  /** Set the USB identities of all devices, so that no device opens the adapter of another one */
  setKnownPorts(ports: readonly UsbSerialPort[]): void {
    this.transportManager.setKnownPorts(ports)
  }

  /**
   * Close all managed transports
   * Should be called when shutting down the bridge
   */
  async closeAllTransports(): Promise<void> {
    await this.transportManager.closeAll()
  }
}
