/**
 * Config file for @ya-modbus/emulator, made from the values of a scan
 */

import { writeFile } from 'node:fs/promises'
import { extname } from 'node:path'

import { dump } from 'js-yaml'

import { RegisterType } from './read-tester.js'
import type { ScanResult } from './register-scanner.js'
import { decodeValue } from './register-value.js'

/** File name extensions that the emulator can read */
const EXTENSIONS = ['.yaml', '.yml', '.json']

/** Where the emulator listens. A loopback address and a port that needs no root rights. */
const TRANSPORT = { type: 'tcp', host: '127.0.0.1', port: 5020 }

/** Name of each register type in the emulator config */
const SECTIONS: Record<RegisterType, string> = {
  [RegisterType.Holding]: 'holding',
  [RegisterType.Input]: 'input',
  [RegisterType.Coil]: 'coils',
  [RegisterType.Discrete]: 'discreteInputs',
}

const HEADER = `# Config for ya-modbus-emulator, made from a scan with ya-modbus-profile.
# Before you share it: the registers of a device can hold its serial number or network settings.
`

/**
 * Check that the emulator can read a file with this name
 *
 * @throws Error if the extension is not .yaml, .yml or .json
 */
export function assertEmulatorConfigName(file: string): void {
  // The emulator compares the extension in lower case only
  if (!EXTENSIONS.includes(extname(file))) {
    throw new Error(
      `The emulator cannot read a config file named "${file}". Use a .yaml, .yml or .json file name`
    )
  }
}

/**
 * Build the emulator config: one device with the values that could be read
 *
 * It has no connection details of the device. The slave ID is in it, because a driver uses it.
 */
function buildEmulatorConfig(results: ReadonlyArray<ScanResult>, slaveId: number): object {
  const registers: Record<string, Record<number, number | boolean>> = {}
  for (const { type, address, success, value } of results) {
    if (success && value) {
      const section = (registers[SECTIONS[type]] ??= {})
      section[address] = decodeValue(type, value)
    }
  }
  return { transport: TRANSPORT, devices: [{ slaveId, registers }] }
}

function toYaml(config: object): string {
  // js-yaml puts the addresses in quotes, because keys of an object are strings
  return HEADER + dump(config).replace(/^( +)'(\d+)':/gm, '$1$2:')
}

/**
 * Write the values of a scan to a config file that the emulator starts with
 *
 * @param file - Path of the config file. Its extension sets the format, YAML or JSON.
 * @param results - Scan results. Addresses that could not be read are left out.
 * @param slaveId - Slave ID of the emulated device
 * @returns Number of values in the file
 * @throws Error if no address could be read, or the file cannot be written
 */
export async function writeEmulatorConfig(
  file: string,
  results: ReadonlyArray<ScanResult>,
  slaveId: number
): Promise<number> {
  const count = results.filter((result) => result.success).length
  if (count === 0) {
    throw new Error(`No address could be read, so there is no emulator config to write to ${file}`)
  }

  const config = buildEmulatorConfig(results, slaveId)
  const text = extname(file) === '.json' ? `${JSON.stringify(config, null, 2)}\n` : toYaml(config)
  try {
    await writeFile(file, text)
  } catch (error) {
    // A failed write always fails with a system error, which has a message
    throw new Error(`Cannot write to ${file}: ${(error as Error).message}`, { cause: error })
  }
  return count
}
