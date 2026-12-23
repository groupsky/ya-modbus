/**
 * Retry configuration and utilities for Modbus transport operations
 */

import { CONNECTION_CLOSED, normalizeModbusError, type ModbusError } from './normalize-error.js'

/** Maximum number of retry attempts for failed operations */
export const MAX_RETRIES = 3

/** Delay between retry attempts in milliseconds */
export const RETRY_DELAY_MS = 100

/**
 * Sleep for a specified duration
 *
 * @param ms - Duration in milliseconds
 * @returns Promise that resolves after the specified duration
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Logger function to track retry attempts
 *
 * @param attempt - The attempt number (1-indexed)
 * @param error - The error that caused the retry
 * @param request - Function, address and count, when available
 */
export type RetryLogger = (attempt: number, error: ModbusError, request?: string) => void

/**
 * Retry a function with fixed delay between attempts
 *
 * A request on a connection that was closed is not retried.
 *
 * @param fn - The async function to retry
 * @param maxRetries - Maximum number of attempts (default: MAX_RETRIES)
 * @param logger - Optional callback to log retry attempts
 * @param retryDelay - Pause between attempts in milliseconds (default: RETRY_DELAY_MS)
 * @returns Promise resolving to the function's return value
 * @throws The last error encountered if all retries are exhausted, as an Error
 *   with the diagnostic properties of the original (see normalizeModbusError)
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = MAX_RETRIES,
  logger?: RetryLogger,
  retryDelay: number = RETRY_DELAY_MS
): Promise<T> {
  let lastError: ModbusError = new Error('No retry attempts were made')

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = normalizeModbusError(error)

      // A closed connection stays closed
      if (lastError.name === CONNECTION_CLOSED) break

      // Don't retry on the last attempt
      if (attempt < maxRetries) {
        // Log the retry attempt if logger is provided
        if (logger) {
          logger(attempt, lastError)
        }
        await sleep(retryDelay)
      }
    }
  }

  throw lastError
}
