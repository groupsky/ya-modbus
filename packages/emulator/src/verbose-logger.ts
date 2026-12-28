/**
 * Verbose logger for Modbus operations
 */

import { GATEWAY_TARGET_DEVICE_FAILED, ILLEGAL_FUNCTION } from './utils/modbus-protocol-helpers.js'

// Exceptions that the emulator answers with
const EXCEPTION_NAMES: Record<number, string> = {
  [ILLEGAL_FUNCTION]: 'Illegal Function',
  0x02: 'Illegal Data Address',
  0x03: 'Illegal Data Value',
  [GATEWAY_TARGET_DEVICE_FAILED]: 'no device with this slave ID',
}

// Function codes with an address in bytes 2-3. Bytes 4-5 are the count, or the value of a write to
// a single address.
const COUNT_FUNCTIONS = [0x01, 0x02, 0x03, 0x04, 0x0f, 0x10]
const SINGLE_WRITE_FUNCTIONS = [0x05, 0x06]

export class VerboseLogger {
  constructor(private enabled: boolean) {}

  logRead(
    slaveId: number,
    functionCode: number,
    address: number,
    count: number,
    response: Buffer
  ): void {
    if (!this.enabled) {
      return
    }

    const values =
      functionCode === 0x01 || functionCode === 0x02
        ? this.parseBitResponse(response, count)
        : this.parseReadResponse(response)
    const formattedValues = this.formatValues(values)
    console.log(this.formatMessage('READ', slaveId, functionCode, address, count, formattedValues))
  }

  logWrite(
    slaveId: number,
    functionCode: number,
    address: number,
    count: number,
    values: number[]
  ): void {
    if (!this.enabled) {
      return
    }

    const formattedValues = this.formatValues(values)
    console.log(this.formatMessage('WRITE', slaveId, functionCode, address, count, formattedValues))
  }

  /** Log a request that gets an exception response */
  logException(slaveId: number, request: Buffer, exceptionCode: number): void {
    if (!this.enabled) {
      return
    }

    const name = EXCEPTION_NAMES[exceptionCode] ?? 'unknown exception'
    console.log(
      `[VERBOSE] EXCEPTION ${this.formatRequest(slaveId, request)} code=${this.formatHex(exceptionCode, 2)} (${name})`
    )
  }

  /** Log a request that the device does not answer because it comes too soon after another slave */
  logIgnored(slaveId: number, request: Buffer): void {
    if (!this.enabled) {
      return
    }

    console.log(
      `[VERBOSE] IGNORED ${this.formatRequest(slaveId, request)} (too soon after another slave)`
    )
  }

  /** Log an answered Read Device Identification request */
  logIdentify(slaveId: number): void {
    if (!this.enabled) {
      return
    }

    console.log(`[VERBOSE] IDENTIFY slave=${slaveId}`)
  }

  /**
   * Log an error of a transport that does not stop the emulator, such as a client that
   * resets its connection.
   */
  logError(source: string, err: Error): void {
    if (!this.enabled) {
      return
    }

    console.error(`[VERBOSE] ERROR ${source}: ${err.message}`)
  }

  private formatHex(value: number, width: number): string {
    return `0x${value.toString(16).toUpperCase().padStart(width, '0')}`
  }

  // Leaves out what a request that is too short or of an unknown function does not tell
  private formatRequest(slaveId: number, request: Buffer): string {
    const parts = [`slave=${slaveId}`]
    const functionCode = request[1]
    if (functionCode !== undefined) {
      parts.push(`func=${this.formatHex(functionCode, 2)}`)
      const isSingleWrite = SINGLE_WRITE_FUNCTIONS.includes(functionCode)
      if ((isSingleWrite || COUNT_FUNCTIONS.includes(functionCode)) && request.length >= 6) {
        parts.push(`addr=${this.formatHex(request.readUInt16BE(2), 4)}`)
        parts.push(`count=${isSingleWrite ? 1 : request.readUInt16BE(4)}`)
      }
    }
    return parts.join(' ')
  }

  private formatValues(values: number[]): string {
    return values.map((v) => this.formatHex(v, 4)).join(', ')
  }

  private formatMessage(
    operation: 'READ' | 'WRITE',
    slaveId: number,
    functionCode: number,
    address: number,
    count: number,
    formattedValues: string
  ): string {
    return `[VERBOSE] ${operation} slave=${slaveId} func=${this.formatHex(functionCode, 2)} addr=${this.formatHex(address, 4)} count=${count} values=[${formattedValues}]`
  }

  // Response format: [slaveId, functionCode, byteCount, ...data], the lowest address in the
  // least significant bit of the first data byte. Gives one value, 0 or 1, per bit.
  private parseBitResponse(response: Buffer, count: number): number[] {
    const values: number[] = []
    for (let i = 0; i < count; i++) {
      const byte = response[3 + (i >> 3)]
      if (byte === undefined) {
        break
      }
      values.push((byte >> (i & 7)) & 1)
    }
    return values
  }

  private parseReadResponse(response: Buffer): number[] {
    // Response format: [slaveId, functionCode, byteCount, ...data]
    if (response.length < 3) {
      return []
    }

    const byteCount = response[2]
    if (byteCount === undefined || response.length < 3 + byteCount) {
      // Attempt to parse what we have
      const values: number[] = []
      for (let i = 3; i < response.length; i += 2) {
        if (i + 1 < response.length) {
          values.push(response.readUInt16BE(i))
        }
      }
      return values
    }

    const registerCount = byteCount / 2
    const values: number[] = []

    for (let i = 0; i < registerCount; i++) {
      const offset = 3 + i * 2
      if (offset + 1 < response.length) {
        values.push(response.readUInt16BE(offset))
      }
    }

    return values
  }
}
