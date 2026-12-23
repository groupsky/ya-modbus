export function checkWriteEcho(
  address: number,
  expected: number | boolean,
  receivedAddress: number,
  received: number | boolean
): void {
  if (address !== receivedAddress || expected !== received) {
    throw new Error(
      `Wrong write echo: expected ${address}=${expected}, got ${receivedAddress}=${received}`
    )
  }
}

/**
 * Reject a register value that is not a number. modbus-serial would write 0.
 *
 * @param address - Register address
 * @param value - Value to write
 */
export function checkRegisterValue(address: number, value: number): void {
  if (Number.isNaN(Number(value))) {
    throw new Error(`Cannot write ${value} to register ${address}: not a number`)
  }
}
