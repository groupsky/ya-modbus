import type { Transport } from '@ya-modbus/driver-types'
import { Mutex } from 'async-mutex'
import ModbusRTU from 'modbus-serial'

import { connectRTU, connectTCP, DEFAULT_TIMEOUT_MS } from './client-config.js'
import { ModbusConnection, type OpenClient } from './connection.js'
import type { RTUConfig, TCPConfig, TransportConfig } from './factory.js'
import { LastRequest } from './last-request.js'
import { normalizeModbusError, type ModbusError } from './normalize-error.js'
import { createPortOpener } from './open-serial-port.js'
import { formatSerialSettings, withRequestContext } from './request-context.js'
import {
  describeSerialPort,
  isTakenByOther,
  serialPortKey,
  type PortResolution,
  type UsbSerialPort,
} from './serial-port-resolver.js'
import { listSerialPorts, matchSerialPorts, type SerialPortInfo } from './serial-ports.js'
import { SlaveTransport } from './slave-transport.js'

/**
 * Connection pool entry with shared connection and mutex
 */
interface ConnectionEntry {
  connection: ModbusConnection // Shared modbus-serial client, reopened when lost
  mutex: Mutex // Shared mutex for serializing operations
  lastRequest: LastRequest // Slave and end of the last request, for the pause between devices
  config: TransportConfig
  isRTU: boolean
  transports: Set<Transport> // Transports that use the connection and are not released
}

/**
 * Options for TransportManager
 */
export interface TransportManagerOptions {
  /**
   * Return a transport also when its port cannot be opened (for example a USB serial adapter
   * that is not plugged in). The connection then starts lost: requests reject with a
   * ConnectionLostError, and a request after the reopen delay opens the port (see
   * ModbusConnection). getConnectionError() returns the error.
   *
   * Default: false, getTransport() rejects when the port cannot be opened.
   */
  startLost?: boolean

  /**
   * Called with the error of a port that did not close: when its connection is closed, and also
   * when it is lost or opens again at that moment. closeAll() and releaseTransport() do not
   * reject. A port that is closed already is no error. An error that the callback itself throws is
   * ignored.
   *
   * Default: writes the error to `console.error`.
   */
  onCloseError?: (error: unknown) => void
}

/**
 * Statistics about managed transports
 */
export interface TransportStats {
  totalTransports: number
  rtuTransports: number
  tcpTransports: number
}

/**
 * TransportManager pools modbus-serial clients and provides slave-specific transports.
 *
 * Key behaviors:
 * - Pools modbus-serial clients by physical connection (excluding slave ID)
 * - RTU clients are pooled by bus configuration (port, baud rate, parity, etc.)
 * - TCP clients are pooled by host and port
 * - Returns Transport objects (SlaveTransport wrapped with request details in errors) that set the slave ID before each operation
 * - Multiple devices on the same connection share a single client and mutex
 * - All operations are serialized using async-mutex to prevent race conditions
 * - On a serial port, a request waits `interDeviceDelay` ms (RTU config of its device) after
 *   a request to another slave
 * - A lost connection (USB adapter unplugged, TCP connection closed) drops the client.
 *   The first request after a backoff opens a new client for all devices on the
 *   connection (see ModbusConnection)
 * - A port given by its USB identity is looked up at every open. Devices with the same
 *   identity share a connection. It is not compared with a device path of the same adapter
 * - With the `startLost` option, a port that cannot be opened (USB adapter missing at
 *   start) gives a lost connection instead of an error
 * - A connection stays open while a transport on it is not released. releaseTransport()
 *   closes it when its last transport is released, so the port is free again
 *
 * This architecture solves the multi-device problem:
 * - Each device gets its own SlaveTransport with its own slave ID
 * - All devices on the same bus share the same client and mutex
 * - Slave ID is set dynamically before each operation
 * - No more hardcoded slave IDs that affect all devices on a bus
 *
 * IMPORTANT: Shared Resource Ownership
 * Multiple SlaveTransport instances share the same client and mutex. This is
 * intentional and correct:
 * - Shared client: Avoids port contention (can't open serial port twice)
 * - Shared mutex: Ensures serialized access to the bus
 * - SlaveTransport.close() closes the shared client for all devices on the connection. Use
 *   releaseTransport() when a device is removed, and closeAll() at shutdown.
 */
