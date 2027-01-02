import type { SerialPortInfo, UsbSerialPort } from '@ya-modbus/transport'

/**
 * Takes the log messages of the bridge. `console` is one. A method gets the text, and for some
 * messages the error as the second argument.
 *
 * The bridge has no `debug` messages: what `YA_MODBUS_DEBUG=1` adds goes to `warn` and `error`.
 */
export interface Logger {
  debug(message: string, error?: unknown): void
  info(message: string, error?: unknown): void
  warn(message: string, error?: unknown): void
  error(message: string, error?: unknown): void
}

export interface MqttBridgeConfig {
  mqtt: {
    url: string
    clientId?: string
    username?: string
    password?: string
    reconnectPeriod?: number
  }
  topicPrefix?: string
  /**
   * Seconds between the messages on `{topicPrefix}/{deviceId}/stats` (1-86400, 0 = off). Default: not set,
   * the bridge publishes no stats.
   */
  statsInterval?: number
  /**
   * Also log one line per device at every `statsInterval` (default: false). It needs
   * `statsInterval`.
   */
  statsLog?: boolean
  devices?: DeviceConfig[]
  /**
   * Folder for the file `bridge-state.json`, which keeps the adapters selected with
   * `setDeviceAdapter()`. Without it, they are lost when the process ends.
   */
  stateDir?: string
  /**
   * Gets the log messages of the bridge (default: `console`). Only for `createBridge()`: a config
   * file cannot have it.
   */
  logger?: Logger
}

/** A USB adapter in the list of candidates: its name in `/dev/serial/by-path`, or its path now */
export type AdapterSelector = { location: string } | { path: string }

/** What `probeDeviceAdapter()` found on one adapter */
export interface ProbedAdapter {
  adapter: SerialPortInfo
  /** `true` for a good answer: the driver read a valid value for every polled data point */
  ok: boolean
  /** Why there is no good answer, also when the adapter was not tried because it is not free */
  error?: string
}

export interface AdapterProbeResult {
  /** The adapter that the device uses now. Undefined when none or several gave a good answer. */
  selected: SerialPortInfo | undefined
  /** All adapters that fit the config, in the order they were tried */
  probed: ProbedAdapter[]
}

export interface BridgeStatus {
  state: 'starting' | 'running' | 'stopping' | 'stopped' | 'error'
  timestamp: number
  deviceCount: number
  mqttConnected?: boolean
  errors?: string[]
}

export interface PublishOptions {
  qos?: 0 | 1 | 2
  retain?: boolean
}

export interface SubscribeOptions {
  qos?: 0 | 1 | 2
}

export interface MqttMessage {
  topic: string
  payload: Buffer
  qos: 0 | 1 | 2
  retain: boolean
}

/** Called for each MQTT message on a topic the bridge subscribed to with `subscribe()` */
export type MessageHandler = (message: MqttMessage) => void

export interface PollingConfig {
  /**
   * Time between the end of a read and the start of the next one, in milliseconds
   * (100-86400000). It is a gap after the read, not a fixed period: a read that takes 300 ms with
   * `interval` 1000 starts a read every 1300 ms. Required unless `mode` is `continuous`; there it
   * is only the default for `retryDelay`. Default when it is not set: 5000.
   */
  interval?: number
  /**
   * `interval` (default) waits `interval` ms after each read. `continuous` starts the next read
   * as soon as the previous read worked.
   */
  mode?: 'interval' | 'continuous'
  /**
   * Time to wait after a failed read, in milliseconds (100-86400000, default: `interval`), until
   * `maxRetries` reads failed in a row. Then `retryBackoff` takes over. Not the same as
   * `connection.retryDelay`, the pause between the attempts of one Modbus request.
   */
  retryDelay?: number
  /**
   * Number of consecutive failed reads after which the device goes to the `error` state. From
   * then on the bridge polls less often: it waits `retryBackoff` ms, doubling with every
   * further failed read up to `maxRetryBackoff`, instead of `retryDelay` ms (0-100, default: 3).
   *
   * It is not a limit on retries: polling goes on until a read works. With
   * `3`, the bridge waits `retryDelay` ms after the 1st and the 2nd failed read, and the 3rd
   * failed read starts the backoff. `0` and `1` behave the same: the backoff starts after the
   * first failed read.
   */
  maxRetries?: number
  /**
   * Time to wait between reads in milliseconds when the device enters the `error` state
   * (1-86400000, default: 2 × `retryDelay`). It doubles with every further failed read, up to
   * `maxRetryBackoff`.
   */
  retryBackoff?: number
  /**
   * Longest wait between reads in milliseconds while the device is in the `error` state
   * (1-86400000, default: 60000, or `retryBackoff` if that is longer). The wait starts at
   * `retryBackoff` and doubles with every further failed read until it reaches this value. It
   * must not be below `retryBackoff`.
   */
  maxRetryBackoff?: number
}

