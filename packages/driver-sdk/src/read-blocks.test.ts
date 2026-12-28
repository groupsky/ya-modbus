import { readBlocks, type BlockRegister, type RegisterBlock } from './read-blocks'

const POWER: RegisterBlock = { address: 0x10, count: 3 }
const ENERGY: RegisterBlock = { address: 0x100, count: 1 }

const readUInt16 = (buffer: Buffer, offset: number): number => buffer.readUInt16BE(offset)

const REGISTERS = new Map<string, BlockRegister>([
  ['voltage', { block: POWER, register: 0x10, decode: readUInt16 }],
  ['current', { block: POWER, register: 0x12, decode: (b, o) => b.readInt16BE(o) / 10 }],
  ['energy', { block: ENERGY, register: 0x100, decode: readUInt16 }],
])

/** Answers with registers that hold their own address, so a wrong offset gives a wrong value */
function createReadBlock(): jest.Mock<Promise<Buffer>, [number, number]> {
  return jest.fn((address: number, count: number) => {
    const buffer = Buffer.alloc(count * 2)
    for (let i = 0; i < count; i++) {
      buffer.writeUInt16BE(address + i, i * 2)
    }
    return Promise.resolve(buffer)
  })
}

describe('readBlocks', () => {
  it('should read two data points of one block with one request', async () => {
    const readBlock = createReadBlock()

    const values = await readBlocks(['voltage', 'current'], REGISTERS, readBlock)

    expect(values).toEqual({ voltage: 0x10, current: 1.8 })
    expect(readBlock.mock.calls).toEqual([[0x10, 3]])
  })

  it('should read the blocks one by one in the order of the data points', async () => {
    const readBlock = createReadBlock()
    let pending = 0
    let maxPending = 0
    readBlock.mockImplementation(async (_address, count) => {
      maxPending = Math.max(maxPending, ++pending)
      await Promise.resolve()
      pending--
      return Buffer.alloc(count * 2)
    })

    await readBlocks(['energy', 'voltage', 'current'], REGISTERS, readBlock)

    expect(readBlock.mock.calls).toEqual([
      [0x100, 1],
      [0x10, 3],
    ])
    expect(maxPending).toBe(1)
  })

  it('should return the value once when a data point is requested twice', async () => {
    const readBlock = createReadBlock()

    expect(await readBlocks(['energy', 'energy'], REGISTERS, readBlock)).toEqual({ energy: 0x100 })
    expect(readBlock).toHaveBeenCalledTimes(1)
  })

  it('should read nothing for an empty list', async () => {
    const readBlock = createReadBlock()

    expect(await readBlocks([], REGISTERS, readBlock)).toEqual({})
    expect(readBlock).not.toHaveBeenCalled()
  })

  it('should reject all unknown data points before any read', async () => {
    const readBlock = createReadBlock()

    await expect(readBlocks(['voltage', 'nope', 'bad'], REGISTERS, readBlock)).rejects.toThrow(
      'Unknown data points: nope, bad'
    )
    expect(readBlock).not.toHaveBeenCalled()
  })

  it('should reject with the error of a failed read and stop reading', async () => {
    const error = new Error('Timed out')
    const readBlock = createReadBlock().mockRejectedValueOnce(error)

    await expect(readBlocks(['voltage', 'energy'], REGISTERS, readBlock)).rejects.toBe(error)
    expect(readBlock).toHaveBeenCalledTimes(1)
  })
})
