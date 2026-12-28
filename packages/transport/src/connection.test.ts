import { EventEmitter } from 'node:events'

import type { Transport } from '@ya-modbus/driver-types'
import { Mutex } from 'async-mutex'
import type ModbusRTU from 'modbus-serial'

import { isConnectionLostError, ModbusConnection } from './connection.js'
import { createModbusTransport } from './create-modbus-transport.js'
import { SlaveTransport } from './slave-transport.js'

/** Connected modbus-serial client that answers every read with one register */
function createClient(): ModbusRTU & EventEmitter {
  return Object.assign(new EventEmitter(), {
    isOpen: true,
    close: jest.fn((callback: () => void) => callback()),
    readHoldingRegisters: jest.fn(() =>
      Promise.resolve({ data: [1], buffer: Buffer.from([0, 1]) })
    ),
  }) as unknown as ModbusRTU & EventEmitter
}

const read = (client: ModbusRTU): Promise<Buffer> =>
  client.readHoldingRegisters(0, 1).then((result) => result.buffer)

afterEach(() => {
  jest.restoreAllMocks()
})

// Transports without a mutex (createTransport) can send several requests at once
test('opens one client when several requests come while the port opens', async () => {
  let now = 0
  jest.spyOn(performance, 'now').mockImplementation(() => now)
  const lostClient = createClient()
  const newClient = createClient()
  const open = jest.fn(() => Promise.resolve(newClient))
  const connection = new ModbusConnection(lostClient, '/dev/ttyUSB0', open)

  lostClient.emit('close')
  now += 1000

  await expect(Promise.all([connection.run(read), connection.run(read)])).resolves.toEqual([
    Buffer.from([0, 1]),
    Buffer.from([0, 1]),
  ])
  expect(open).toHaveBeenCalledTimes(1)
})

// A long-running program must not stop when a USB adapter is missing at start
test('a connection created with the error of a failed open starts lost and reopens after the backoff', async () => {
  let now = 0
  jest.spyOn(performance, 'now').mockImplementation(() => now)
  const notPluggedIn = new Error('Error: No such file or directory, cannot open /dev/ttyUSB0')
  const open = jest
    .fn<Promise<ModbusRTU>, []>()
    .mockRejectedValueOnce(notPluggedIn)
    .mockResolvedValue(createClient())
  // The port was never open, so the message does not say that the connection was lost
  const lost = {
    name: 'ConnectionLostError',
    message:
      'Could not open /dev/ttyUSB0: Error: No such file or directory, cannot open /dev/ttyUSB0',
  }

  const connection = new ModbusConnection(notPluggedIn, '/dev/ttyUSB0', open)
  expect(connection.error).toMatchObject(lost)
  // Callers handle it the same as a lost connection
  expect(isConnectionLostError(connection.error)).toBe(true)
  now += 999
  await expect(connection.run(read)).rejects.toMatchObject(lost)
  expect(open).not.toHaveBeenCalled()

  // Still not plugged in: the next attempt waits twice as long
  now += 1
  await expect(connection.run(read)).rejects.toMatchObject(lost)
  now += 1999
  await expect(connection.run(read)).rejects.toMatchObject(lost)
  expect(open).toHaveBeenCalledTimes(1)

  now += 1
  await expect(connection.run(read)).resolves.toEqual(Buffer.from([0, 1]))
  expect(connection.error).toBeUndefined()
})

test('uses "the connection" in the error of a port that was never open when there is no target', () => {
  const connection = new ModbusConnection(new Error('Port Not Open'), undefined, jest.fn())

  expect(connection.error?.message).toBe('Could not open the connection: Port Not Open')
})

// The owner can open its client again after a close. The next close must not be skipped.
test('closes a client again that its owner opened again after a close', async () => {
  const client = createClient()
  const connection = new ModbusConnection(client)

  await connection.close()
  // The test client stays open, the same as a client that its owner opened again
  await connection.close()

  expect(client.close).toHaveBeenCalledTimes(2)
})

// The request waited for its full timeout and said 'Timed out', so the device looked broken
test.each([
  {
    transport: 'createModbusTransport',
    create: (connection: ModbusConnection): Transport => createModbusTransport(connection),
  },
  {
    transport: 'SlaveTransport',
    create: (connection: ModbusConnection): Transport =>
      new SlaveTransport(1, connection, new Mutex()),
  },
])('$transport: close() rejects a request in flight at once, with no retry', async ({ create }) => {
  const client = Object.assign(createClient(), { setID: jest.fn() })
  jest.mocked(client.close).mockImplementation((callback) => {
    client.isOpen = false
    ;(callback as () => void)()
  })
  jest.mocked(client.readHoldingRegisters).mockReturnValue(new Promise(() => undefined))
  const setTimeoutSpy = jest.spyOn(global, 'setTimeout')
  const transport = create(new ModbusConnection(client, '/dev/ttyUSB0', jest.fn()))
  const closed = {
    name: 'ConnectionClosedError',
    message: 'Connection to /dev/ttyUSB0 was closed',
  }

  const request = transport.readHoldingRegisters(0, 1)
  await new Promise(setImmediate)
  await Promise.all([expect(request).rejects.toMatchObject(closed), transport.close()])

  await expect(transport.readHoldingRegisters(0, 1)).rejects.toMatchObject(closed)
  expect(client.readHoldingRegisters).toHaveBeenCalledTimes(1)
  expect(setTimeoutSpy).not.toHaveBeenCalled()
})

