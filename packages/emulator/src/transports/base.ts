/**
 * Base transport abstract class
 */

import type { DeviceIdentification } from '../types/config.js'

/** Gives the identification of a device, or rejects with a ModbusExceptionError */
export type IdentifyHandler = (slaveId: number) => Promise<DeviceIdentification>

export abstract class BaseTransport {
  abstract start(): Promise<void>
  abstract stop(): Promise<void>
  abstract send(slaveId: number, response: Buffer): Promise<void>
  abstract onRequest(handler: (slaveId: number, request: Buffer) => Promise<Buffer>): void

  /**
   * Sets the handler of Read Device Identification (function code 0x2B). A transport that does not
   * use it passes the request to the handler of onRequest().
   */
  onIdentify(_handler: IdentifyHandler): void {
    // Not used by default
  }
}
