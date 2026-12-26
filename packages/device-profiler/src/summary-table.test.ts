/**
 * The summary table with the real cli-table3
 */

import { stripVTControlCharacters } from 'node:util'

import { ErrorType } from '@ya-modbus/transport'
import type { Table } from 'cli-table3'

import { formatSummary } from './console-formatter.js'
import { RegisterType } from './read-tester.js'
import type { ScanResult } from './register-scanner.js'

const RealTable = jest.requireActual<typeof import('cli-table3')>('cli-table3')
type Options = ConstructorParameters<typeof RealTable>[0]

/** Number of rows of every table that cli-table3 laid out */
const laidOut: number[] = []

jest.mock('cli-table3', () =>
  jest.fn((options: Options) => {
    const table = new RealTable(options)
    const toString = table.toString.bind(table)
    table.toString = () => {
      laidOut.push(table.length)
      return toString()
    }
    return table
  })
)

const HEAD = ['Address', 'Type', 'Status', 'Value', 'Timing (ms)', 'Error']

/** What the whole table looks like when cli-table3 lays it out at once */
function atOnce(rows: string[][]): string {
  const table: Table = new RealTable({ head: HEAD, style: { head: [] } })
  table.push(...rows)
  return table.toString()
}

const ok = (address: number): ScanResult => ({
  address,
  type: RegisterType.Holding,
  success: true,
  value: Buffer.from([address >> 8, address & 0xff]),
  timing: 1,
})

const okRow = (address: number): string[] => [
  String(address),
  'holding',
  'OK',
  address.toString(16).toUpperCase().padStart(4, '0'),
  '1.0',
  '-',
]

const addresses = (count: number): number[] => Array.from({ length: count }, (_, i) => i)

describe('formatSummary', () => {
  beforeEach(() => {
    laidOut.length = 0
  })

  it('prints a small table', () => {
    const failed: ScanResult = {
      address: 1,
      type: RegisterType.Input,
      success: false,
      timing: 1000.42,
      error: 'Timed out',
      errorType: ErrorType.Timeout,
    }

    // The borders have a color in a terminal
    expect(stripVTControlCharacters(formatSummary([ok(0x1234), failed]))).toBe(
      `
┌─────────┬─────────┬────────┬───────┬─────────────┬───────────┐
│ Address │ Type    │ Status │ Value │ Timing (ms) │ Error     │
├─────────┼─────────┼────────┼───────┼─────────────┼───────────┤
│ 4660    │ holding │ OK     │ 1234  │ 1.0         │ -         │
├─────────┼─────────┼────────┼───────┼─────────────┼───────────┤
│ 1       │ input   │ FAIL   │ -     │ 1000.4      │ Timed out │
└─────────┴─────────┴────────┴───────┴─────────────┴───────────┘`.trim()
    )
  })

  it.each([0, 1, 99, 100, 101, 200, 201, 350])(
    'prints %d rows like one table of cli-table3',
    (count) => {
      expect(formatSummary(addresses(count).map(ok))).toBe(atOnce(addresses(count).map(okRow)))
    }
  )

  // The widest cell can be in any part of the table, and an error can have several lines
  it.each([0, 99, 100, 150, 249])(
    'keeps the columns aligned when row %d has the widest cells',
    (wide) => {
      const errors = ['Fehler: 応答なし', 'first line\nsecond, longer line']
      const results = addresses(250).map(ok)
      const rows = addresses(250).map(okRow)
      errors.forEach((error, index) => {
        const at = (wide + index) % 250
        results[at] = {
          address: at,
          type: RegisterType.Discrete,
          success: false,
          timing: 123456789012,
          error,
        }
        rows[at] = [String(at), 'discrete', 'FAIL', '-', '123456789012.0', error]
      })

      expect(formatSummary(results)).toBe(atOnce(rows))
    }
  )

  // More rows than cli-table3 lays out at once have a text that it must measure
  it.each([0, 99, 100, 149])(
    'keeps the columns aligned when every row has wide characters, row %d the most',
    (wide) => {
      const errors = addresses(150).map((address) => '応'.repeat(address === wide ? 9 : 4))
      const results = errors.map((error, address) => ({ ...ok(address), success: false, error }))
      const rows = errors.map((error, address) => [
        ...[String(address), 'holding', 'FAIL', '-', '1.0'],
        error,
      ])

      expect(formatSummary(results)).toBe(atOnce(rows))
    }
  )

  // cli-table3 needs a time that grows with the square of the rows of a table. So the time of the
  // whole summary grows in line with its rows when no table has more than a fixed number of them.
  it('gives cli-table3 only small tables, however many rows there are', () => {
    formatSummary([...addresses(4000).map(ok), { ...ok(4000), success: false, error: 'Timed out' }])

    expect(Math.max(...laidOut)).toBeLessThanOrEqual(100)
    // Every row is laid out once, and a few of them once more to measure the columns
    expect(laidOut.reduce((sum, rows) => sum + rows, 0)).toBeLessThan(4001 + 20)
  })

  // One table of this size takes more than an hour, so the limit does not depend on a fast computer
  it('prints every address of a register type', () => {
    const lines = stripVTControlCharacters(formatSummary(addresses(65536).map(ok))).split('\n')

    expect(lines).toHaveLength(2 * 65536 + 3)
    expect(lines.at(-2)).toBe('│ 65535   │ holding │ OK     │ FFFF  │ 1.0         │ -     │')
  }, 120_000)
})
