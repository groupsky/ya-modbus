import type { DataPoint } from '@ya-modbus/driver-types'
import chalk from 'chalk'

import {
  confirm,
  findWritableDataPoint,
  floatsEqual,
  isReadable,
  parseValue,
  validateValue,
  withDriver,
} from '../utils/commands.js'
import { timestampMatches } from '../utils/timestamp-matches.js'

/**
 * Write command options
 */
export interface WriteOptions {
  // Connection options (RTU)
  port?: string
  baudRate?: number
  dataBits?: number
  parity?: string
  stopBits?: number

  // Connection options (TCP)
  host?: string
  tcpPort?: number

  // Common options
  slaveId?: number
  timeout?: number
  attempts?: number
  retryDelay?: number
  verbose?: boolean

  // Driver options
  driver?: string
  device?: string

  // Write options
  dataPoint: string
  value: string
  yes?: boolean
  verify?: boolean
}

/** Compare a value read back with the written one: floats and clocks need a tolerance */
function matchesWritten(readBack: unknown, written: unknown, dataPoint: DataPoint): boolean {
  switch (dataPoint.type) {
    case 'float':
      return floatsEqual(readBack as number, written as number)
    case 'timestamp':
      return timestampMatches(readBack, written)
    default:
      return readBack === written
  }
}

/**
 * Write command implementation
 *
 * @param options - Command options
 */
export async function writeCommand(options: WriteOptions): Promise<void> {
  await withDriver(options, async (driver) => {
    // Find and validate writable data point
    const dataPoint = findWritableDataPoint(driver, options.dataPoint)

    // Parse and validate value
    const parsedValue = parseValue(options.value, dataPoint)
    validateValue(parsedValue, dataPoint)

    // Show current value if readable and request confirmation
    if (!options.yes) {
      if (isReadable(dataPoint)) {
        try {
          const currentValue = await driver.readDataPoint(options.dataPoint)
          console.log(chalk.cyan(`Current value: ${String(currentValue)}`))
        } catch {
          console.log(chalk.yellow('Could not read current value'))
        }
      }

      console.log(chalk.cyan(`New value: ${String(parsedValue)}`))

      const confirmed = await confirm(
        chalk.bold(`Write ${String(parsedValue)} to ${options.dataPoint}?`)
      )

      if (!confirmed) {
        console.log('Write aborted')
        return
      }
    }

    // Write value
    await driver.writeDataPoint(options.dataPoint, parsedValue)

    console.log(chalk.green(`Successfully wrote ${String(parsedValue)} to ${options.dataPoint}`))

    // Verify if requested
    if (options.verify) {
      if (!isReadable(dataPoint)) {
        console.log(chalk.yellow('Cannot verify write-only data point'))
        return
      }

      try {
        const readValue = await driver.readDataPoint(options.dataPoint)

        const match = matchesWritten(readValue, parsedValue, dataPoint)

        if (match) {
          console.log(chalk.green(`Verification: OK (read back ${String(readValue)})`))
        } else {
          process.exitCode = 1
          console.error(
            chalk.red(
              `Verification: MISMATCH (expected ${String(parsedValue)}, got ${String(readValue)})`
            )
          )
        }
      } catch (error) {
        process.exitCode = 1
        console.error(chalk.red(`Verification failed: ${(error as Error).message}`))
      }
    }
  })
}
