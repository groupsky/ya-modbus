import { Mutex } from 'async-mutex'
import type ModbusRTU from 'modbus-serial'

import { createModbusTransport } from './create-modbus-transport.js'
import { SlaveTransport } from './slave-transport.js'

// A late reply from another write must not confirm the current request.
describe.each(['direct', 'shared'])('%s transport', (kind) => {
  const client = {
    isOpen: true,
    on: jest.fn(),
    setID: jest.fn(),
    writeRegister: jest.fn().mockResolvedValue({ address: 100, value: 9 }),
    writeRegisters: jest.fn().mockResolvedValue({ address: 200, length: 1 }),
    writeCoil: jest.fn().mockResolvedValue({ address: 200, state: false }),
    writeCoils: jest.fn().mockResolvedValue({ address: 200, length: 7 }),
  } as unknown as ModbusRTU
  const transport =
    kind === 'direct'
      ? createModbusTransport(client, 1)
      : new SlaveTransport(1, client, new Mutex(), 1)

  test.each([
    ['register address', () => transport.writeSingleRegister(200, 9), '200=9, got 100=9'],
    ['register value', () => transport.writeSingleRegister(100, 7), '100=7, got 100=9'],
    [
      'register count',
      () => transport.writeMultipleRegisters(200, Buffer.alloc(4)),
      '200=2, got 200=1',
    ],
    [
      'register block address',
      () => transport.writeMultipleRegisters(100, Buffer.alloc(2)),
      '100=1, got 200=1',
    ],
    ['coil state', () => transport.writeSingleCoil(200, true), '200=true, got 200=false'],
    ['coil address', () => transport.writeSingleCoil(100, false), '100=false, got 200=false'],
    ['coil count', () => transport.writeMultipleCoils(200, Buffer.alloc(1)), '200=8, got 200=7'],
    [
      'coil block address',
      () => transport.writeMultipleCoils(100, Buffer.alloc(1)),
      '100=8, got 200=7',
    ],
  ] as const)('rejects a wrong %s', async (_, write, message) => {
    await expect(write()).rejects.toThrow(message)
  })

  // Scaling can give a value like 9.000000000000002, which goes out as 9
  test('accepts the echo of a value with a fraction', async () => {
    await expect(transport.writeSingleRegister(100, 9.000000000000002)).resolves.toBeUndefined()
  })

  // modbus-serial writes NaN as 0, and undefined from a driver without types too
  test.each([NaN, undefined as unknown as number])(
    'sends nothing for the value %s',
    async (value) => {
      jest.mocked(client.writeRegister).mockClear()

      await expect(transport.writeSingleRegister(200, value)).rejects.toThrow(
        `Cannot write ${value} to register 200`
      )
      expect(client.writeRegister).not.toHaveBeenCalled()
    }
  )
})
