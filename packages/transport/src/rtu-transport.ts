import type { BaudRate, DataBits, Parity, StopBits, Transport } from '@ya-modbus/driver-types'
import ModbusRTU from 'modbus-serial'

import { configureClient, connectRTU, DEFAULT_TIMEOUT_MS } from './client-config.js'
import { ModbusConnection } from './connection.js'
import { createModbusTransport } from './create-modbus-transport.js'
import { formatSerialSettings, withRequestContext } from './request-context.js'
import type { RetryLogger } from './retry.js'
import { createPortResolver, describeSerialPort, type SerialPort } from './serial-port-resolver.js'

/**
 * RTU transport configuration
 */
export interface RTUConfig {
  /**
   * Serial port path (e.g., /dev/ttyUSB0, COM1), or the USB identity of a serial adapter:
   * `{ usb: { vendorId, productId, serialNumber?, location? } }`. The adapter is looked up each
   * time the port is opened, so it is found again under a new path. When several adapters match,
   * none is opened (AmbiguousPortError).
   */
  port: SerialPort
  /** Baud rate */
  baudRate: BaudRate
  /** Data bits */
  dataBits: DataBits
  /** Parity */
  parity: Parity
  /** Stop bits */
  stopBits: StopBits
  /** Modbus slave ID (1-247) */
  slaveId: number
  /** Response timeout in milliseconds (default: 1000) */
  timeout?: number | undefined
  /** Maximum retry attempts (default: 3, use 1 to disable retries) */
  maxRetries?: number | undefined
  /** Pause between attempts in milliseconds (default: 100) */
  retryDelay?: number | undefined
  /** Optional callback to log retry attempts for debugging */
  logger?: RetryLogger | undefined
  /**
   * Pause in milliseconds before a request to this slave when the previous request on the port
   * went to another slave, counted from the end of that request (default: 0, no pause). Some
   * meters do not answer a request that comes too soon after another meter's reply. Only for
   * devices that share a port through TransportManager.
   */
  interDeviceDelay?: number | undefined
  /**
   * Called when a request waited for a late reply, because an earlier request timed out, with
   * the length of the wait in milliseconds. Subtract it to get the time of the request itself.
   * Only for createTransport and createRTUTransport, not for TransportManager.
   */
  onLateReplyWait?: ((ms: number) => void) | undefined
}

/**
 * Create an RTU transport
 *
 * When the serial port is lost (for example the USB adapter is unplugged), requests
 * reject with a ConnectionLostError and the port is reopened on a later request
 * (see ModbusConnection).
 *
 * @param config - RTU configuration
 * @returns Transport implementation for RTU
 * @throws AmbiguousPortError or PortNotFoundError when the USB identity in `port` does not match
 *   exactly one adapter
 */
export async function createRTUTransport(config: RTUConfig): Promise<Transport> {
  const target = describeSerialPort(config.port)
  const findPort = createPortResolver(config.port)
  const open = async (): Promise<ModbusRTU> => {
    const client = new ModbusRTU()

    await connectRTU(client, await findPort(), {
      baudRate: config.baudRate,
      dataBits: config.dataBits,
      parity: config.parity,
      stopBits: config.stopBits,
    })

    configureClient(client, config.slaveId, config.timeout)
    return client
  }

  const connection = new ModbusConnection(await open(), target, open)
  return withRequestContext(
    createModbusTransport(
      connection,
      config.maxRetries,
      config.logger,
      config.retryDelay,
      config.timeout ?? DEFAULT_TIMEOUT_MS,
      config.onLateReplyWait
    ),
    `${target} ${formatSerialSettings(config)}, slave ${config.slaveId}`
  )
}
