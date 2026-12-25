/**
 * Read data points in blocks of registers
 */

/** Registers that are read with one request */
export interface RegisterBlock {
  /** Address of the first register */
  address: number
  /** Number of registers */
  count: number
}

/** Where the value of a data point is and how to decode it */
export interface BlockRegister {
  /** The block with the register. Data points of one request share the same object */
  block: RegisterBlock
  /** Address of the first register of the value */
  register: number
  /** Decode the value from the block buffer; `offset` is the byte offset of the register */
  decode: (buffer: Buffer, offset: number) => unknown
}

const BYTES_PER_REGISTER = 2

/**
 * Read each needed block once and decode the requested data points
 *
 * The blocks are read one after the other, in the order in which the data points need them.
 *
 * @param ids - IDs of the data points to read
 * @param registers - Register of each data point ID
 * @param readBlock - Read function of the transport, for input or holding registers
 * @returns Decoded values by data point ID
 * @throws Error if an ID is unknown (before any read) or if a read fails
 *
 * @example
 * ```typescript
 * const ELECTRICAL: RegisterBlock = { address: 0x00, count: 10 }
 *
 * const registers = new Map<string, BlockRegister>([
 *   ['voltage', { block: ELECTRICAL, register: 0x00, decode: readFloatBE }],
 *   ['current', { block: ELECTRICAL, register: 0x08, decode: readFloatBE }],
 * ])
 *
 * // One request for 10 registers
 * const values = await readBlocks(['voltage', 'current'], registers, (address, count) =>
 *   transport.readInputRegisters(address, count)
 * )
 * ```
 */
export async function readBlocks(
  ids: readonly string[],
  registers: ReadonlyMap<string, BlockRegister>,
  readBlock: (address: number, count: number) => Promise<Buffer>
): Promise<Record<string, unknown>> {
  const unknown = ids.filter((id) => !registers.has(id))
  if (unknown.length > 0) {
    throw new Error(`Unknown data points: ${unknown.join(', ')}`)
  }

  const wanted = ids.map((id) => [id, registers.get(id) as BlockRegister] as const)
  const blocks = new Set(wanted.map(([, { block }]) => block))
  const buffers = new Map<RegisterBlock, Buffer>()
  for (const block of blocks) {
    buffers.set(block, await readBlock(block.address, block.count))
  }

  const result: Record<string, unknown> = {}
  for (const [id, { block, register, decode }] of wanted) {
    const offset = (register - block.address) * BYTES_PER_REGISTER
    result[id] = decode(buffers.get(block) as Buffer, offset)
  }
  return result
}
