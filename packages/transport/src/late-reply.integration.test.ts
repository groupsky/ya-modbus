/**
 * Late replies with the real modbus-serial and a fake serial port
 */

import { EventEmitter } from 'node:events'

import { TransportManager } from './manager.js'

/** Adds the Modbus CRC to a frame */
function withCrc(bytes: number[]): Buffer {
  let crc = 0xffff
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1
  }
  return Buffer.from([...bytes, crc & 0xff, crc >> 8])
}

/** Reply delays in milliseconds, in the order of the requests. Then all replies take 5 ms. */
let delays: number[]

/** Every register holds its own address */
class FakeSerialPort extends EventEmitter {
  isOpen = false

  open(done: (error: Error | null) => void): void {
    this.isOpen = true
    done(null)
  }

  close(done: (error: Error | null) => void): void {
    this.isOpen = false
    done(null)
  }

  write(request: Buffer): void {
    const reply = withCrc([request.readUInt8(0), 3, 2, request.readUInt8(2), request.readUInt8(3)])
    setTimeout(() => this.emit('data', reply), delays.shift() ?? 5)
  }
}

jest.mock('serialport', () => ({
  SerialPort: function () {
    return new FakeSerialPort()
  },
}))

test('a late reply that comes after a read of another slave does not shift later reads', async () => {
  // Slave 1 answers after its timeout of 100 ms, and after the reply of slave 2. The port then
  // still expects frames of slave 2, so modbus-serial keeps the late frame in its buffer.
  delays = [150]
  const manager = new TransportManager()
  const serial = {
    port: 'test',
    baudRate: 9600,
    dataBits: 8,
    parity: 'none',
    stopBits: 1,
    timeout: 100,
    maxRetries: 1,
  } as const
  const slave1 = await manager.getTransport({ ...serial, slaveId: 1 })
  const slave2 = await manager.getTransport({ ...serial, slaveId: 2 })

  await expect(slave1.readHoldingRegisters(10, 1)).rejects.toThrow('Timed out')
  const values: number[] = [(await slave2.readHoldingRegisters(50, 1)).readUInt16BE()]
  for (const address of [11, 12, 13]) {
    values.push((await slave1.readHoldingRegisters(address, 1)).readUInt16BE())
  }
  await manager.closeAll()

  expect(values).toEqual([50, 11, 12, 13])
})
