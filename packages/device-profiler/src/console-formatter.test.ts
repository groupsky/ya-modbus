import { formatProgress, formatSummary } from './console-formatter.js'
import { ErrorType } from './error-classifier.js'
import { RegisterType } from './read-tester.js'
import type { ScanResult } from './register-scanner.js'

jest.mock('chalk')
jest.mock('cli-table3')

describe('formatProgress', () => {
  it('should format progress with percentage', () => {
    const output = formatProgress(50, 100)
    expect(output).toContain('50')
    expect(output).toContain('100')
    expect(output).toContain('50%')
  })

  it('should format progress at 0%', () => {
    const output = formatProgress(0, 100)
    expect(output).toContain('0')
    expect(output).toContain('100')
    expect(output).toContain('0%')
  })

  it('should format progress at 100%', () => {
    const output = formatProgress(100, 100)
    expect(output).toContain('100')
    expect(output).toContain('100%')
  })

  it('should format progress for single register', () => {
    const output = formatProgress(1, 1)
    expect(output).toContain('1')
    expect(output).toContain('100%')
  })

  it('should handle total of 0', () => {
    const output = formatProgress(0, 0)
    expect(output).toContain('0%')
  })

  it('should not show 100% before the last register', () => {
    expect(formatProgress(65535, 65536)).toBe('Progress: 65535/65536 (99%)')
  })

  it('should show no time without the elapsed time', () => {
    expect(formatProgress(120, 1000)).toBe('Progress: 120/1000 (12%)')
  })

  it.each([
    [120, 1000, 65_000, 'Progress: 120/1000 (12%) | Elapsed: 1m 5s | ETA: 7m 56s'],
    [50, 100, 1_000, 'Progress: 50/100 (50%) | Elapsed: 1s | ETA: 1s'],
    [1, 61, 1_000, 'Progress: 1/61 (2%) | Elapsed: 1s | ETA: 1m 0s'],
    [120, 65536, 360_000, 'Progress: 120/65536 (0%) | Elapsed: 6m 0s | ETA: 54h 30m'],
    [1, 2, 3_599_999, 'Progress: 1/2 (50%) | Elapsed: 59m 59s | ETA: 59m 59s'],
    [1, 2, 3_600_000, 'Progress: 1/2 (50%) | Elapsed: 1h 0m | ETA: 1h 0m'],
  ])('should show the times of %d/%d after %d ms', (current, total, elapsedMs, expected) => {
    expect(formatProgress(current, total, elapsedMs)).toBe(expected)
  })

  it.each([
    ['before the first second', 50, 100, 999, 'Progress: 50/100 (50%) | Elapsed: 0s'],
    ['before the first register', 0, 100, 5_000, 'Progress: 0/100 (0%) | Elapsed: 5s'],
    ['at 100%', 100, 100, 65_000, 'Progress: 100/100 (100%) | Elapsed: 1m 5s'],
  ])('should show no ETA %s', (_case, current, total, elapsedMs, expected) => {
    expect(formatProgress(current, total, elapsedMs)).toBe(expected)
  })
})