export class TransportManager {
  private readonly connections = new Map<string, ConnectionEntry>()
  // Connections that are opening, so that devices added at the same time share one client
  private readonly opening = new Map<string, Promise<ConnectionEntry>>()
  // Connections that close because their last transport was released, or because their adapter
  // belongs to another device
  private readonly closing = new Set<Promise<void>>()
  // USB identities that matched several adapters. They stay ambiguous for the life of the manager.
  private readonly ambiguousPorts = new Set<string>()
  // USB identities of all devices, see setKnownPorts()
  private knownPorts: readonly UsbSerialPort[] = []
  // Result of the last search for the adapter of each connection, by physical connection key
  private readonly portResolutions = new Map<string, PortResolution>()

  constructor(private readonly options: TransportManagerOptions = {}) {}

  /**
   * Get or create a transport for the given configuration.
   * Returns a new Transport bound to the slave ID in the config.
   * Multiple devices on the same physical connection share the same client and mutex.
   *
   * @param config - RTU or TCP transport configuration
   * @returns Transport for the specific slave device. It wraps a SlaveTransport, and the
   *   message of a failed request ends with the port, slave, function and registers.
   * @throws When the port cannot be opened, unless the `startLost` option is set
   */
  async getTransport(config: TransportConfig): Promise<Transport> {
    const key = this.getPhysicalConnectionKey(config)

    // Get or create the shared connection
    let entry = this.connections.get(key)
    if (!entry) {
      let opening = this.opening.get(key)
      if (!opening) {
        opening = this.openConnection(key, config).finally(() => this.opening.delete(key))
        this.opening.set(key, opening)
      }
      entry = await opening
    }

    // Return a new SlaveTransport for this specific slave
    const transport = new SlaveTransport(
      config.slaveId,
      entry.connection,
      entry.mutex,
      config.maxRetries ?? 3,
      config.logger,
      this.isRTUConfig(config) ? config.interDeviceDelay : undefined,
      entry.lastRequest,
      config.retryDelay
    )
    const target = this.getTarget(config)
    const where = this.isRTUConfig(config) ? `${target} ${formatSerialSettings(config)}` : target
    const described = withRequestContext(transport, `${where}, slave ${config.slaveId}`)
    entry.transports.add(described)
    return described
  }

  /**
   * Release the transport of a device that does not use it any more, for example a device
   * that is removed. When no other transport uses the connection, the connection is closed
   * and removed from the pool. A later getTransport() waits until the port is closed, and
   * opens it again, also with other serial settings.
   *
   * Releasing a transport again, or a transport whose connection closeAll() closes, does
   * nothing and does not wait.
   *
   * @param transport - Transport that getTransport() returned
   * @returns Resolves when the connection is closed, or at once while other transports use it
   */
  async releaseTransport(transport: Transport): Promise<void> {
    for (const [key, entry] of this.connections) {
      if (!entry.transports.delete(transport)) continue
      if (entry.transports.size > 0) return

      this.connections.delete(key)
      const closed = entry.connection.close()
      this.closing.add(closed)
      await closed
      this.closing.delete(closed)
      return
    }
  }

