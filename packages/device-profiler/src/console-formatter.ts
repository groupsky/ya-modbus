/**
 * Console output formatting for register scanning
 */

import Table from 'cli-table3'

import type { ScanResult } from './register-scanner.js'
import { formatValue } from './register-value.js'

function formatError(error: unknown): string {
  if (error == null) return '-'
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && 'message' in error) return String(error.message)
  try {
    return JSON.stringify(error)
  } catch {
    // Fallback for circular references or BigInt - return type name
    return `[${typeof error}]`
  }
}

/**
 * Format a duration in whole seconds, for example `45s`, `1m 5s` or `2h 10m`
 */
function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`

  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/**
 * Format progress message
 *
 * With the elapsed time, the message also shows it, and an estimate of the remaining time.
 * There is no estimate in the first second, before the first register and at the end.
 *
 * @param current - Current count
 * @param total - Total count
 * @param elapsedMs - Time since the start of the scan in milliseconds
 * @returns Formatted progress string
 */
export function formatProgress(current: number, total: number, elapsedMs?: number): string {
  const rounded = total > 0 ? Math.round((current / total) * 100) : 0
  // 100% means that the scan is done
  const percentage = current < total ? Math.min(rounded, 99) : rounded
  const progress = `Progress: ${current}/${total} (${percentage}%)`
  if (elapsedMs === undefined) return progress

  const elapsed = Math.floor(elapsedMs / 1000)
  const withElapsed = `${progress} | Elapsed: ${formatDuration(elapsed)}`
  if (elapsed < 1 || current <= 0 || current >= total) return withElapsed

  const remaining = Math.floor((elapsedMs * (total - current)) / current / 1000)
  return `${withElapsed} | ETA: ${formatDuration(remaining)}`
}

/**
 * Format summary table of scan results
 *
 * @param results - Scan results
 * @returns Formatted table string
 */
export function formatSummary(results: ScanResult[]): string {
  const table = new Table({
    head: ['Address', 'Type', 'Status', 'Value', 'Timing (ms)', 'Error'],
    style: { head: [] },
  })

  for (const result of results) {
    const value = result.success && result.value ? formatValue(result.type, result.value) : '-'

    const status = result.success ? 'OK' : 'FAIL'
    const error = formatError(result.error)
    const timing = result.timing.toFixed(1)

    table.push([result.address.toString(), result.type, status, value, timing, error])
  }

  return table.toString()
}
