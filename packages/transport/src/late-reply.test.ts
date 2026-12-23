import { EventEmitter } from 'node:events'

import { TransportManager } from './manager.js'
import { createRTUTransport } from './rtu-transport.js'
import { createTCPTransport } from './tcp-transport.js'

jest.mock('modbus-serial')

const serial = {
  port: 'test',
  baudRate: 9600,
  dataBits: 8,
  parity: 'even',
  stopBits: 1,
  slaveId: 1,
  timeout: 100,
} as const
const tcp = { host: 'test', slaveId: 1, timeout: 100, maxRetries: 1 }
const manager = new TransportManager()
let sends: number[]

beforeEach(() => {
  jest.useFakeTimers()
  sends = []
  jest.requireMock<jest.Mock>('modbus-serial').mockImplementation(() => {
    let slave = 0
    let pending: ((address: number) => void) | undefined
    return Object.assign(new EventEmitter(), {
      isOpen: true,
      connectRTUBuffered: async () => {},
      connectTCP: async () => {},
      setTimeout: jest.fn(),
      setID: (id: number) => {
        slave = id
      },
      close: (done: () => void) => done(),
      readHoldingRegisters: (address: number) =>
        new Promise((resolve, reject) => {
          sends.push(performance.now())
          const id = slave
          const first = sends.length === 1
          // RTU replies identify the slave but omit the requested address. The first
          // reply arrives during the retry, whose own reply can then shift later reads.
          pending = (value) => {
            pending = undefined
            resolve({ buffer: Buffer.from([0, value]) })
          }
          if (first)
            setTimeout(() => {
              pending = undefined
              reject(Object.assign(new Error('Timed out'), { errno: 'ETIMEDOUT' }))
            }, 100)
          setTimeout(
            () => {
              if (id === slave) pending?.(address)
            },
            first ? 125 : 30
          )
        }),
    })
  })
})

afterEach(async () => {
  await manager.closeAll()
  jest.useRealTimers()
})

test.each([
  ['manager', () => manager.getTransport({ ...serial, retryDelay: 10 })],
  ['standalone', () => createRTUTransport({ ...serial, retryDelay: 10 })],
] as const)('%s reads the right registers after one late RTU reply', async (_, open) => {
  const transport = await open()
  const read = async (address: number): Promise<number> =>
    (await transport.readHoldingRegisters(address, 1)).readUInt16BE()
  const sequence = async (): Promise<number[]> => [await read(10), await read(11), await read(12)]
  const values = sequence()
  await jest.runAllTimersAsync()
  expect(await values).toEqual([10, 11, 12])
  expect(sends).toEqual([0, 110, 225, 255])
  await transport.close()
})

test('reports how long a request waited for late replies', async () => {
  const onLateReplyWait = jest.fn()
  const transport = await createRTUTransport({ ...serial, maxRetries: 1, onLateReplyWait })
  const done = transport
    .readHoldingRegisters(10, 1)
    .catch(() => transport.readHoldingRegisters(11, 1))
    .then(() => transport.readHoldingRegisters(12, 1))
  await jest.runAllTimersAsync()
  await done
  expect(onLateReplyWait.mock.calls).toEqual([[100]])
  await transport.close()
})

test('a final timeout only delays the affected slave, even across transport handles', async () => {
  const first = await manager.getTransport({ ...serial, maxRetries: 1 })
  const other = await manager.getTransport({ ...serial, slaveId: 2 })
  const same = await manager.getTransport(serial)
  const done = first
    .readHoldingRegisters(10, 1)
    .catch(() => other.readHoldingRegisters(11, 1))
    .then(() => same.readHoldingRegisters(12, 1))
  await jest.runAllTimersAsync()
  await done
  expect(sends).toEqual([0, 100, 200])
})

test('other slaves do not wait behind a request that waits for late replies', async () => {
  const slave1 = await manager.getTransport({ ...serial, maxRetries: 1 })
  const slave2 = await manager.getTransport({ ...serial, slaveId: 2 })
  const order: string[] = []
  const done = slave1
    .readHoldingRegisters(10, 1)
    .catch(() =>
      Promise.all([
        slave1.readHoldingRegisters(11, 1).then(() => order.push('slave 1, first')),
        slave1.readHoldingRegisters(12, 1).then(() => order.push('slave 1, second')),
        slave2.readHoldingRegisters(13, 1).then(() => order.push('slave 2')),
      ])
    )
  await jest.runAllTimersAsync()
  await done
  expect(order).toEqual(['slave 2', 'slave 1, first', 'slave 1, second'])
  expect(sends).toEqual([0, 100, 200, 230])
})

test.each([
  ['manager', () => manager.getTransport(tcp)],
  ['standalone', () => createTCPTransport(tcp)],
] as const)('%s sends TCP immediately after timeout', async (_, open) => {
  const transport = await open()
  const done = transport
    .readHoldingRegisters(10, 1)
    .catch(() => transport.readHoldingRegisters(11, 1))
  await jest.runAllTimersAsync()
  await done
  expect(sends).toEqual([0, 100])
  await transport.close()
})
