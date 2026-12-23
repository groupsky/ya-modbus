import type { Transport } from '@ya-modbus/driver-types'
import type ModbusRTU from 'modbus-serial'

import { checkLength } from './answer-length.js'
import { toConnection, type ModbusConnection } from './connection.js'
import { LastRequest } from './last-request.js'
import { formatRequest } from './request-context.js'
import { withRetry, type RetryLogger } from './retry.js'
import { checkRegisterValue, checkWriteEcho } from './write-echo.js'

/**
 * Create a Transport implementation from a ModbusRTU client
 *
 * This factory wraps all modbus-serial client methods with retry logic
 * and converts them to the Transport interface expected by device drivers.
 * Requests on a lost connection reject with a ConnectionLostError (see ModbusConnection).
 *
 * @param client - Configured ModbusRTU client instance, or a ModbusConnection that can reopen it
 * @param maxRetries - Maximum retry attempts (default: 3, use 1 for discovery to disable retries)
 * @param logger - Optional callback to log retry attempts for debugging
 * @param retryDelay - Pause between attempts in milliseconds (default: 100)
 * @param rtuTimeout - Response timeout in milliseconds of a serial connection to one slave.
 *   With it, requests run one at a time, and wait after a timeout until no late reply can come.
 * @param onLateReplyWait - Called after each of these waits, with its length in milliseconds
 * @returns Transport implementation
 */
export function createModbusTransport(
  client: ModbusRTU | ModbusConnection,
  maxRetries: number = 3,
  logger?: RetryLogger,
  retryDelay?: number,
  rtuTimeout?: number,
  onLateReplyWait?: (ms: number) => void
): Transport {
  const connection = toConnection(client)

  const lastRequest = new LastRequest(rtuTimeout, onLateReplyWait)

  function request<T>(
    method: Exclude<keyof Transport, 'close'>,
    address: number,
    value: number | boolean | Buffer,
    send: (modbus: ModbusRTU) => Promise<T>
  ): Promise<T> {
    const logRetry: RetryLogger | undefined =
      logger && ((attempt, error) => logger(attempt, error, formatRequest(method, address, value)))
    // The client has one slave, so its ID does not matter here
    return lastRequest.run(
      0,
      () => connection.run(send),
      (watchedSend) => withRetry(watchedSend, maxRetries, logRetry, retryDelay)
    )
  }

  return {
    async readHoldingRegisters(address: number, count: number): Promise<Buffer> {
      return request('readHoldingRegisters', address, count, async (modbus) => {
        const result = await modbus.readHoldingRegisters(address, count)
        return checkLength(result.buffer, count * 2)
      })
    },

    async readInputRegisters(address: number, count: number): Promise<Buffer> {
      return request('readInputRegisters', address, count, async (modbus) => {
        const result = await modbus.readInputRegisters(address, count)
        return checkLength(result.buffer, count * 2)
      })
    },

    async readCoils(address: number, count: number): Promise<Buffer> {
      return request('readCoils', address, count, async (modbus) => {
        const result = await modbus.readCoils(address, count)
        return checkLength(result.buffer, Math.ceil(count / 8))
      })
    },

    async readDiscreteInputs(address: number, count: number): Promise<Buffer> {
      return request('readDiscreteInputs', address, count, async (modbus) => {
        const result = await modbus.readDiscreteInputs(address, count)
        return checkLength(result.buffer, Math.ceil(count / 8))
      })
    },

    async writeSingleRegister(address: number, value: number): Promise<void> {
      checkRegisterValue(address, value)
      return request('writeSingleRegister', address, value, async (modbus) => {
        const echo = await modbus.writeRegister(address, value)
        // modbus-serial sends only the integer part
        checkWriteEcho(address, Math.trunc(value), echo.address, echo.value)
      })
    },

    async writeMultipleRegisters(address: number, values: Buffer): Promise<void> {
      return request('writeMultipleRegisters', address, values, async (modbus) => {
        const echo = await modbus.writeRegisters(address, values)
        checkWriteEcho(address, values.length / 2, echo.address, echo.length)
      })
    },

    async writeSingleCoil(address: number, value: boolean): Promise<void> {
      return request('writeSingleCoil', address, value, async (modbus) => {
        const echo = await modbus.writeCoil(address, value)
        checkWriteEcho(address, value, echo.address, echo.state)
      })
    },

    async writeMultipleCoils(address: number, values: Buffer): Promise<void> {
      return request('writeMultipleCoils', address, values, async (modbus) => {
        // Convert Buffer to boolean array
        const bools: boolean[] = []
        for (let i = 0; i < values.length * 8; i++) {
          const byteIndex = Math.floor(i / 8)
          const bitIndex = i % 8
          const byte = values[byteIndex] as number // byteIndex < values.length due to loop condition
          bools.push((byte & (1 << bitIndex)) !== 0)
        }
        const echo = await modbus.writeCoils(address, bools)
        checkWriteEcho(address, bools.length, echo.address, echo.length)
      })
    },

    async close(): Promise<void> {
      return connection.close()
    },
  }
}
