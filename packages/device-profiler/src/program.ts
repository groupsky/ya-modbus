#!/usr/bin/env node

/**
 * CLI program for device profiler
 */

import { resolve } from 'node:path'

import { getCallerPackageInfo } from '@ya-modbus/driver-loader'
import type { DataBits, Parity, StopBits } from '@ya-modbus/driver-types'
import { createTransport } from '@ya-modbus/transport'
import { Command, Option } from 'commander'

import { runProfileScan } from './cli.js'
import { MAX_PORT, MIN_PORT } from './constants.js'
import { assertEmulatorConfigName } from './emulator-config.js'
import { assertOutputWritable } from './output-file.js'
import { OUTPUT_FORMATS, resolveOutput, type OutputFormat } from './output-format.js'
import { RegisterType } from './read-tester.js'
import { parseInteger, validateOptions } from './validation.js'

interface CliOptions {
  port: string
  slaveId: number
  type: RegisterType[]
  start: number
  end: number
  batch: number
  baud: number
  parity: Parity
  dataBits: DataBits
  stopBits: StopBits
  timeout: number
  format?: OutputFormat
  output?: string
  emulatorConfig?: string
}

export const program = new Command()

program
  .name('ya-modbus-profile')
  .description('Profile Modbus devices by scanning register ranges')
  .version(getCallerPackageInfo().version)
  .requiredOption('--port <port>', 'Serial port (e.g., /dev/ttyUSB0) or TCP host:port')
  .requiredOption('--slave-id <id>', 'Modbus slave ID (1-247)', parseInteger)
  .addOption(
    new Option('--type <types...>', 'Register type, or several with a space between them')
      .choices(Object.values(RegisterType))
      .default([RegisterType.Holding], 'holding')
  )
  .option('--start <address>', 'Start register address', parseInteger, 0)
  .option('--end <address>', 'End register address', parseInteger, 100)
  .option(
    '--batch <size>',
    'Batch size for reads: up to 125 registers, or 2000 coils or discrete inputs. Timing is the average of a batch; use 1 for the time of each register',
    parseInteger,
    10
  )
  .option('--baud <rate>', 'Baud rate for RTU', parseInteger, 9600)
  .addOption(
    new Option('--parity <parity>', 'Parity for RTU')
      .choices(['none', 'even', 'odd'])
      .default('none')
  )
  .option('--data-bits <bits>', 'Data bits for RTU', parseInteger, 8)
  .option('--stop-bits <bits>', 'Stop bits for RTU', parseInteger, 1)
  .option('--timeout <ms>', 'Response timeout in milliseconds', parseInteger, 1000)
  .addOption(
    new Option(
      '-f, --format <format>',
      'Output format: table, json or yaml (default: table, or taken from the --output file extension)'
    ).choices(OUTPUT_FORMATS)
  )
  .option('--output <file>', 'Write the result to a json or yaml file instead of printing it')
  .option(
    '--emulator-config <file>',
    'Also write the values to a yaml or json config file that ya-modbus-emulator starts with'
  )
  .action(async (options: CliOptions) => {
    try {
      validateOptions(options)

      const output = resolveOutput(options.format, options.output)
      if (output.file !== undefined) {
        await assertOutputWritable(output.file)
      }
      if (options.emulatorConfig !== undefined) {
        assertEmulatorConfigName(options.emulatorConfig)
        if (output.file !== undefined && resolve(output.file) === resolve(options.emulatorConfig)) {
          throw new Error('--output and --emulator-config must be two different files')
        }
        await assertOutputWritable(options.emulatorConfig)
      }

      let transport: Awaited<ReturnType<typeof createTransport>>
      // On a serial port, the request after a timeout waits until no late reply can come
      let waitMs = 0

      if (options.port.includes(':')) {
        const parts = options.port.split(':')
        const host = parts[0]
        const portStr = parts[1]
        if (!host || !portStr) {
          throw new Error('Invalid TCP address format. Expected host:port')
        }
        const port = parseInt(portStr, 10)
        if (isNaN(port) || port < MIN_PORT || port > MAX_PORT) {
          throw new Error(
            `Invalid port number: ${portStr}. Must be between ${MIN_PORT} and ${MAX_PORT}`
          )
        }
        transport = await createTransport({
          host,
          port,
          slaveId: options.slaveId,
          timeout: options.timeout,
        })
      } else {
        transport = await createTransport({
          port: options.port,
          baudRate: options.baud,
          dataBits: options.dataBits,
          parity: options.parity,
          stopBits: options.stopBits,
          slaveId: options.slaveId,
          timeout: options.timeout,
          onLateReplyWait: (ms) => {
            waitMs += ms
          },
        })
      }

      await runProfileScan({
        transport,
        type: options.type,
        startAddress: options.start,
        endAddress: options.end,
        batchSize: options.batch,
        format: output.format,
        ...(output.file !== undefined && { outputFile: output.file }),
        ...(options.emulatorConfig !== undefined && {
          emulatorConfig: { file: options.emulatorConfig, slaveId: options.slaveId },
        }),
        port: options.port,
        getWaitMs: () => waitMs,
      })
    } catch (error) {
      console.error('Error:', error instanceof Error ? error.message : String(error))
      process.exit(1)
    }
  })
