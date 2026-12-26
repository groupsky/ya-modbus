/**
 * @ya-modbus/transport - Modbus transport implementations
 *
 * Provides RTU and TCP transport implementations with automatic retry logic
 * and transport pooling with mutex-based RTU bus serialization
 */

export { connectRTU, DEFAULT_TIMEOUT_MS } from './client-config.js'
export { createTransport, type TransportConfig } from './factory.js'
export { createRTUTransport, type RTUConfig } from './rtu-transport.js'
export { createTCPTransport, type TCPConfig } from './tcp-transport.js'
export { createModbusTransport } from './create-modbus-transport.js'
export { withRetry, MAX_RETRIES, RETRY_DELAY_MS, type RetryLogger } from './retry.js'
export { classifyError, ErrorType } from './error-classifier.js'
export { normalizeModbusError, type ModbusError } from './normalize-error.js'
export { isConnectionLostError, ModbusConnection, type OpenClient } from './connection.js'
export { TransportManager, type TransportManagerOptions, type TransportStats } from './manager.js'
export { MutexTransport } from './mutex-transport.js'
export { SlaveTransport } from './slave-transport.js'
export { LastRequest } from './last-request.js'
export { getSerialNodeWarning } from './serial-node-warning.js'
export {
  AmbiguousPortError,
  describeSerialPort,
  PortNotFoundError,
  type PortResolution,
  type SerialPort,
  type UsbSerialPort,
} from './serial-port-resolver.js'
export {
  listSerialPorts,
  matchSerialPorts,
  normalizeSerialPortMatch,
  type SerialPortInfo,
  type SerialPortMatch,
} from './serial-ports.js'