describe('formatSummary', () => {
  it('should format summary table with successful reads', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0x01, 0x23]),
        timing: 10.5,
      },
      {
        address: 1,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0x45, 0x67]),
        timing: 12.3,
      },
    ]

    const output = formatSummary(results)

    expect(output).toContain('Address')
    expect(output).toContain('Type')
    expect(output).toContain('Status')
    expect(output).toContain('Value')
    expect(output).toContain('Timing')
    expect(output).toContain('0')
    expect(output).toContain('1')
    expect(output).toContain('holding')
    expect(output).toContain('0123')
    expect(output).toContain('4567')
    expect(output).toContain('10.5')
    expect(output).toContain('12.3')
  })

  it('should format summary table with failed reads', () => {
    const results: ScanResult[] = [
      {
        address: 100,
        type: RegisterType.Input,
        success: false,
        timing: 100.5,
        error: 'Timeout',
        errorType: ErrorType.Timeout,
      },
      {
        address: 101,
        type: RegisterType.Input,
        success: false,
        timing: 50.2,
        error: 'Bad CRC',
        errorType: ErrorType.CRC,
      },
    ]

    const output = formatSummary(results)

    expect(output).toContain('100')
    expect(output).toContain('101')
    expect(output).toContain('input')
    expect(output).toContain('Timeout')
    expect(output).toContain('Bad CRC')
    expect(output).toContain('100.5')
    expect(output).toContain('50.2')
  })

  it('should format summary table with mixed results', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0xff, 0xff]),
        timing: 5.0,
      },
      {
        address: 1,
        type: RegisterType.Holding,
        success: false,
        timing: 100.0,
        error: 'Modbus exception 2',
        errorType: ErrorType.ModbusException,
      },
    ]

    const output = formatSummary(results)

    expect(output).toContain('0')
    expect(output).toContain('1')
    expect(output).toContain('FFFF')
    expect(output).toContain('Modbus exception 2')
  })

  it('should handle empty results', () => {
    const results: ScanResult[] = []
    const output = formatSummary(results)

    expect(output).toContain('Address')
    expect(output).toContain('Type')
  })

  it('should format register types correctly', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0x00, 0x00]),
        timing: 1.0,
      },
      {
        address: 0,
        type: RegisterType.Input,
        success: true,
        value: Buffer.from([0x00, 0x00]),
        timing: 1.0,
      },
    ]

    const output = formatSummary(results)

    expect(output).toContain('holding')
    expect(output).toContain('input')
  })

  it('should format hex values correctly', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0x00, 0x00]),
        timing: 1.0,
      },
      {
        address: 1,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0xab, 0xcd]),
        timing: 1.0,
      },
    ]

    const output = formatSummary(results)

    expect(output).toContain('0000')
    expect(output).toContain('ABCD')
  })

  it('should round timing values', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: true,
        value: Buffer.from([0x00, 0x00]),
        timing: 12.3456,
      },
    ]

    const output = formatSummary(results)

    expect(output).toContain('12.3')
  })

  it('should handle object errors gracefully', () => {
    // Bug scenario: error field contains an object instead of string,
    // which was displayed as "[object Object]" instead of a readable message
    const results: ScanResult[] = [
      {
        address: 78,
        type: RegisterType.Holding,
        success: false,
        timing: 3202.3,
        error: { code: 'EBUSY', message: 'Port is busy' } as unknown as string,
        errorType: ErrorType.Unknown,
      },
    ]

    const output = formatSummary(results)

    // Should not display [object Object]
    expect(output).not.toContain('[object Object]')
    // Should display stringified error
    expect(output).toContain('Port is busy')
  })

  it('should handle null error', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: false,
        timing: 100,
        error: null as unknown as string,
        errorType: ErrorType.Unknown,
      },
    ]

    const output = formatSummary(results)
    // Count occurrences of '-' (should have at least 2: value and error)
    const dashes = (output.match(/-/g) ?? []).length
    expect(dashes).toBeGreaterThanOrEqual(2)
  })

  it('should handle undefined error', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: false,
        timing: 100,
        errorType: ErrorType.Unknown,
      },
    ]

    const output = formatSummary(results)
    const dashes = (output.match(/-/g) ?? []).length
    expect(dashes).toBeGreaterThanOrEqual(2)
  })

  it('should handle Error instance', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: false,
        timing: 100,
        error: new Error('Connection refused') as unknown as string,
        errorType: ErrorType.Unknown,
      },
    ]

    const output = formatSummary(results)
    expect(output).toContain('Connection refused')
  })

  it('should handle object without message property', () => {
    const results: ScanResult[] = [
      {
        address: 0,
        type: RegisterType.Holding,
        success: false,
        timing: 100,
        error: { code: 'EBUSY', errno: -16 } as unknown as string,
        errorType: ErrorType.Unknown,
      },
    ]

    const output = formatSummary(results)
    // Should JSON stringify the object
    expect(output).toContain('EBUSY')
  })
})
