#!/usr/bin/env node
/**
 * CLI interface for Modbus emulator
 */

import { getCallerPackageInfo } from '@ya-modbus/driver-loader'
import { Command } from 'commander'

import { ModbusEmulator } from './emulator.js'
import type { EmulatorConfig } from './types/config.js'
import { loadConfig } from './utils/config-loader.js'

interface CliOptions {
  config?: string
  transport?: string
  port?: string
  host?: string
  baudRate?: number | string
  parity?: string
  lock?: boolean
  slaveId?: number | string
  verbose?: boolean
  quiet?: boolean
}

/**
 * Reads a flag that is a number. Any other text stays as it is, so that the emulator rejects it
 * with a message that shows it. parseInt would read "9600abc" as 9600.
 */
function parseWholeNumber(text: string): number | string {
  return /^\d+$/.test(text) ? Number(text) : text
}

const program = new Command()

program
  .name('ya-modbus-emulator')
  .description('Modbus device emulator for testing drivers without physical hardware')
  .version(getCallerPackageInfo().version)

program
  .option('-c, --config <file>', 'Configuration file (YAML or JSON)')
  .option('-t, --transport <type>', 'Transport type: tcp|rtu|memory')
  .option('-p, --port <port>', 'TCP port number or serial port path')
  .option('-H, --host <host>', 'TCP bind host (required with --transport tcp when using flags)')
  .option('-b, --baud-rate <rate>', 'Serial baud rate (default: 9600)', parseWholeNumber)
  .option('--parity <type>', 'Serial parity: none|even|odd (default: none)')
  .option('--no-lock', 'Disable serial port locking (enabled by default)')
  .option('-s, --slave-id <id>', 'Slave ID, 1-247 (required if no config file)', parseWholeNumber)
  .option('-v, --verbose', 'Enable verbose logging')
  .option('-q, --quiet', 'Hide info messages. Errors and the request log of --verbose still print')

program.parse()

// Type assertion needed for TypeScript strict mode with noUncheckedIndexedAccess
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
const options = program.opts() as CliOptions

/**
 * Main CLI entry point
 */
async function main(): Promise<void> {
  try {
    // Load configuration
    let config: EmulatorConfig
    let devices: Array<{ slaveId: number }> = []

    if (options.config !== undefined) {
      // Load from config file
      const fileConfig = await loadConfig(options.config)

      // Build config object only with defined properties (exactOptionalPropertyTypes)
      config = {
        transport: fileConfig.transport.type,
        ...(fileConfig.transport.port !== undefined && { port: fileConfig.transport.port }),
        ...(fileConfig.transport.host !== undefined && { host: fileConfig.transport.host }),
        ...(fileConfig.transport.maxConnections !== undefined && {
          maxConnections: fileConfig.transport.maxConnections,
        }),
        ...(fileConfig.transport.baudRate !== undefined && {
          baudRate: fileConfig.transport.baudRate,
        }),
        ...(fileConfig.transport.parity !== undefined && { parity: fileConfig.transport.parity }),
        ...(fileConfig.transport.dataBits !== undefined && {
          dataBits: fileConfig.transport.dataBits,
        }),
        ...(fileConfig.transport.stopBits !== undefined && {
          stopBits: fileConfig.transport.stopBits,
        }),
        ...(fileConfig.transport.lock !== undefined && { lock: fileConfig.transport.lock }),
        ...(options.verbose === true && { verbose: true }),
      }

      devices = fileConfig.devices
    } else {
      // Build from CLI args
      if (options.transport === undefined) {
        console.error('Error: --transport is required when not using --config')
        process.exit(1)
      }

      if (options.slaveId === undefined) {
        console.error('Error: --slave-id is required when not using --config')
        process.exit(1)
      }

      if (options.transport === 'tcp' && !options.host) {
        console.error('Error: --host is required with --transport tcp')
        process.exit(1)
      }

      const { port } = options
      config = {
        transport: options.transport as 'tcp' | 'rtu' | 'memory',
        ...(port !== undefined && {
          port: options.transport === 'tcp' ? parseWholeNumber(port) : port,
        }),
        ...(options.host !== undefined && { host: options.host }),
        ...(options.baudRate !== undefined && { baudRate: options.baudRate as number }),
        ...(options.parity !== undefined && {
          parity: options.parity as 'none' | 'even' | 'odd',
        }),
        ...(typeof options.lock === 'boolean' && { lock: options.lock }),
        ...(options.verbose === true && { verbose: true }),
      }

      devices = [{ slaveId: options.slaveId as number }]
    }

    // Create emulator
    const emulator = new ModbusEmulator(config)

    // Add devices
    for (const deviceConfig of devices) {
      emulator.addDevice(deviceConfig)
    }

    // Start emulator
    await emulator.start()

    if (options.quiet !== true) {
      console.log('[INFO] Starting Modbus emulator...')
      console.log(
        `[INFO] Transport: ${config.transport.toUpperCase()} on ${emulator.getTcpPort() ?? config.port ?? 'memory'}`
      )
      console.log(`[INFO] Devices: ${devices.length}`)
      devices.forEach((device) => {
        console.log(`[INFO]   - Slave ID ${device.slaveId}`)
      })
      console.log('[INFO] Emulator started successfully')
      console.log('[INFO] Press Ctrl+C to stop')
    }

    // Handle shutdown
    const shutdown = async (): Promise<void> => {
      if (options.quiet !== true) {
        console.log('\n[INFO] Shutting down...')
      }
      await emulator.stop()
      if (options.quiet !== true) {
        console.log('[INFO] Emulator stopped')
      }
      process.exit(0)
    }

    process.on('SIGINT', () => {
      void shutdown()
    })
    process.on('SIGTERM', () => {
      void shutdown()
    })
  } catch (error) {
    console.error('[ERROR]', error instanceof Error ? error.message : String(error))
    process.exit(1)
  }
}

export { main }
