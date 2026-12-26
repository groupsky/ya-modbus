/**
 * CLI orchestrator for register scanning
 */

import { writeFile } from 'node:fs/promises'

import type { Transport } from '@ya-modbus/driver-types'

import { formatProgress, formatSummary } from './console-formatter.js'
import { DEFAULT_BATCH_SIZE, PROGRESS_UPDATE_INTERVAL_MS } from './constants.js'
import { writeEmulatorConfig } from './emulator-config.js'
import { formatJSON } from './json-formatter.js'
import type { OutputFormat } from './output-format.js'
import type { ReadTransport, RegisterType } from './read-tester.js'
import { scanRegisters, type ScanResult } from './register-scanner.js'
import { describeTypes, isBitType } from './register-value.js'
import { formatYAML } from './yaml-formatter.js'

const REPORT_FORMATTERS = { json: formatJSON, yaml: formatYAML }

/**
 * Options for running a profile scan
 */
export interface ProfileScanOptions {
  /** Modbus transport */
  transport: ReadTransport & Pick<Transport, 'close'>
  /** Register type to scan, or several of them */
  type: RegisterType | readonly RegisterType[]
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
  /** Emulator config file to write next to the result, and the slave ID in it */
  emulatorConfig?: { file: string; slaveId: number }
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
    startAddress,
    endAddress,
    batchSize,
    format = 'table',
    outputFile,
    emulatorConfig,
    port,
    getWaitMs,
  } = options
  const types = [...new Set([options.type].flat())]
  const results: ScanResult[] = []
  const isTable = format === 'table'

  try {
    if (isTable) {
      console.log(`Scanning ${describeTypes(types)} from ${startAddress} to ${endAddress}...`)
      console.log()
    }

    const startTime = Date.now()
    let scannedCount = 0
    let isProgressPending = false
    let lastProgressUpdate = 0
    let lastProgressLength = 0

    const total = types.length * (endAddress - startAddress + 1)

    const showProgress = (): void => {
      isProgressPending = false
      const now = Date.now()
      if (now - lastProgressUpdate < PROGRESS_UPDATE_INTERVAL_MS && scannedCount !== total) return

      const line = formatProgress(scannedCount, total, now - startTime)
      // Spaces overwrite the rest of a longer line before it
      process.stdout.write(`\r${line.padEnd(lastProgressLength)}`)
      lastProgressLength = line.length
      lastProgressUpdate = now
    }

    for (const type of types) {
      await scanRegisters({
        transport,
        type,
        startAddress,
        endAddress,
        ...(batchSize !== undefined && { batchSize }),
        ...(getWaitMs !== undefined && { getWaitMs }),
        onProgress: () => {
          if (!isTable) return
          // The registers of a batch are reported one right after the other. Show the count after
          // the last of them: the count of the first would make the ETA much too long.
          scannedCount = results.length
          if (!isProgressPending) {
            isProgressPending = true
            queueMicrotask(showProgress)
          }
        },
        onResult: (result) => {
          results.push(result)
        },
      })
    }

    const writeResult = async (): Promise<void> => {
      if (isTable) {
        console.log('\n')
        console.log('Scan complete!')
        console.log()
        console.log(formatSummary(results))
      } else {
        const report = REPORT_FORMATTERS[format](results, {
          type: types.length === 1 ? (types[0] as RegisterType) : types,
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
            `Wrote ${results.length} ${types.some(isBitType) ? describeTypes(types) : 'registers'} (${results.length - failed} ok, ${failed} failed) to ${outputFile}`
          )
        }
      }
    }

    let configSummary: string | undefined
    const recordValues = async (): Promise<void> => {
      if (emulatorConfig === undefined) return
      configSummary = await writeEmulatorConfig(
        emulatorConfig.file,
        results,
        emulatorConfig.slaveId
      )
    }

    // An error in one of the two outputs must not cost the other one. The config file does not wait
    // for the table, which can be large.
    const errors: Error[] = []
    for (const write of isTable ? [recordValues, writeResult] : [writeResult, recordValues]) {
      await write().catch((error: Error) => errors.push(error))
    }
    if (emulatorConfig !== undefined) {
      // The caller exits right after an error. Wait until the printed result reached a slow pipe.
      await new Promise<void>((resolve) => process.stdout.write('', () => resolve()))
    }
    if (configSummary !== undefined) console.error(configSummary)

    if (errors.length > 1) {
      throw new AggregateError(errors, errors.map(({ message }) => message).join('\n'))
    }
    if (errors[0]) throw errors[0]
  } finally {
    await transport.close()
  }
}