  /**
   * Open the shared connection for a physical connection and add it to the pool
   *
   * @param key - Physical connection key
   * @param config - Transport configuration
   * @returns The pool entry
   */
  private async openConnection(key: string, config: TransportConfig): Promise<ConnectionEntry> {
    // A serial port is locked until its close finishes, also with other serial settings
    if (this.closing.size > 0) await Promise.all(this.closing)

    const isRTU = this.isRTUConfig(config)
    const open = isRTU ? this.rtuOpener(config) : () => this.createTCPClient(config)
    const target = this.getTarget(config)

    let connection: ModbusConnection
    try {
      connection = new ModbusConnection(await open(), target, open, this.onCloseError)
    } catch (error) {
      if (!this.options.startLost) throw error
      connection = new ModbusConnection(
        normalizeModbusError(error),
        target,
        open,
        this.onCloseError
      )
    }

    const entry = {
      connection,
      mutex: new Mutex(),
      lastRequest: new LastRequest(isRTU ? (config.timeout ?? DEFAULT_TIMEOUT_MS) : 0),
      config,
      isRTU,
      transports: new Set<Transport>(),
    }
    this.connections.set(key, entry)
    return entry
  }

  /**
   * Get the error of a lost connection
   *
   * @param config - Configuration of a transport on the connection
   * @returns The error that requests on the connection reject with while it is lost.
   *   Undefined while the connection works, or when there is no connection for the config.
   */
  getConnectionError(config: TransportConfig): ModbusError | undefined {
    return this.connections.get(this.getPhysicalConnectionKey(config))?.connection.error
  }

  /**
   * Get the result of the last search for the USB adapter of a connection. The adapter is
   * searched at each open, so the result can be old while the connection works, or while a lost
   * port is not opened yet. Another connection with the same USB identity has a result of its own.
   *
   * @param config - Configuration of a transport
   * @returns The adapter or the candidates. Undefined for a device path or a TCP connection, and
   *   before the first search
   */
  getPortResolution(config: TransportConfig): PortResolution | undefined {
    return this.isRTUConfig(config) && typeof config.port === 'object'
      ? this.portResolutions.get(this.getPhysicalConnectionKey(config))
      : undefined
  }

  /**
   * List the serial ports, also to select one of them for a device
   *
   * When an identity in the list of setKnownPorts(), or a serial number, matches several of them,
   * it is ambiguous from now on: when only one is left later, it is not opened.
   */
  async listPorts(): Promise<SerialPortInfo[]> {
    const ports = await listSerialPorts()
    const serialNumbers = ports.flatMap(({ vendorId, productId, serialNumber }) =>
      vendorId !== undefined && productId !== undefined && serialNumber !== undefined
        ? [{ usb: { vendorId, productId, serialNumber } }]
        : []
    )
    for (const port of [...this.knownPorts, ...serialNumbers]) {
      if (matchSerialPorts(ports, port.usb).length > 1) this.ambiguousPorts.add(serialPortKey(port))
    }
    return ports
  }

  /**
   * Tell the manager the USB identities of all devices of the program. A connection is not opened
   * on an adapter that matches a more precise identity in this list (`location` before
   * `serialNumber` before none). A connection that is open on such an adapter is lost at once.
   *
   * @param ports - The complete list. It replaces the list of the call before.
   */
  setKnownPorts(ports: readonly UsbSerialPort[]): void {
    this.knownPorts = ports
    for (const { config, connection } of this.connections.values()) {
      const resolution = this.getPortResolution(config)
      if (
        resolution?.state === 'resolved' &&
        isTakenByOther(resolution.adapter, config.port as UsbSerialPort, ports)
      ) {
        // The other device waits until the port is free
        const closed = connection
          .drop(new Error(`${resolution.adapter.path} belongs to another device`))
          .finally(() => this.closing.delete(closed))
        this.closing.add(closed)
      }
    }
  }

  /**
   * Get statistics about managed connections
   *
   * @returns Transport statistics
   */
  getStats(): TransportStats {
    const entries = Array.from(this.connections.values())
    return {
      totalTransports: entries.length,
      rtuTransports: entries.filter((e) => e.isRTU).length,
      tcpTransports: entries.filter((e) => !e.isRTU).length,
    }
  }

