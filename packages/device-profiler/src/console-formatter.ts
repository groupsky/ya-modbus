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
 * Rows that cli-table3 lays out at once. Its time grows with the square of the rows, because it
 * compares every cell with all cells above it, so a large table is made of parts of this size.
 */
const ROWS_PER_PART = 100

const HEAD = ['Address', 'Type', 'Status', 'Value', 'Timing (ms)', 'Error']

type Row = string[]

/**
 * Make a table with a head
 *
 * @param rows - Rows below the head
 * @param colWidths - Column widths; the content sets them when absent
 */
function makeTable(rows: Row[], colWidths: number[] = []): Table.Table {
  const table = new Table({
    head: HEAD,
    style: { head: [] },
    colWidths: [...colWidths],
  })
  table.push(...rows)
  return table
}

function splitRows(rows: Row[]): Row[][] {
  const parts: Row[][] = []
  for (let start = 0; start < rows.length; start += ROWS_PER_PART) {
    parts.push(rows.slice(start, start + ROWS_PER_PART))
  }
  return parts
}

const PRINTABLE_ASCII = /^[\x20-\x7e]*$/

/**
 * Column widths of the whole table
 *
 * Text in printable ASCII is as wide as it is long, so cli-table3 needs to measure it only when it
 * is longer than all texts above it. It measures every other text.
 */
function measureColumns(rows: Row[]): number[] {
  const longest = HEAD.map(() => 0)
  const toMeasure = rows.filter((row) => {
    let isNeeded = false
    row.forEach((text, column) => {
      if (!PRINTABLE_ASCII.test(text)) {
        isNeeded = true
      } else if (text.length > Number(longest[column])) {
        longest[column] = text.length
        isNeeded = true
      }
    })
    return isNeeded
  })

  const measured = splitRows(toMeasure).map((part) => {
    const table = makeTable(part)
    table.toString()
    // cli-table3 stores the widths that it computed in the options
    return table.options.colWidths.map(Number)
  })
  return HEAD.map((_, column) => Math.max(...measured.map((widths) => Number(widths[column]))))
}

/** Lines of the head: the border above it and its text */
const HEAD_LINES = 2

/**
 * Join parts to one table: only the first one keeps the head, only the last one the border below
 */
function joinParts(parts: string[]): string {
  return parts
    .map((part, index) => {
      const lines = part.split('\n')
      return lines
        .slice(index === 0 ? 0 : HEAD_LINES, index === parts.length - 1 ? lines.length : -1)
        .join('\n')
    })
    .join('\n')
}

/**
 * Format summary table of scan results
 *
 * @param results - Scan results
 * @returns Formatted table string
 */
export function formatSummary(results: ScanResult[]): string {
  const rows = results.map((result): Row => {
    const value = result.success && result.value ? formatValue(result.type, result.value) : '-'

    const status = result.success ? 'OK' : 'FAIL'
    const error = formatError(result.error)
    const timing = result.timing.toFixed(1)

    return [result.address.toString(), result.type, status, value, timing, error]
  })

  if (rows.length <= ROWS_PER_PART) return makeTable(rows).toString()

  const widths = measureColumns(rows)
  return joinParts(splitRows(rows).map((part) => makeTable(part, widths).toString()))
}
