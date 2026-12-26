import type ModbusRTU from 'modbus-serial'

import { closeClient, type OpenClient } from './connection.js'
import {
  createPortResolver,
  type PortResolverOptions,
  type SerialPort,
} from './serial-port-resolver.js'

/**
 * Make the function that opens a serial port, for the first time and after each loss
 *
 * A USB adapter is looked up before each open, and again after it: between the two, the path can
 * go to another adapter, or the adapter can turn out to belong to another device.
 *
 * @param port - Device path or USB identity
 * @param open - Opens a new client on a device path
 * @throws Error if the vendor or product ID is not a USB ID
 */
export function createPortOpener(
  port: SerialPort,
  open: (path: string) => Promise<ModbusRTU>,
  options?: PortResolverOptions
): OpenClient {
  if (typeof port === 'string') return () => open(port)

  const findPort = createPortResolver(port, options)
  return async () => {
    const path = await findPort()
    const client = await open(path)
    // An 'error' event without a listener crashes the process
    client.on('error', () => undefined)
    try {
      const pathNow = await findPort()
      if (pathNow !== path) {
        throw new Error(`The adapter moved from ${path} to ${pathNow} while its port was opened`)
      }
    } catch (error) {
      await new Promise<void>((resolve) => closeClient(client, () => resolve()))
      throw error
    }
    return client
  }
}
