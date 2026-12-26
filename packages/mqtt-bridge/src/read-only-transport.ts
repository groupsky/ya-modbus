import type { Transport } from '@ya-modbus/driver-types'

const refuse = (): Promise<never> =>
  Promise.reject(new Error('The driver must not write while the bridge looks for its device'))

/** The same transport, but every write rejects and nothing is sent for it */
export const readOnlyTransport = (transport: Transport): Transport => ({
  readHoldingRegisters: (address, count) => transport.readHoldingRegisters(address, count),
  readInputRegisters: (address, count) => transport.readInputRegisters(address, count),
  readCoils: (address, count) => transport.readCoils(address, count),
  readDiscreteInputs: (address, count) => transport.readDiscreteInputs(address, count),
  writeSingleRegister: refuse,
  writeMultipleRegisters: refuse,
  writeSingleCoil: refuse,
  writeMultipleCoils: refuse,
  close: () => transport.close(),
})
