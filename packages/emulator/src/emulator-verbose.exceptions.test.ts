/**
 * Tests of the verbose log for requests that get an exception or no answer (issue #310)
 */

import { describe, it, expect, afterEach, beforeEach, jest } from '@jest/globals'
import ModbusRTU from 'modbus-serial'

import { ModbusEmulator } from './emulator.js'
import type { MemoryTransport } from './transports/memory.js'

const HOST = '127.0.0.1'
const NO_DEVICE = 9

let emulator: ModbusEmulator
let logSpy: jest.SpiedFunction<typeof console.log>

beforeEach(() => {
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(async () => {
  await emulator.stop()
  logSpy.mockRestore()
})

const addDevices = (): void => {
  emulator.addDevice({ slaveId: 1, registers: { holding: { 0: 230 } } })
  emulator.addDevice({ slaveId: 2, timing: { minGapAfterOtherSlave: 60_000 } })
}

describe('memory transport', () => {
  const start = async (verbose: boolean): Promise<void> => {
    emulator = new ModbusEmulator({ transport: 'memory', verbose })
    addDevices()
    await emulator.start()
  }

  const send = (slaveId: number, pdu: number[]): Promise<Buffer> =>
    (emulator.getTransport() as MemoryTransport).sendRequest(
      slaveId,
      Buffer.from([slaveId, ...pdu])
    )

  const EXCEPTIONS = [
    {
      name: 'illegal function',
      slaveId: 1,
      pdu: [0x16, 0, 0, 0, 1],
      response: [1, 0x96, 0x01],
      line: 'slave=1 func=0x16 code=0x01 (Illegal Function)',
    },
    {
      name: 'illegal address',
      slaveId: 1,
      pdu: [0x01, 0xff, 0xff, 0, 2],
      response: [1, 0x81, 0x02],
      line: 'slave=1 func=0x01 addr=0xFFFF count=2 code=0x02 (Illegal Data Address)',
    },
    {
      name: 'illegal value',
      slaveId: 1,
      pdu: [0x01, 0, 0, 0, 0],
      response: [1, 0x81, 0x03],
      line: 'slave=1 func=0x01 addr=0x0000 count=0 code=0x03 (Illegal Data Value)',
    },
    {
      name: 'illegal value of a write to one coil',
      slaveId: 1,
      pdu: [0x05, 0, 7, 0x12, 0x34],
      response: [1, 0x85, 0x03],
      line: 'slave=1 func=0x05 addr=0x0007 count=1 code=0x03 (Illegal Data Value)',
    },
    {
      name: 'request that is too short',
      slaveId: 1,
      pdu: [0x03, 0],
      response: [1, 0x83, 0x03],
      line: 'slave=1 func=0x03 code=0x03 (Illegal Data Value)',
    },
    {
      name: 'request without a function code',
      slaveId: 1,
      pdu: [],
      response: [1, 0x80, 0x03],
      line: 'slave=1 code=0x03 (Illegal Data Value)',
    },
    {
      name: 'slave ID without a device',
      slaveId: NO_DEVICE,
      pdu: [0x03, 0, 0, 0, 2],
      response: [NO_DEVICE, 0x83, 0x0b],
      line: 'slave=9 func=0x03 addr=0x0000 count=2 code=0x0B (no device with this slave ID)',
    },
  ]

  it.each(EXCEPTIONS)('prints one line for an $name', async ({ slaveId, pdu, response, line }) => {
    await start(true)

    expect([...(await send(slaveId, pdu))]).toEqual(response)

    expect(logSpy.mock.calls).toEqual([[`[VERBOSE] EXCEPTION ${line}`]])
  })

  it.each(EXCEPTIONS)(
    'prints nothing for an $name without verbose, and answers the same',
    async ({ slaveId, pdu, response }) => {
      await start(false)

      expect([...(await send(slaveId, pdu))]).toEqual(response)

      expect(logSpy).not.toHaveBeenCalled()
    }
  )

  it.each([
    [0x01, 5],
    [0x02, 5],
    [0x03, 5],
    [0x04, 5],
    [0x05, 1],
    [0x06, 1],
    [0x0f, 5],
    [0x10, 5],
  ])('prints the address and the count of function code %d', async (functionCode, count) => {
    await start(true)

    await send(NO_DEVICE, [functionCode, 0x01, 0x02, 0, 5])

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(` addr=0x0102 count=${count} code=0x0B `))
    )
  })

  it('prints the line of the README for a write past the last address', async () => {
    await start(true)

    await send(1, [0x10, 0xff, 0xff, 0, 2, 4, 0, 1, 0, 2])

    expect(logSpy.mock.calls).toEqual([
      ['[VERBOSE] EXCEPTION slave=1 func=0x10 addr=0xFFFF count=2 code=0x03 (Illegal Data Value)'],
    ])
  })

  it.each([true, false])('an ignored request with verbose %p', async (verbose) => {
    await start(verbose)
    await send(1, [0x03, 0, 0, 0, 1])
    logSpy.mockClear()

    const answered = jest.fn()
    void send(2, [0x03, 0, 0, 0, 2]).then(answered)
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(answered).not.toHaveBeenCalled()
    const line =
      '[VERBOSE] IGNORED slave=2 func=0x03 addr=0x0000 count=2 (too soon after another slave)'
    expect(logSpy.mock.calls).toEqual(verbose ? [[line]] : [])
  })

  it('prints no exception line for a request that is served', async () => {
    await start(true)

    await send(1, [0x03, 0, 0, 0, 1])

    expect(logSpy.mock.calls).toEqual([
      ['[VERBOSE] READ slave=1 func=0x03 addr=0x0000 count=1 values=[0x00E6]'],
    ])
  })
})

it('prints one line for an exception over TCP', async () => {
  emulator = new ModbusEmulator({ transport: 'tcp', host: HOST, port: 0, verbose: true })
  addDevices()
  await emulator.start()
  const client = new ModbusRTU()
  await client.connectTCP(HOST, { port: emulator.getTcpPort() as number })
  client.setTimeout(2000)
  client.setID(NO_DEVICE)
  try {
    await expect(client.readHoldingRegisters(0, 2)).rejects.toMatchObject({ modbusCode: 0x0b })
  } finally {
    await new Promise<void>((resolve) => client.close(() => resolve()))
  }

  expect(logSpy.mock.calls).toEqual([
    [
      '[VERBOSE] EXCEPTION slave=9 func=0x03 addr=0x0000 count=2 code=0x0B (no device with this slave ID)',
    ],
  ])
})
