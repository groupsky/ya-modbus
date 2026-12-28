/**
 * Values of the register types: 16-bit registers, and the bits of coils and discrete inputs
 */

import { BYTES_PER_REGISTER } from './constants.js'
import { RegisterType } from './read-tester.js'

/** What the addresses of a register type are called */
const REGISTER_TYPE_LABELS: Record<RegisterType, string> = {
  [RegisterType.Holding]: 'holding registers',
  [RegisterType.Input]: 'input registers',
  [RegisterType.Coil]: 'coils',
  [RegisterType.Discrete]: 'discrete inputs',
}

/**
 * Whether an address of this type holds one bit instead of a 16-bit register
 */
export function isBitType(type: RegisterType): boolean {
  return type === RegisterType.Coil || type === RegisterType.Discrete
}

/**
 * Name a set of register types, for example `holding registers and coils`
 */
export function describeTypes(types: readonly RegisterType[]): string {
  const labels = types.map((type) => REGISTER_TYPE_LABELS[type])
  return [labels.slice(0, -1).join(', '), ...labels.slice(-1)].filter(Boolean).join(' and ')
}

/**
 * Take one value out of the data of a read response
 *
 * @param type - Register type
 * @param data - Data of the response
 * @param index - Position of the value in the read, 0 is the first one
 * @returns 2 bytes for a register, 1 byte (0 or 1) for a coil or discrete input
 */
export function extractValue(type: RegisterType, data: Buffer, index: number): Buffer {
  if (isBitType(type)) {
    // The first value is the lowest bit of the first byte
    return Buffer.from([(data.readUInt8(index >> 3) >> (index & 7)) & 1])
  }
  return data.subarray(index * BYTES_PER_REGISTER, (index + 1) * BYTES_PER_REGISTER)
}

/**
 * Read the value of a scan result: a number for a register, true or false for a bit
 */
export function decodeValue(type: RegisterType, value: Buffer): number | boolean {
  return isBitType(type) ? value.readUInt8(0) !== 0 : value.readUInt16BE(0)
}

/**
 * Format the value of a scan result for the table: hex for a register, true or false for a bit
 */
export function formatValue(type: RegisterType, value: Buffer): string {
  return isBitType(type) ? String(decodeValue(type, value)) : value.toString('hex').toUpperCase()
}
