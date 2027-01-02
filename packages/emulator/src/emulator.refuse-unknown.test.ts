/**
 * Tests of `refuseUnknownAddresses` on every transport, with the bytes that a client gets
 *
 * TCP uses a real connection. RTU uses the real ServerSerial of modbus-serial on a mocked serial
 * port.
 */

import { connect, type Socket } from 'node:net'

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'

import { ModbusEmulator } from './emulator.js'
import type { MemoryTransport } from './transports/memory.js'
import type { DeviceConfig } from './types/config.js'

const HOST = '127.0.0.1'
const PORT = '/dev/ttyMOCK0'
const SLAVE = 1

jest.mock('serialport', () => {
  const actual = jest.requireActual<{ SerialPortMock: unknown }>('serialport')
  return { ...actual, SerialPort: actual.SerialPortMock }
})

interface MockPort {
  emitData(data: Buffer): void
  lastWrite: Buffer | null
}

const { binding } = jest.requireMock<{
  SerialPort: {
    binding: {
      reset(): void
      createPort(path: string): void
      open(options: object): Promise<MockPort>
    }
  }
}>('serialport').SerialPort

function crc16(data: Buffer): Buffer {
  let crc = 0xffff
  for (const byte of data) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1
    }
  }
  return Buffer.from([crc & 0xff, crc >> 8])
}

/** Sends a function code with its data to slave 1 and returns the same part of the response */
type Send = (pdu: number[]) => Promise<number[]>

interface Connection {
  emulator: ModbusEmulator
  send: Send
  close?: () => void
}

const CONNECT: Record<'memory' | 'tcp' | 'rtu', () => Promise<Connection>> = {
  memory: async () => {
    const emulator = new ModbusEmulator({ transport: 'memory' })
    await emulator.start()
    const transport = emulator.getTransport() as MemoryTransport
    return {
      emulator,
      send: async (pdu) => [
        ...(await transport.sendRequest(SLAVE, Buffer.from([SLAVE, ...pdu]))).subarray(1),
      ],
    }
  },

  tcp: async () => {
    const emulator = new ModbusEmulator({ transport: 'tcp', host: HOST, port: 0 })
    await emulator.start()
    const socket: Socket = connect(emulator.getTcpPort() as number, HOST)
    await new Promise<void>((resolve) => socket.once('connect', resolve))
    return {
      emulator,
      send: async (pdu) => {
        const response = new Promise<Buffer>((resolve) => socket.once('data', resolve))
        socket.write(Buffer.from([0, 1, 0, 0, 0, pdu.length + 1, SLAVE, ...pdu]))
        return [...(await response).subarray(7)]
      },
      close: () => socket.destroy(),
    }
  },

  rtu: async () => {
    binding.createPort(PORT)
    const open = jest.spyOn(binding, 'open')
    const emulator = new ModbusEmulator({ transport: 'rtu', port: PORT })
    await emulator.start()
    const port = await (open.mock.results[0]?.value as Promise<MockPort>)
    return {
      emulator,
      send: async (pdu) => {
        port.lastWrite = null
        const request = Buffer.from([SLAVE, ...pdu])
        port.emitData(Buffer.concat([request, crc16(request)]))
        for (let i = 0; i < 200 && port.lastWrite === null; i++) {
          await new Promise((resolve) => setTimeout(resolve, 10))
        }
        const response = port.lastWrite as Buffer | null
        if (response === null) throw new Error('No response within 2 s')
        return [...response.subarray(1, -2)]
      },
    }
  },
}

const REGISTERS = {
  holding: { 0: 10, 1: 11, 3: 13 },
  input: { 0: 20, 1: 21, 3: 23 },
  coils: { 0: true, 1: false, 3: true },
  discreteInputs: { 0: false, 1: true, 3: true },
}

