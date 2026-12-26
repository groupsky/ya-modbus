/**
 * Errors of ports that do not close. The tests use the real modbus-serial and serialport, with a
 * simulated adapter, so that the close callback gets what serialport gives it.
 */

import { MockBinding, MockPortBinding } from '@serialport/binding-mock'
import type { Transport } from '@ya-modbus/driver-types'
import ModbusRTU from 'modbus-serial'
import type * as SerialPortModule from 'serialport'

import type * as SerialPorts from './serial-ports.js'
import { listSerialPorts } from './serial-ports.js'

import { createTransport, TransportManager, type RTUConfig } from './index.js'

jest.mock('serialport', () => {
  const actual = jest.requireActual<typeof SerialPortModule>('serialport')
  return { ...actual, SerialPort: actual.SerialPortMock }
})

jest.mock('./serial-ports.js', () => ({
  ...jest.requireActual<typeof SerialPorts>('./serial-ports.js'),
  listSerialPorts: jest.fn(),
}))

const config: RTUConfig = {
  port: '/dev/ttyTEST0',
  baudRate: 9600,
  dataBits: 8,
  parity: 'none',
  stopBits: 1,
  slaveId: 1,
  timeout: 100,
  maxRetries: 1,
}
const closeError = new Error('EIO: i/o error, close')

let onCloseError: jest.Mock<void, [unknown]>
let manager: TransportManager

const failClose = (error: Error): jest.SpyInstance =>
  jest.spyOn(MockPortBinding.prototype, 'close').mockRejectedValue(error)

/** Make the next request fail the way it does when the adapter is unplugged */
const unplug = (): void => {
  jest
    .spyOn(MockPortBinding.prototype, 'write')
    .mockRejectedValueOnce(new Error('EIO: i/o error, write'))
}

beforeEach(() => {
  MockBinding.createPort('/dev/ttyTEST0')
  onCloseError = jest.fn()
  manager = new TransportManager({ onCloseError })
})

afterEach(async () => {
  jest.restoreAllMocks()
  await manager.closeAll()
  MockBinding.reset()
})

test.each([
  ['closeAll', () => manager.closeAll()],
  ['releaseTransport', (transport: Transport) => manager.releaseTransport(transport)],
])('%s gives the error of the close callback to onCloseError and resolves', async (_, close) => {
  const transport = await manager.getTransport(config)
  failClose(closeError)

  await close(transport)

  expect(onCloseError.mock.calls).toEqual([[closeError]])
})

test('a port that is closed already is no error', async () => {
  await manager.getTransport(config)
  failClose(new Error('Port is not open'))

  await manager.closeAll()

  expect(onCloseError).not.toHaveBeenCalled()
})

test('closeAll resolves without an error after the adapter was unplugged', async () => {
  const transport = await manager.getTransport(config)
  unplug()
  await expect(transport.readHoldingRegisters(0, 1)).rejects.toThrow()

  await expect(manager.closeAll()).resolves.toBeUndefined()

  expect(onCloseError).not.toHaveBeenCalled()
})

test('closeAll resolves when the adapter is unplugged and its port does not close', async () => {
  const transport = await manager.getTransport(config)
  failClose(closeError)
  unplug()
  await expect(transport.readHoldingRegisters(0, 1)).rejects.toThrow()

  await expect(manager.closeAll()).resolves.toBeUndefined()
})

test('gives the error of a port that opens while closeAll runs to onCloseError', async () => {
  let now = 0
  jest.spyOn(performance, 'now').mockImplementation(() => now)
  const transport = await manager.getTransport(config)
  unplug()
  await expect(transport.readHoldingRegisters(0, 1)).rejects.toThrow()
  now += 1000
  const close = failClose(closeError)
  const { open } = MockBinding
  let opening = false
  let finishOpening: () => void = () => undefined
  jest.spyOn(MockBinding, 'open').mockImplementation(async (options) => {
    opening = true
    await new Promise<void>((resolve) => (finishOpening = resolve))
    return open.call(MockBinding, options)
  })
  const request = transport.readHoldingRegisters(0, 1)
  while (!opening) await new Promise(setImmediate)
  const closed = manager.closeAll()
  finishOpening()

  await expect(request).rejects.toMatchObject({ name: 'ConnectionLostError' })
  await closed

  expect(close).toHaveBeenCalledTimes(1)
  expect(onCloseError.mock.calls).toEqual([[closeError]])
})

// The connection closes such a port by itself, and nobody waits for it
test('gives the error of a port that goes to another device to onCloseError', async () => {
  const usb = { vendorId: '1a86', productId: '7523' }
  const location = 'pci-0000:00:14.0-usb-0:1:1.0-port0'
  jest
    .spyOn(manager, 'listPorts')
    .mockResolvedValue([{ path: '/dev/ttyTEST0', ...usb, locations: [location] }])
  await manager.getTransport({ ...config, port: { usb } })
  failClose(closeError)

  manager.setKnownPorts([{ usb }, { usb: { ...usb, location } }])
  await manager.closeAll()

  expect(onCloseError.mock.calls).toEqual([[closeError]])
})

test('gives the error of a port whose adapter moved while it opened to onCloseError', async () => {
  const usb = { vendorId: '1a86', productId: '7523' }
  jest
    .spyOn(manager, 'listPorts')
    .mockResolvedValueOnce([{ path: '/dev/ttyTEST0', ...usb, locations: [] }])
    .mockResolvedValue([{ path: '/dev/ttyTEST1', ...usb, locations: [] }])
  failClose(closeError)

  await expect(manager.getTransport({ ...config, port: { usb } })).rejects.toThrow(
    'The adapter moved from /dev/ttyTEST0 to /dev/ttyTEST1'
  )

  expect(onCloseError.mock.calls).toEqual([[closeError]])
})

describe('when the call to close throws while the adapter moved', () => {
  const usb = { vendorId: '1a86', productId: '7523' }

  beforeEach(() => {
    jest
      .mocked(listSerialPorts)
      .mockResolvedValueOnce([{ path: '/dev/ttyTEST0', ...usb, locations: [] }])
      .mockResolvedValue([{ path: '/dev/ttyTEST1', ...usb, locations: [] }])
    jest.spyOn(ModbusRTU.prototype, 'close').mockImplementation(() => {
      throw closeError
    })
  })

  test('gives the error to onCloseError', async () => {
    await expect(manager.getTransport({ ...config, port: { usb } })).rejects.toThrow(
      'The adapter moved from /dev/ttyTEST0 to /dev/ttyTEST1'
    )
    expect(onCloseError.mock.calls).toEqual([[closeError]])
  })

  test('createTransport, which has no onCloseError, rejects with it', async () => {
    await expect(createTransport({ ...config, port: { usb } })).rejects.toBe(closeError)
  })
})