test('works again after a close when its owner opens the client again', async () => {
  const client = createClient()
  const connection = new ModbusConnection(client)

  await connection.close()
  client.isOpen = false
  await expect(connection.run(read)).rejects.toThrow('Connection was closed')

  client.isOpen = true
  await expect(connection.run(read)).resolves.toEqual(Buffer.from([0, 1]))
})

test('works again with a client that its owner opens again', async () => {
  const client = createClient()
  const connection = new ModbusConnection(client)

  client.isOpen = false
  client.emit('close')
  await expect(connection.run(read)).rejects.toThrow('Connection lost: port closed')

  client.isOpen = true
  await expect(connection.run(read)).resolves.toEqual(Buffer.from([0, 1]))
})

// The CommonJS and ES module builds of the package each have their own class
test.each([
  {
    transport: 'createModbusTransport',
    create: (connection: ModbusConnection): Transport => createModbusTransport(connection, 1),
  },
  {
    transport: 'SlaveTransport',
    create: (connection: ModbusConnection): Transport =>
      new SlaveTransport(1, connection, new Mutex(), 1),
  },
])('$transport uses a ModbusConnection from another copy of the package', async ({ create }) => {
  let OtherConnection: typeof ModbusConnection = ModbusConnection
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ;({ ModbusConnection: OtherConnection } = require('./connection.js') as {
      ModbusConnection: typeof ModbusConnection
    })
  })
  const client = Object.assign(createClient(), { setID: jest.fn() })
  const connection = new OtherConnection(client)
  expect(connection).not.toBeInstanceOf(ModbusConnection)

  await expect(create(connection).readHoldingRegisters(0, 1)).resolves.toEqual(Buffer.from([0, 1]))
})

// An open client would keep the lock on the serial port, so the reopen would fail
test.each([
  { isOpen: true, closes: 'closes' },
  { isOpen: false, closes: 'does not close' },
])('$closes a lost client when isOpen is $isOpen', ({ isOpen }) => {
  const client = createClient()
  new ModbusConnection(client, '/dev/ttyUSB0', jest.fn())

  client.isOpen = isOpen
  client.emit('error', new Error('EIO: i/o error, write'))

  expect(client.close).toHaveBeenCalledTimes(isOpen ? 1 : 0)
})

// A device that does not answer is not a lost port: the client stays open
test('keeps the client after a response timeout', async () => {
  let now = 0
  jest.spyOn(performance, 'now').mockImplementation(() => now)
  const client = createClient()
  const open = jest.fn(() => Promise.resolve(createClient()))
  const connection = new ModbusConnection(client, '/dev/ttyUSB0', open)
  const timeout = { name: 'TransactionTimedOutError', message: 'Timed out', errno: 'ETIMEDOUT' }
  jest.mocked(client.readHoldingRegisters).mockRejectedValueOnce(timeout)

  await expect(connection.run(read)).rejects.toBe(timeout)
  now += 60_000

  await expect(connection.run(read)).resolves.toEqual(Buffer.from([0, 1]))
  expect(client.readHoldingRegisters).toHaveBeenCalledTimes(2)
  expect(open).not.toHaveBeenCalled()
})

test('isConnectionLostError tells a lost connection from other errors', async () => {
  const client = createClient()
  const connection = new ModbusConnection(client, '/dev/ttyUSB0')
  client.isOpen = false
  client.emit('close')
  const lost = await connection.run(read).catch((error: unknown) => error)

  expect(isConnectionLostError(lost)).toBe(true)
  expect(isConnectionLostError(new Error('Timed out'))).toBe(false)
  expect(isConnectionLostError({ name: 'ConnectionLostError' })).toBe(false)
})

test('ten silent reads leave a serial connection open', async () => {
  const client = createClient()
  const connection = new ModbusConnection(client, '/dev/ttyUSB0', () =>
    Promise.resolve(createClient())
  )
  const timeout = Object.assign(new Error('Timed out'), { errno: 'ETIMEDOUT' })
  for (let i = 0; i < 10; i++) {
    await expect(connection.run(() => Promise.reject(timeout))).rejects.toBe(timeout)
  }
  await expect(connection.run(read)).resolves.toEqual(Buffer.from([0, 1]))
  expect(client.close).not.toHaveBeenCalled()
})

// The caller of a connection without onCloseError has no other way to see it
test('close() rejects with an error that the client throws when there is no onCloseError', async () => {
  const client = createClient()
  jest.mocked(client.close).mockImplementation(() => {
    throw new Error('Close failed')
  })

  await expect(new ModbusConnection(client).close()).rejects.toThrow('Close failed')
})