describe.each(['memory', 'tcp', 'rtu'] as const)('refuseUnknownAddresses on %s', (transport) => {
  let connection: Connection

  beforeEach(async () => {
    connection = await CONNECT[transport]()
  })

  afterEach(async () => {
    connection.close?.()
    await connection.emulator.stop()
    jest.restoreAllMocks()
    binding.reset()
  })

  const addDevice = (config: Partial<DeviceConfig> = {}): void => {
    connection.emulator.addDevice({ slaveId: SLAVE, registers: REGISTERS, ...config })
  }

  // The addresses 0, 1 and 3 are in the config, 2 is not
  const READS = [
    { name: 'coils', code: 0x01, known: [1, 0b01], withoutOption: [1, 0b1001] },
    { name: 'discrete inputs', code: 0x02, known: [1, 0b10], withoutOption: [1, 0b1010] },
    {
      name: 'holding registers',
      code: 0x03,
      known: [4, 0, 10, 0, 11],
      withoutOption: [8, 0, 10, 0, 11, 0, 0, 0, 13],
    },
    {
      name: 'input registers',
      code: 0x04,
      known: [4, 0, 20, 0, 21],
      withoutOption: [8, 0, 20, 0, 21, 0, 0, 0, 23],
    },
  ]

  it.each(READS)('answers a read of $name in the config', async ({ code, known }) => {
    addDevice({ refuseUnknownAddresses: true })

    expect(await connection.send([code, 0, 0, 0, 2])).toEqual([code, ...known])
  })

  it.each(READS)('refuses a read of $name that are not in the config', async ({ code }) => {
    addDevice({ refuseUnknownAddresses: true })

    const refused = [code | 0x80, 0x02]
    expect(await connection.send([code, 0, 2, 0, 1])).toEqual(refused)
    // One of several is not in the config: in the middle, at the start and at the end
    expect(await connection.send([code, 0, 0, 0, 4])).toEqual(refused)
    expect(await connection.send([code, 0, 2, 0, 2])).toEqual(refused)
    expect(await connection.send([code, 0, 1, 0, 2])).toEqual(refused)
  })

  it.each(READS)(
    'answers a read of $name that are not in the config without the option',
    async ({ code, withoutOption }) => {
      addDevice()

      expect(await connection.send([code, 0, 0, 0, 4])).toEqual([code, ...withoutOption])
    }
  )

  const WRITES = [
    { name: 'single coil', code: 0x05, known: [0, 1, 0xff, 0], unknown: [0, 2, 0xff, 0] },
    { name: 'single register', code: 0x06, known: [0, 1, 0, 99], unknown: [0, 2, 0, 99] },
    {
      name: 'multiple coils',
      code: 0x0f,
      known: [0, 0, 0, 2, 1, 0b11],
      unknown: [0, 2, 0, 1, 1, 0b1],
    },
    {
      name: 'multiple registers',
      code: 0x10,
      known: [0, 0, 0, 2, 4, 0, 98, 0, 99],
      unknown: [0, 1, 0, 2, 4, 0, 98, 0, 99],
    },
  ]

  it.each(WRITES)('takes a write of $name in the config', async ({ code, known }) => {
    addDevice({ refuseUnknownAddresses: true })

    expect(await connection.send([code, ...known])).toEqual([code, ...known.slice(0, 4)])

    const device = connection.emulator.getDevice(SLAVE)
    expect([device?.getCoil(1), device?.getHoldingRegister(1)]).toEqual(
      code === 0x05 || code === 0x0f ? [true, 11] : [false, 99]
    )
  })

  it.each(WRITES)('refuses a write of $name not in the config', async ({ code, unknown }) => {
    addDevice({ refuseUnknownAddresses: true })

    expect(await connection.send([code, ...unknown])).toEqual([code | 0x80, 0x02])

    // Nothing was written, and the address is still not there
    expect(connection.emulator.getDevice(SLAVE)?.getHoldingRegister(1)).toBe(11)
    expect(await connection.send([0x01, 0, 2, 0, 1])).toEqual([0x81, 0x02])
    expect(await connection.send([0x03, 0, 2, 0, 1])).toEqual([0x83, 0x02])
  })

  it('refuses a write of multiple coils when one of them is not in the config', async () => {
    addDevice({ refuseUnknownAddresses: true })

    expect(await connection.send([0x0f, 0, 0, 0, 3, 1, 0b111])).toEqual([0x8f, 0x02])
    expect(await connection.send([0x01, 0, 2, 0, 1])).toEqual([0x81, 0x02])
  })

  it('answers an address that the test set on the device', async () => {
    addDevice({ refuseUnknownAddresses: true })
    connection.emulator.getDevice(SLAVE)?.setHoldingRegister(2, 12)

    expect(await connection.send([0x03, 0, 2, 0, 1])).toEqual([0x03, 2, 0, 12])
  })

  it('refuses every address of a register type that is not in the config', async () => {
    addDevice({ refuseUnknownAddresses: true, registers: { holding: { 0: 10 } } })

    expect(await connection.send([0x04, 0, 0, 0, 1])).toEqual([0x84, 0x02])
    expect(await connection.send([0x01, 0, 0, 0, 1])).toEqual([0x81, 0x02])
  })
})
