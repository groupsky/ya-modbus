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