/** When the bridge publishes the data of a read on `{topicPrefix}/{deviceId}/data` */
export interface PublishConfig {
  /**
   * `every-poll` (default): publish every read. `on-change`: publish a read only when a value
   * differs from the last published data, and at least every `heartbeat` ms.
   */
  mode: 'every-poll' | 'on-change'
  /**
   * In `on-change` mode, longest time in milliseconds between two publishes when nothing
   * changes (1-86400000, default: 300000).
   */
  heartbeat?: number
}

export interface DeviceConfig {
  deviceId: string
  driver: string
  /**
   * Key of the model in the driver's DEVICES, for drivers that support several models. Its
   * defaults and supported settings are used. Without it, the driver uses its default model.
   */
  device?: string
  connection: DeviceConnection
  enabled?: boolean
  polling?: PollingConfig
  /**
   * Write the data points of a message on `{topicPrefix}/{deviceId}/set` (default: false).
   * Without it, every write message gets an error result and nothing is written, so a meter is
   * not written by mistake.
   */
  allowWrites?: boolean
  publish?: PublishConfig
}

/** A USB adapter, given by its USB identity */
export interface UsbPortConfig extends UsbSerialPort {
  /**
   * When several adapters match, look for the device once on each free one, as with
   * `probeDeviceAdapter()`, and select the only one with a good answer (default: false). The same
   * adapters are not tried again until the bridge starts again.
   */
  probe?: boolean
}

/** How the bridge reaches a device: a serial port (RTU) or a TCP connection */
export type DeviceConnection = RTUConnection | TCPConnection

/**
 * Serial settings that are not set come from the driver's DEFAULT_CONFIG. Without one, the bridge
 * uses 8 data bits, no parity and 1 stop bit, and `baudRate` is required. The settings and
 * `slaveId` must be in the driver's SUPPORTED_CONFIG.
 */
export interface RTUConnection {
  type: 'rtu'
  /**
   * Path of the serial port, or the USB identity of the adapter:
   * `{ usb: { vendorId, productId, serialNumber?, location? }, probe? }`. The bridge looks for the adapter
   * each time it opens the port. When several adapters match, it opens none and publishes them on
   * `{topicPrefix}/{deviceId}/adapter`.
   */
  port: string | UsbPortConfig
  baudRate?: number
  slaveId: number
  parity?: 'none' | 'even' | 'odd'
  dataBits?: 7 | 8
  stopBits?: 1 | 2
  timeout?: number
  /**
   * Times each Modbus request is sent before it fails (1-10, default: 3). `1` sends it once,
   * with no retry. Not the same as `polling.maxRetries`, which counts failed reads.
   */
  attempts?: number
  /**
   * Pause in milliseconds between the attempts of one Modbus request (0-60000, default: 100). Not
   * the same as `polling.retryDelay`, which is the wait before the next read after a failed read.
   */
  retryDelay?: number
  /**
   * Pause in milliseconds before a request to this device when the previous request on the
   * port went to another device, counted from the end of that request (0-60000, default: 150).
   * Some meters do not answer a request that comes too soon after another meter's reply. A
   * request to the same device as the previous one does not wait. `0` turns the pause off.
   */
  interDeviceDelay?: number
  /**
   * Order in which the devices on this line (the same serial port, or the same TCP host and
   * port) take turns. `arrival` (default): in the order their polls come; a slow or failed
   * read can change that order. `fixed`: in config order, one turn per device in each round;
   * a device that is not due skips its turn. All devices on one line must have the same value.
   */
  pollOrder?: 'arrival' | 'fixed'
}

export interface TCPConnection {
  type: 'tcp'
  host: string
  port?: number
  slaveId: number
  timeout?: number
  /**
   * Times each Modbus request is sent before it fails (1-10, default: 3). `1` sends it once,
   * with no retry. Not the same as `polling.maxRetries`, which counts failed reads.
   */
  attempts?: number
  /**
   * Pause in milliseconds between the attempts of one Modbus request (0-60000, default: 100). Not
   * the same as `polling.retryDelay`, which is the wait before the next read after a failed read.
   */
  retryDelay?: number
  /**
   * Order in which the devices on this line (the same serial port, or the same TCP host and
   * port) take turns. `arrival` (default): in the order their polls come; a slow or failed
   * read can change that order. `fixed`: in config order, one turn per device in each round;
   * a device that is not due skips its turn. All devices on one line must have the same value.
   */
  pollOrder?: 'arrival' | 'fixed'
}

