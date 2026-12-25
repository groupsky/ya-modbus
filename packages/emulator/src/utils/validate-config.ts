/**
 * Checks of the values that a device or a serial transport is configured with
 *
 * The values can come from a flag or a config file, so their types are not certain.
 */

import type { EmulatorConfig } from '../types/config.js'

const MIN_SLAVE_ID = 1
const MAX_SLAVE_ID = 247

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

/**
 * Checks the serial settings that are set. The baud rate is not limited to a list, because
 * adapters support other rates too.
 */
export function validateSerialSettings(config: EmulatorConfig): void {
  const { baudRate, parity, dataBits, stopBits } = config

  if (baudRate !== undefined && (!Number.isInteger(baudRate) || baudRate <= 0)) {
    throw new Error(`Baud rate must be a whole number above 0, got ${show(baudRate)}`)
  }
  if (parity !== undefined && !['none', 'even', 'odd'].includes(parity)) {
    throw new Error(`Parity must be none, even or odd, got ${show(parity)}`)
  }
  if (dataBits !== undefined && ![7, 8].includes(dataBits)) {
    throw new Error(`Data bits must be 7 or 8, got ${show(dataBits)}`)
  }
  if (stopBits !== undefined && ![1, 2].includes(stopBits)) {
    throw new Error(`Stop bits must be 1 or 2, got ${show(stopBits)}`)
  }
}
