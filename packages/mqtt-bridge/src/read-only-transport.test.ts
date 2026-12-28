import { expect, test } from '@jest/globals'

import { readOnlyTransport } from './read-only-transport.js'
import { createMockTransport } from './utils/test-utils.js'

test.each([
  'readHoldingRegisters',
  'readInputRegisters',
  'readCoils',
  'readDiscreteInputs',
] as const)('%s reads with the transport', async (method) => {
  const transport = createMockTransport()
  const answer = Buffer.from([1, 2])
  transport[method].mockResolvedValue(answer)

  await expect(readOnlyTransport(transport)[method](3, 1)).resolves.toBe(answer)

  expect(transport[method]).toHaveBeenCalledWith(3, 1)
})

test('refuses every write and sends nothing', async () => {
  const transport = createMockTransport()
  const readOnly = readOnlyTransport(transport)

  for (const write of [
    readOnly.writeSingleRegister(0, 1),
    readOnly.writeMultipleRegisters(0, Buffer.alloc(2)),
    readOnly.writeSingleCoil(0, true),
    readOnly.writeMultipleCoils(0, Buffer.alloc(1)),
  ]) {
    await expect(write).rejects.toThrow('must not write')
  }

  expect(transport.writeSingleRegister).not.toHaveBeenCalled()
  expect(transport.writeMultipleRegisters).not.toHaveBeenCalled()
  expect(transport.writeSingleCoil).not.toHaveBeenCalled()
  expect(transport.writeMultipleCoils).not.toHaveBeenCalled()
})

test('closes the transport', async () => {
  const transport = createMockTransport()

  await readOnlyTransport(transport).close()

  expect(transport.close).toHaveBeenCalledTimes(1)
})
