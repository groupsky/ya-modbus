#!/usr/bin/env node

import { getCallerPackageInfo } from '@ya-modbus/driver-loader'
import { Command, Option } from 'commander'

import { discoverCommand, type DiscoverOptions } from './commands/discover.js'
import { listDevicesCommand, type ListDevicesOptions } from './commands/list-devices.js'
import { readCommand, type ReadOptions } from './commands/read.js'
import { showDefaultsCommand, type ShowDefaultsOptions } from './commands/show-defaults.js'
import { writeCommand, type WriteOptions } from './commands/write.js'
import { collectOption } from './utils/collect-option.js'
import { parseWholeNumberOption } from './utils/parse-whole-number-option.js'

/**
 * Add common connection and driver options to a command
 *
 * @param command - Commander.js command instance
 * @returns The command with connection options added
 */
function addConnectionOptions(command: Command): Command {
  return (
    command
      // Driver Options
      .optionsGroup('Driver Options:')
      .option(
        '-d, --driver <package>',
        'Driver package name (e.g., @ya-modbus/driver-xymd1) or short name (e.g., xymd1). Use "show-defaults" to see driver config'
      )
      .option(
        '--device <key>',
        'Device key for multi-device drivers. Use "list-devices" to see available devices'
      )

      // Connection Options
      .optionsGroup('Connection Options:')
      .option(
        '-s, --slave-id <id>',
        'Modbus slave ID (1-247). Uses driver default if not specified (RTU only)',
        parseWholeNumberOption
      )
      .option(
        '--timeout <ms>',
        'Response timeout in milliseconds (default: 1000)',
        parseWholeNumberOption
      )
      .option(
        '--attempts <n>',
        'Times each request is sent before it fails (default: 3, use 1 for no retry)',
        parseWholeNumberOption
      )
      .option(
        '--retry-delay <ms>',
        'Pause between attempts in milliseconds (default: 100)',
        parseWholeNumberOption
      )
      .option('--verbose', 'Print the loaded driver and each retry of a failed request')

      // RTU Connection
      .optionsGroup('RTU Connection (choose this OR TCP):')
      .option('-p, --port <path>', 'Serial port for RTU (e.g., /dev/ttyUSB0, COM3)')
      .option(
        '-b, --baud-rate <rate>',
        'Baud rate (RTU only). Uses driver default if not specified',
        parseWholeNumberOption
      )
      .option(
        '--parity <type>',
        'Parity: none, even, odd (RTU only). Uses driver default if not specified'
      )
      .option(
        '--data-bits <bits>',
        'Data bits: 7 or 8 (RTU only). Uses driver default if not specified',
        parseWholeNumberOption
      )
      .option(
        '--stop-bits <bits>',
        'Stop bits: 1 or 2 (RTU only). Uses driver default if not specified',
        parseWholeNumberOption
      )

      // TCP Connection
      .optionsGroup('TCP Connection (choose this OR RTU):')
      .option('--host <host>', 'TCP host for Modbus TCP (e.g., 192.168.1.100)')
      .option('--tcp-port <port>', 'TCP port (default: 502)', parseWholeNumberOption)
  )
}

/** Create the output format option of the commands that print data */
function createFormatOption(): Option {
  return new Option('-f, --format <type>', 'Output format')
    .choices(['table', 'json'])
    .default('table')
}

const program = new Command()

program
  .name('ya-modbus')
  .description('CLI tool for testing and developing Modbus device drivers')
  .version(getCallerPackageInfo().version)
  .addHelpText(
    'after',
    `
Examples:
  $ ya-modbus read --port /dev/ttyUSB0 --slave-id 1 --driver @ya-modbus/driver-xymd1 --all
  $ ya-modbus write --host 192.168.1.100 --slave-id 1 --data-point voltage --value 220
  $ ya-modbus discover --port /dev/ttyUSB0 --strategy quick
  $ ya-modbus show-defaults --driver @ya-modbus/driver-xymd1
    `
  )

// Device Operations
program.commandsGroup('Device Operations:')