  /**
   * Close all managed connections and clear the pool.
   * Waits for connections that are opening or closing.
   * Errors during close go to the `onCloseError` option but do not stop the process.
   */
  async closeAll(): Promise<void> {
    // A connection that is still opening is added to the pool when it opens. More opens can
    // start while this waits.
    while (this.opening.size > 0) await Promise.allSettled(this.opening.values())

    // Clear the pool first: a connection that opens while these close stays in the pool,
    // so the next closeAll() closes it
    const entries = Array.from(this.connections.values())
    this.connections.clear()

    // Also wait for connections that close because their last transport was released
    await Promise.all([...entries.map((entry) => entry.connection.close()), ...this.closing])
  }

  /** Give the error of a port that did not close to the `onCloseError` option. Never throws. */
  private readonly onCloseError = (error: unknown): void => {
    const { onCloseError } = this.options
    if (!onCloseError) {
      console.error('Error closing connection:', error)
      return
    }
    try {
      onCloseError(error)
    } catch {
      // The other connections must close too, and a later getTransport() waits for this close
    }
  }

  /**
   * Generate a unique key for a physical connection.
   * Excludes slave ID so multiple devices on the same bus share a connection.
   * For RTU: Key includes all bus parameters (port, baud, parity, etc.)
   * For TCP: Key includes host and port
   *
   * @param config - Transport configuration
   * @returns Physical connection key string
   */
  private getPhysicalConnectionKey(config: TransportConfig): string {
    if (this.isRTUConfig(config)) {
      return `rtu:${serialPortKey(config.port)}:${config.baudRate}:${config.dataBits}:${config.parity}:${config.stopBits}`
    }

    // TCP config - safe to access host/port because isRTUConfig returned false
    return `tcp:${config.host}:${config.port ?? 502}`
  }

  /**
   * Describe a physical connection for error messages
   *
   * @param config - Transport configuration
   * @returns Serial port path or USB identity for RTU, host:port for TCP
   */
  private getTarget(config: TransportConfig): string {
    return this.isRTUConfig(config)
      ? describeSerialPort(config.port)
      : `${config.host}:${config.port ?? 502}`
  }

  /**
   * Make the function that opens the port of a connection for the first time and after each loss.
   * It finds a USB adapter again each time.
   */
  private rtuOpener(config: RTUConfig): OpenClient {
    const { port } = config
    return createPortOpener(port, (path) => this.createRTUClient(path, config), {
      ambiguous: this.ambiguousPorts,
      listPorts: () => this.listPorts(),
      isTaken: (adapter) => isTakenByOther(adapter, port as UsbSerialPort, this.knownPorts),
      onResolution: (resolution) => {
        this.portResolutions.set(this.getPhysicalConnectionKey(config), resolution)
      },
      onCloseError: this.onCloseError,
    })
  }

  /**
   * Create and configure an RTU modbus-serial client.
   * Does NOT set slave ID - that's handled by SlaveTransport.
   *
   * @param path - Device path of the port
   * @param config - RTU configuration
   * @returns Connected ModbusRTU client
   */
  private async createRTUClient(path: string, config: RTUConfig): Promise<ModbusRTU> {
    const client = new ModbusRTU()

    await connectRTU(client, path, {
      baudRate: config.baudRate,
      dataBits: config.dataBits,
      parity: config.parity,
      stopBits: config.stopBits,
    })

    client.setTimeout(config.timeout ?? DEFAULT_TIMEOUT_MS)

    return client
  }

  /**
   * Create and configure a TCP modbus-serial client.
   * Does NOT set slave ID - that's handled by SlaveTransport.
   *
   * @param config - TCP configuration
   * @returns Connected ModbusRTU client
   */
  private async createTCPClient(config: TCPConfig): Promise<ModbusRTU> {
    const client = new ModbusRTU()

    await connectTCP(client, config.host, config.port ?? 502, config.timeout)

    client.setTimeout(config.timeout ?? DEFAULT_TIMEOUT_MS)

    return client
  }

  /**
   * Type guard to check if config is RTU
   *
   * @param config - Transport configuration
   * @returns True if RTU config
   */
  private isRTUConfig(config: TransportConfig): config is RTUConfig {
    return (
      'port' in config &&
      (typeof config.port === 'string' || typeof config.port === 'object') &&
      !('host' in config)
    )
  }
}
