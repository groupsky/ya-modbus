/**
 * Register scanner with batch reading and automatic fallback
 */

import type { ErrorType } from '@ya-modbus/transport'

import { DEFAULT_BATCH_SIZE, MIN_BATCH_SIZE } from './constants.js'
import { testRead, type ReadTransport, type RegisterType } from './read-tester.js'
import { extractValue } from './register-value.js'

/**
 * Result of scanning a single register
 */
export interface ScanResult {
  /** Register address */
  address: number
  /** Register type */
  type: RegisterType
  /** Whether the read was successful */
  success: boolean
  /** Value if successful: 2 bytes for a register, 1 byte (0 or 1) for a coil or discrete input */
  value?: Buffer
  /** Time taken for the read operation in milliseconds (average of the batch for registers read in one batch) */
  timing: number
  /** Error message if failed */
  error?: string
  /** Classified error type if failed */
  errorType?: ErrorType
  /** Code of the Modbus exception if the device answered with one, for example 2 */
  exceptionCode?: number
}

/**
 * Options for register scanning
 */
export interface ScanOptions {
  /** Modbus transport */
  transport: ReadTransport
  /** Register type to scan */
  type: RegisterType
  /** Starting register address */
  startAddress: number
  /** Ending register address (inclusive) */
  endAddress: number
  /** Maximum registers to read in a single batch (default: 10) */
  batchSize?: number
  /** Callback for progress updates */
  onProgress?: (current: number, total: number) => void
  /** Callback for each register result */
  onResult?: (result: ScanResult) => void
  /** Total time in milliseconds that the transport has waited for late replies (see testRead) */
  getWaitMs?: () => number
}

/**
 * Scan a range of registers with batch reads and automatic fallback
 *
 * @param options - Scan configuration
 * @throws Error if the batch size is not a whole number of 1 or more
 */
export async function scanRegisters(options: ScanOptions): Promise<void> {
  const {
    transport,
    type,
    startAddress,
    endAddress,
    batchSize = DEFAULT_BATCH_SIZE,
    onProgress,
    onResult,
    getWaitMs,
  } = options

  // The loop advances by batchSize, so a value below 1 would never end
  if (!Number.isInteger(batchSize) || batchSize < MIN_BATCH_SIZE) {
    throw new Error(
      `Invalid batch size: ${batchSize}. Must be a whole number of ${MIN_BATCH_SIZE} or more`
    )
  }

  const totalRegisters = endAddress - startAddress + 1
  let scannedCount = 0

  // Process registers in batches
  for (let address = startAddress; address <= endAddress; address += batchSize) {
    const count = Math.min(batchSize, endAddress - address + 1)

    // Try batch read first
    const batchResult = await testRead(transport, type, address, count, getWaitMs)

    if (batchResult.success && batchResult.data) {
      // Batch read succeeded, split results
      for (let i = 0; i < count; i++) {
        const regAddress = address + i
        const value = extractValue(type, batchResult.data, i)

        const result: ScanResult = {
          address: regAddress,
          type,
          success: true,
          value,
          // An average: only the time of the whole batch is known
          timing: batchResult.timing / count,
        }

        if (onResult) {
          onResult(result)
        }

        scannedCount++
        if (onProgress) {
          onProgress(scannedCount, totalRegisters)
        }
      }
    } else {
      // Batch read failed, fallback to individual reads
      for (let i = 0; i < count; i++) {
        const regAddress = address + i
        const individualResult = await testRead(transport, type, regAddress, 1, getWaitMs)

        const result: ScanResult = {
          address: regAddress,
          type,
          success: individualResult.success,
          ...(individualResult.data !== undefined && {
            value: extractValue(type, individualResult.data, 0),
          }),
          timing: individualResult.timing,
          ...(individualResult.error !== undefined && { error: individualResult.error }),
          ...(individualResult.errorType !== undefined && {
            errorType: individualResult.errorType,
          }),
          ...(individualResult.exceptionCode !== undefined && {
            exceptionCode: individualResult.exceptionCode,
          }),
        }

        if (onResult) {
          onResult(result)
        }

        scannedCount++
        if (onProgress) {
          onProgress(scannedCount, totalRegisters)
        }
      }
    }
  }
}