// Read command
addConnectionOptions(program.command('read').description('Read data points from device'))
  .optionsGroup('Data Selection:')
  .option('--data-point <id...>', 'Data point ID(s) to read')
  .option('--all', 'Read all readable data points')
  .optionsGroup('Output Options:')
  .addOption(createFormatOption())
  .addHelpText(
    'after',
    '\nUse --verbose to show the loaded driver and retries. YA_MODBUS_DEBUG is for the MQTT bridge only.'
  )
  .action(async (options: ReadOptions) => {
    try {
      await readCommand(options)
    } catch (error) {
      console.error(`Error: ${(error as Error).message}`)
      process.exit(1)
    }
  })

// Write command
addConnectionOptions(program.command('write').description('Write data point to device'))
  .optionsGroup('Data Options:')
  .requiredOption('--data-point <id>', 'Data point ID to write')
  .requiredOption('--value <value>', 'Value to write')
  .optionsGroup('Write Options:')
  .option('-y, --yes', 'Skip confirmation prompt')
  .option('--verify', 'Read back and verify written value')
  .action(async (options: WriteOptions) => {
    try {
      await writeCommand(options)
    } catch (error) {
      console.error(`Error: ${(error as Error).message}`)
      process.exit(1)
    }
  })

// Device Discovery
program.commandsGroup('Device Discovery:')

// Discover command
program
  .command('discover')
  .description('Discover Modbus devices on serial port by scanning slave IDs and parameters')
  .optionsGroup('Connection:')
  .requiredOption('-p, --port <path>', 'Serial port for RTU (e.g., /dev/ttyUSB0, COM3)')
  .optionsGroup('Driver Options:')
  .option(
    '-d, --driver <package>',
    'Driver package name or short name, e.g. xymd1 (auto-detects from cwd if not specified)'
  )
  .optionsGroup('Discovery Options:')
  .option(
    '--strategy <type>',
    'Discovery strategy: quick (driver params) or thorough (all params)',
    'quick'
  )
  .option(
    '--timeout <ms>',
    'Response timeout in milliseconds (default: 1000)',
    parseWholeNumberOption
  )
  .option(
    '--delay <ms>',
    'Delay between attempts in milliseconds (default: 100)',
    parseWholeNumberOption
  )
  .option(
    '--max-devices <count>',
    'Maximum number of devices to find (default: 1, use 0 for unlimited)',
    parseWholeNumberOption
  )
  .option(
    '--id <spec>',
    'Limit search to specific slave IDs (e.g., "1,2,3-5"). Dramatically reduces scan time. Can be specified multiple times',
    collectOption
  )
  .option(
    '--parity <spec>',
    'Limit search to specific parities (e.g., "none,even"). Can be specified multiple times',
    collectOption
  )
  .option(
    '--baud-rate <spec>',
    'Limit search to specific baud rates (e.g., "9600,19200" or "9600-38400"). Can be specified multiple times',
    collectOption
  )
  .optionsGroup('Output Options:')
  .option('--verbose', 'Show detailed progress with current parameters being tested')
  .option('--silent', 'Suppress all output except final result (useful for scripts)')
  .addOption(createFormatOption())
  .action(async (options: DiscoverOptions) => {
    try {
      await discoverCommand(options)
    } catch (error) {
      console.error(`Error: ${(error as Error).message}`)
      process.exit(1)
    }
  })

// Driver Utilities
program.commandsGroup('Driver Utilities:')

// List devices command
program
  .command('list-devices')
  .description('List supported devices from driver DEVICES registry')
  .optionsGroup('Driver Options:')
  .option(
    '-d, --driver <package>',
    'Driver package name or short name, e.g. xymd1 (auto-detects from cwd if not specified)'
  )
  .optionsGroup('Output Options:')
  .addOption(createFormatOption())
  .action(async (options: ListDevicesOptions) => {
    try {
      await listDevicesCommand(options)
    } catch (error) {
      console.error(`Error: ${(error as Error).message}`)
      process.exit(1)
    }
  })

// Show defaults command
program
  .command('show-defaults')
  .description('Show driver DEFAULT_CONFIG and SUPPORTED_CONFIG')
  .optionsGroup('Driver Options:')
  .option(
    '-d, --driver <package>',
    'Driver package name or short name, e.g. xymd1 (auto-detects from cwd if not specified)'
  )
  .optionsGroup('Output Options:')
  .addOption(createFormatOption())
  .action(async (options: ShowDefaultsOptions) => {
    try {
      await showDefaultsCommand(options)
    } catch (error) {
      console.error(`Error: ${(error as Error).message}`)
      process.exit(1)
    }
  })

export { program }
