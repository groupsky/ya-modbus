/**
 * Split identification answers with the real modbus-serial client and a fake serial port
 */

import { EventEmitter } from 'node:events'

import ModbusRTU from 'modbus-serial'

import { identifyDevice } from './device-identifier.js'

const TIMEOUT_MS = 30

const BASIC = 1
const SPECIFIC = 4

interface FakeAnswer {
  conformity?: number
  /** ID of the next object, sent with "more follows" */
  next?: number
  objects: Record<number, string>
}

type Reply = FakeAnswer | 'exception' | 'silence'

/** Answers each FC43 request with the reply for its read code and object ID, without a CRC check */
class FakePort extends EventEmitter {
  isOpen = false
  readonly requests: Array<[readCode: number, objectId: number]> = []

  constructor(private readonly answer: (readCode: number, objectId: number) => Reply) {
    super()
  }

  open(done: (error: Error | null) => void): void {
    this.isOpen = true
    done(null)
  }

  close(done: (error: Error | null) => void): void {
    this.isOpen = false
    done(null)
  }

  write(request: Buffer): void {
    const readCode = request.readUInt8(3)
    const objectId = request.readUInt8(4)
    this.requests.push([readCode, objectId])

    const reply = this.answer(readCode, objectId)
    if (reply === 'silence') return
    const bytes = reply === 'exception' ? [1, 0xab, 2] : frame(readCode, reply)
    setImmediate(() => this.emit('data', withCrc(bytes)))
  }
}

function frame(readCode: number, { conformity = 0x01, next, objects }: FakeAnswer): number[] {
  const entries = Object.entries(objects)
  return [
    ...[1, 0x2b, 0x0e, readCode, conformity],
    ...[next === undefined ? 0 : 0xff, next ?? 0, entries.length],
    ...entries.flatMap(([id, text]) => [Number(id), text.length, ...Buffer.from(text)]),
  ]
}

/** Adds the Modbus CRC to a frame */
function withCrc(bytes: number[]): Buffer {
  let crc = 0xffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1
  }
  return Buffer.from([...bytes, crc & 0xff, crc >> 8])
}

function connect(port: FakePort): ModbusRTU {
  const client = new ModbusRTU(port)
  client.open(() => undefined)
  client.setID(1)
  client.setTimeout(TIMEOUT_MS)
  return client
}

async function identify(
  answer: (readCode: number, objectId: number) => Reply
): Promise<{ result: Awaited<ReturnType<typeof identifyDevice>>; requests: FakePort['requests'] }> {
  const port = new FakePort(answer)
  const result = await identifyDevice(connect(port))
  return { result, requests: port.requests }
}

test('joins the objects of a split answer', async () => {
  const { result, requests } = await identify((_readCode, objectId) =>
    objectId === 0 ? { next: 1, objects: { 0: 'Acme' } } : { objects: { 1: 'AC-100', 2: 'v1.2' } }
  )

  expect(result).toMatchObject({
    present: true,
    supportsFC43: true,
    vendorName: 'Acme',
    productCode: 'AC-100',
    revision: 'v1.2',
  })
  expect(requests).toEqual([
    [BASIC, 0],
    [BASIC, 1],
  ])
})

// modbus-serial threw a TypeError in a timer or port callback, which stopped the process
test.each<Reply>(['silence', 'exception'])(
  'keeps the objects that came before a follow-up read with %s',
  async (failure) => {
    const { result } = await identify((_readCode, objectId) =>
      objectId === 2 ? failure : { next: objectId + 1, objects: { [objectId]: `text ${objectId}` } }
    )

    expect(result).toMatchObject({
      present: true,
      supportsFC43: true,
      vendorName: 'text 0',
      productCode: 'text 1',
    })
    expect(result.revision).toBeUndefined()
  }
)

// modbus-serial sent follow-up reads without an end
test.each([
  { name: 'the first object', next: () => 0 },
  { name: 'the same object', next: (objectId: number) => objectId },
  { name: 'the object after it', next: (objectId: number) => objectId + 1 },
])('stops when the device always announces more, from $name', async ({ next }) => {
  const { result, requests } = await identify((_readCode, objectId) => ({
    next: next(objectId),
    objects: { [objectId]: `text ${objectId}` },
  }))

  expect(result).toMatchObject({ present: true, supportsFC43: true, vendorName: 'text 0' })
  expect(requests.length).toBeLessThanOrEqual(4)
})

test('reads the model name of a device that wrongly announces more objects after it', async () => {
  const { result, requests } = await identify((readCode) =>
    readCode === SPECIFIC
      ? { conformity: 0x81, next: 6, objects: { 5: 'Thermostat X' } }
      : { conformity: 0x81, objects: { 0: 'Acme' } }
  )

  expect(result).toMatchObject({ present: true, vendorName: 'Acme', modelName: 'Thermostat X' })
  expect(requests).toEqual([
    [BASIC, 0],
    [SPECIFIC, 5],
  ])
})

test('reads the model name of a device that announces more than the basic objects', async () => {
  const { result, requests } = await identify((readCode) =>
    readCode === SPECIFIC
      ? { conformity: 0x82, objects: { 5: 'Thermostat X' } }
      : { conformity: 0x82, next: 3, objects: { 0: 'Acme', 1: 'AC-100', 2: 'v1.2' } }
  )

  expect(result).toMatchObject({ vendorName: 'Acme', revision: 'v1.2', modelName: 'Thermostat X' })
  expect(requests).toEqual([
    [BASIC, 0],
    [SPECIFIC, 5],
  ])
})

// Two devices with the same slave ID: modbus-serial handled the second answer after the read
// ended, asked for its other objects and threw when nothing answered
test('ignores a late second answer that announces more objects', async () => {
  const port = new FakePort((_readCode, objectId) =>
    objectId === 0 ? { objects: { 0: 'Acme' } } : 'silence'
  )
  const client = connect(port)

  await expect(identifyDevice(client)).resolves.toMatchObject({ vendorName: 'Acme' })
  port.emit('data', withCrc(frame(BASIC, { next: 1, objects: { 0: 'Other' } })))
  await new Promise((resolve) => setTimeout(resolve, 2 * TIMEOUT_MS))

  expect(port.requests).toEqual([[BASIC, 0]])
})