export interface DeviceStatus {
  deviceId: string
  /**
   * Device state:
   *
   * - `disconnected` - device is disabled (`enabled: false`) and is not polled
   * - `connecting` - driver is loading
   * - `connected` - driver is loaded and the device is not in the `error` state
   * - `error` - `polling.maxRetries` consecutive reads failed (at least 1, so `0` works like
   *   `1`); the bridge waits `polling.retryBackoff` ms, doubling with every further failed
   *   read up to `polling.maxRetryBackoff`. Also when the port is
   *   not open when the device is added; the bridge polls it until a read works.
   *
   * State changes:
   *
   * - `disconnected` → `connecting` (device added and enabled)
   * - `connecting` → `connected` (driver loaded)
   * - `connected` → `error` (`polling.maxRetries` consecutive failed reads, or the port is
   *   not open when the device is added)
   * - `error` → `connected` (next successful read)
   */
  state: 'connecting' | 'connected' | 'disconnected' | 'error'
  enabled: boolean
  /**
   * `true` only when `state` is `'connected'`.
   *
   * @deprecated Use `state` instead.
   */
  connected: boolean
  lastUpdate?: number
  lastPoll?: number
  consecutiveFailures?: number
  errors?: string[]
  /**
   * Data points that the device refused with a Modbus exception in the last read that worked.
   * Empty when every point was read.
   */
  failedDataPoints?: string[]
}

export interface MqttBridge {
  start(): Promise<void>
  stop(): Promise<void>
  getStatus(): BridgeStatus
  publish(topic: string, payload: string | Buffer, options?: PublishOptions): Promise<void>
  subscribe(topic: string, handler: MessageHandler, options?: SubscribeOptions): Promise<void>
  unsubscribe(topic: string): Promise<void>
  addDevice(config: DeviceConfig): Promise<void>
  removeDevice(deviceId: string): Promise<void>
  getDevice(deviceId: string): DeviceStatus | undefined
  listDevices(): DeviceStatus[]
  getDeviceConfig(deviceId: string): DeviceConfig | undefined
  /**
   * Select the USB adapter of a device that has a USB identity in `connection.port`, for example
   * when several adapters match. Only an adapter that is plugged in and has the vendor ID, product
   * ID and serial number of the config can be selected. The selection replaces `location` of the
   * config and is kept in `stateDir`, until the port in the config changes. `null` goes back to
   * the config.
   *
   * Rejects when the adapter cannot be selected or saved. The device then keeps its old adapter.
   */
  setDeviceAdapter(deviceId: string, adapter: AdapterSelector | null): Promise<void>
  /**
   * Find the USB adapter of a device that has a USB identity in `connection.port` and no open port,
   * for example when several adapters match. The bridge reads the device on each free adapter that
   * can be selected for it, one after the other, and never writes. When exactly one adapter gives a
   * good answer, it is selected and kept as with `setDeviceAdapter()`. Else nothing changes.
   *
   * An adapter is not free when another device uses it or names it in its config.
   *
   * Rejects when the device cannot be probed now, or when the adapter cannot be selected.
   */
  probeDeviceAdapter(deviceId: string): Promise<AdapterProbeResult>
}

/**
 * Details of a read that worked. `afterWrite` is true for the read that follows a write.
 * `failedDataPoints` names the points the device refused (Modbus exception 1, 2 or 3); it is
 * left out when no point failed.
 */
export interface DataInfo {
  /** Time the read took in milliseconds, without the wait for its turn */
  readMs: number
  afterWrite?: true
  failedDataPoints?: string[]
}

/**
 * Called by the polling scheduler after each read that worked.
 *
 * @param deviceId - The device that was read
 * @param data - Data point IDs and their values, from one or more `readDataPoints()` calls and
 *   the stored `static` values. Points the device refused are left out.
 * @param info - Read time, and the points the device refused
 */
export type DataCallback = (deviceId: string, data: Record<string, unknown>, info: DataInfo) => void

/**
 * Called by the polling scheduler after each failed read.
 *
 * @param deviceId - The device that failed
 * @param error - Why the read failed
 * @param failureCount - Failed reads in a row, including this one
 */
export type ErrorCallback = (deviceId: string, error: Error, failureCount: number) => void

/**
 * Called by the polling scheduler after every poll.
 *
 * @param deviceId - The device that was polled
 * @param durationMs - Time the read took in milliseconds, without the wait for its turn
 * @param ok - `true` when the read worked
 */
export type ReadCallback = (deviceId: string, durationMs: number, ok: boolean) => void
