/**
 * CLI orchestrator for register scanning
 */

import { writeFile } from 'node:fs/promises'

import type { Transport } from '@ya-modbus/driver-types'

import { formatProgress, formatSummary } from './console-formatter.js'
import { DEFAULT_BATCH_SIZE, PROGRESS_UPDATE_INTERVAL_MS } from './constants.js'
import { formatJSON } from './json-formatter.js'
import type { OutputFormat } from './output-format.js'
import type { ReadTransport, RegisterType } from './read-tester.js'
import { scanRegisters, type ScanResult } from './register-scanner.js'
import { isBitType, REGISTER_TYPE_LABELS } from './register-value.js'
import { formatYAML } from './yaml-formatter.js'

const REPORT_FORMATTERS = { json: formatJSON, yaml: formatYAML }

/**
 * Options for running a profile scan
 */
export interface ProfileScanOptions {
  /** Modbus transport */
  transport: ReadTransport & Pick<Transport, 'close'>
  /** Register type to scan */
  type: RegisterType
  /** Starting register address */
  startAddress: number
  /** Ending register address (inclusive) */
  endAddress: number
  /** Maximum registers to read in a single batch (default: 10) */
  batchSize?: number
  /** Output format: table, json or yaml (default: table) */
  format?: OutputFormat
  /** File to write the result to instead of printing it (json and yaml formats only) */
  outputFile?: string
  /** Connection port (for JSON and YAML metadata) */
  port?: string
  /** Total time in milliseconds that the transport has waited for late replies (see testRead) */
  getWaitMs?: () => number
}

/**
 * Write the report to the output file
 *
 * A scan can take minutes and cannot be repeated for free. If the file cannot
 * be written, for example because the disk is full, the report is printed to
 * stdout instead, so the result is not lost, and the error is thrown.
 */
async function writeReportFile(file: string, report: string): Promise<void> {
  try {
    await writeFile(file, `${report}\n`)
  } catch (error) {
    // The caller exits right after the error. Wait for the report to reach stdout,
    // or a pipe that is not read fast enough would get only the start of it.
    await new Promise<void>((resolve) => process.stdout.write(`${report}\n`, () => resolve()))
    // A failed write always fails with a system error, which has a message
    throw new Error(
      `Cannot write to ${file}: ${(error as Error).message}. The report is printed to stdout instead.`,
      { cause: error }
    )
  }
}

/**
 * Run a register profile scan with console output
 *
 * The json and yaml formats print only the document, so stdout can be piped.
 * With an output file nothing is printed to stdout: the document goes to the
 * file and a one-line summary goes to stderr. If the file cannot be written,
 * the document is printed to stdout and the function throws.
 *
 * @param options - Scan configuration
 */
export async function runProfileScan(options: ProfileScanOptions): Promise<void> {
  const {
    transport,
    type,
    startAddress,
    endAddress,
    batchSize,
    format = 'table',
    outputFile,
    port,
    getWaitMs,
  } = options
  const results: ScanResult[] = []
  const isTable = format === 'table'

  try {
    if (isTable) {
      console.log(`Scanning ${REGISTER_TYPE_LABELS[type]} from ${startAddress} to ${endAddress}...`)
      console.log()
    }

    const startTime = Date.now()
    let scannedCount = 0
    let isProgressPending = false
    let lastProgressUpdate = 0
    let lastProgressLength = 0

    const showProgress = (total: number): void => {
      isProgressPending = false
      const now = Date.now()
      if (now - lastProgressUpdate < PROGRESS_UPDATE_INTERVAL_MS && scannedCount !== total) return

      const line = formatProgress(scannedCount, total, now - startTime)
      // Spaces overwrite the rest of a longer line before it
      process.stdout.write(`\r${line.padEnd(lastProgressLength)}`)
      lastProgressLength = line.length
      lastProgressUpdate = now
    }

    await scanRegisters({
      transport,
      type,
      startAddress,
      endAddress,
      ...(batchSize !== undefined && { batchSize }),
      ...(getWaitMs !== undefined && { getWaitMs }),
      onProgress: (current, total) => {
        if (!isTable) return
        // The registers of a batch are reported one right after the other. Show the count after
        // the last of them: the count of the first would make the ETA much too long.
        scannedCount = current
        if (!isProgressPending) {
          isProgressPending = true
          queueMicrotask(() => showProgress(total))
        }
      },
      onResult: (result) => {
        results.push(result)
      },
    })

    if (isTable) {
      console.log('\n')
      console.log('Scan complete!')
      console.log()
      console.log(formatSummary(results))
    } else {
      const report = REPORT_FORMATTERS[format](results, {
        type,
        startAddress,
        endAddress,
        batchSize: batchSize ?? DEFAULT_BATCH_SIZE,
        port: port ?? '',
      })

      if (outputFile === undefined) {
        console.log(report)
      } else {
        await writeReportFile(outputFile, report)
        const failed = results.filter((result) => !result.success).length
        console.error(
          `Wrote ${results.length} ${isBitType(type) ? REGISTER_TYPE_LABELS[type] : 'registers'} (${results.length - failed} ok, ${failed} failed) to ${outputFile}`
        )
      }
    }
  } finally {
    await transport.close()
  }
}
