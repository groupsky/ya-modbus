/**
 * Config file for @ya-modbus/emulator, made from the values of a scan
 */

import { writeFile } from 'node:fs/promises'

import { dump } from 'js-yaml'

import { RegisterType } from './read-tester.js'
import type { ScanResult } from './register-scanner.js'
import { decodeValue, describeTypes } from './register-value.js'

/** File names that the emulator can read. It does not know the extensions in capital letters. */
const FILE_NAME = /\.(yaml|yml|json)$/

/** Where the emulator listens. A loopback address and a port that needs no root rights. */
const TRANSPORT = { type: 'tcp', host: '127.0.0.1', port: 5020 }

/** Name of each register type in the emulator config */
const SECTIONS: Record<RegisterType, string> = {
  [RegisterType.Holding]: 'holding',
  [RegisterType.Input]: 'input',
  [RegisterType.Coil]: 'coils',
  [RegisterType.Discrete]: 'discreteInputs',
}

/**
 * Exceptions that say that the device does not have the address: illegal function (it has no
 * registers of this type), illegal data address and illegal data value. Any other exception, for
 * example a busy device, says nothing about the address.
 */
const REFUSALS: ReadonlyArray<number | undefined> = [1, 2, 3]

const HEADER = `# Config for ya-modbus-emulator, made from a scan with ya-modbus-profile.
# Before you share it: the registers of a device can hold its serial number or network settings.
`

/**
 * Check that the emulator can read a file with this name
 *
 * @throws Error if the extension is not .yaml, .yml or .json
 */
export function assertEmulatorConfigName(file: string): void {
  if (!FILE_NAME.test(file)) {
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
function buildEmulatorConfig(
  results: ReadonlyArray<ScanResult>,
  slaveId: number,
  refuseUnknownAddresses: boolean
): object {
  const registers: Record<string, Record<number, number | boolean>> = {}
  for (const { type, address, success, value } of results) {
    if (success && value) {
      const section = (registers[SECTIONS[type]] ??= {})
      section[address] = decodeValue(type, value)
    }
  }
  const device = { slaveId, ...(refuseUnknownAddresses && { refuseUnknownAddresses }), registers }
  return { transport: TRANSPORT, devices: [device] }
}

/**
 * Name the addresses of scan results, for example `holding registers 0-3, 7 and coils 2`
 */
function describeAddresses(results: ReadonlyArray<ScanResult>): string {
  const types = [...new Set(results.map(({ type }) => type))]
  return types
    .map((type) => {
      const ranges: Array<{ first: number; last: number }> = []
      for (const { address } of results.filter((result) => result.type === type)) {
        const range = ranges.at(-1)
        if (range?.last === address - 1) {
          range.last = address
        } else {
          ranges.push({ first: address, last: address })
        }
      }
      const texts = ranges.map(({ first, last }) => (first === last ? first : `${first}-${last}`))
      return `${describeTypes([type])} ${texts.join(', ')}`
    })
    .join(' and ')
}

function toYaml(config: object): string {
  // js-yaml puts the addresses in quotes, because keys of an object are strings
  return HEADER + dump(config).replace(/^( +)'(\d+)':/gm, '$1$2:')
}

/**
 * Write the values of a scan to a config file that the emulator starts with
 *
 * When the device refused an address, the emulated device refuses every address that is not in
 * the file.
 *
 * @param file - Path of the config file. Its extension sets the format, YAML or JSON.
 * @param results - Scan results. Addresses that could not be read are left out.
 * @param slaveId - Slave ID of the emulated device
 * @returns Summary for the user: what is in the file, and what is not
 * @throws Error if no address could be read, or the file cannot be written
 */
export async function writeEmulatorConfig(
  file: string,
  results: ReadonlyArray<ScanResult>,
  slaveId: number
): Promise<string> {
  const count = results.filter((result) => result.success).length
  if (count === 0) {
    throw new Error(`No address could be read, so there is no emulator config to write to ${file}`)
  }

  const failures = results.filter((result) => !result.success)
  const others = failures.filter(({ exceptionCode }) => !REFUSALS.includes(exceptionCode))
  const refused = failures.length - others.length

  const config = buildEmulatorConfig(results, slaveId, refused > 0)
  const text = file.endsWith('.json') ? `${JSON.stringify(config, null, 2)}\n` : toYaml(config)
  try {
    await writeFile(file, text)
  } catch (error) {
    // A failed write always fails with a system error, which has a message
    throw new Error(`Cannot write to ${file}: ${(error as Error).message}`, { cause: error })
  }

  return [
    `Wrote an emulator config with ${count} values to ${file}`,
    ...(refused > 0
      ? [`Refused by the device: ${refused}. The emulator refuses every address not in the file`]
      : []),
    ...(others.length > 0
      ? [
          `Failed for another reason and left out: ${describeAddresses(others)}. ` +
            `The emulator ${refused > 0 ? 'refuses them too' : 'answers 0 for them'}`,
        ]
      : []),
  ].join('. ')
}
