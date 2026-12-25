/**
 * Checks of the values that a device or a serial transport is configured with
 *
 * The values can come from a flag or a config file, so their types are not certain.
 */

import type { EmulatorConfig } from '../types/config.js'

const MIN_SLAVE_ID = 1
const MAX_SLAVE_ID = 247
const DEFAULTS = { baudRate: 9600, parity: 'none', dataBits: 8, stopBits: 1 } as const

// Shows a string with quotes, so that "9600" is not taken for the number 9600
function show(value: unknown): string {
  return typeof value === 'string' ? JSON.stringify(value) : String(value)
}

export function validateSlaveId(slaveId: unknown): void {
  if (
    !Number.isInteger(slaveId) ||
    (slaveId as number) < MIN_SLAVE_ID ||
    (slaveId as number) > MAX_SLAVE_ID
  ) {
    throw new Error(
      `Slave ID must be a whole number from ${MIN_SLAVE_ID} to ${MAX_SLAVE_ID}, got ${show(slaveId)}`
    )
  }
}

export function validateTcpPort(port: unknown): asserts port is number {
  if (!Number.isInteger(port) || (port as number) < 0 || (port as number) > 65535) {
    throw new Error(
      `TCP port must be a whole number from 0 to 65535 (0 picks a free port), got ${show(port)}`
    )
  }
}

export function validateMaxConnections(maxConnections: unknown): void {
  if (!Number.isInteger(maxConnections) || (maxConnections as number) < 1) {
    throw new Error(
      `Maximum number of connections must be a whole number of 1 or more, got ${show(maxConnections)}`
    )
  }
}

/**
 * Checks the serial settings that are set. The baud rate is not limited to a list, because
 * adapters support other rates too.
 */
export function validateSerialSettings(config: EmulatorConfig): void {
  // An empty key in a YAML config file is null. It means the default, like a key that is not there.
  const baudRate = config.baudRate ?? DEFAULTS.baudRate
  const parity = config.parity ?? DEFAULTS.parity
  const dataBits = config.dataBits ?? DEFAULTS.dataBits
  const stopBits = config.stopBits ?? DEFAULTS.stopBits

  if (!Number.isInteger(baudRate) || baudRate <= 0) {
    throw new Error(`Baud rate must be a whole number above 0, got ${show(baudRate)}`)
  }
  if (!['none', 'even', 'odd'].includes(parity)) {
    throw new Error(`Parity must be none, even or odd, got ${show(parity)}`)
  }
  if (![7, 8].includes(dataBits)) {
    throw new Error(`Data bits must be 7 or 8, got ${show(dataBits)}`)
  }
  if (![1, 2].includes(stopBits)) {
    throw new Error(`Stop bits must be 1 or 2, got ${show(stopBits)}`)
  }
}
