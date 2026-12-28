/**
 * Error classification for Modbus operations
 */

import { normalizeModbusError } from './normalize-error.js'

/**
 * Modbus error types
 */
export enum ErrorType {
  /** Operation timed out */
  Timeout = 'timeout',
  /** CRC or checksum validation failed */
  CRC = 'crc',
  /** Modbus exception code returned by device */
  ModbusException = 'modbus_exception',
  /** Unknown or unclassified error */
  Unknown = 'unknown',
}

/**
 * Find out what kind of error a failed request gave
 *
 * Checks the properties that modbus-serial sets first, because they are safer than the text of
 * the message.
 *
 * @param error - Any value that was thrown, also a plain object of modbus-serial
 * @returns Error classification
 */
export function classifyError(error: unknown): ErrorType {
  const { modbusCode, errno, code, message } = normalizeModbusError(error)

  if (typeof modbusCode === 'number') return ErrorType.ModbusException
  if (errno === 'ETIMEDOUT' || code === 'ETIMEDOUT') return ErrorType.Timeout
  if (errno === 'CRC') return ErrorType.CRC

  if (/timeout|timed out/i.test(message)) return ErrorType.Timeout
  if (/crc|checksum/i.test(message)) return ErrorType.CRC
  if (/modbus\s+exception|exception\s+code\s+0x[0-9a-f]+|exception\s+\d+/i.test(message)) {
    return ErrorType.ModbusException
  }

  return ErrorType.Unknown
}
