/**
 * Tests of the maxConnections option with the real modbus-serial server and client (issue #258)
 */

import { once } from 'node:events'
import { Socket } from 'node:net'

import { it, expect, afterEach } from '@jest/globals'
import ModbusRTU from 'modbus-serial'

import { ModbusEmulator } from './emulator.js'

const HOST = '127.0.0.1'

let emulator: ModbusEmulator
const clients: ModbusRTU[] = []

afterEach(async () => {
  await Promise.all(clients.splice(0).map(disconnect))
  await emulator.stop()
})

const startEmulator = async (maxConnections?: number | null): Promise<void> => {
  emulator = new ModbusEmulator({
    transport: 'tcp',
    host: HOST,
    port: 0,
    ...(maxConnections !== undefined && { maxConnections: maxConnections as number }),
  })
  emulator.addDevice({ slaveId: 1, registers: { holding: { 0: 230 } } })
  await emulator.start()
}

const connect = async (timeout = 2000): Promise<ModbusRTU> => {
  const client = new ModbusRTU()
  clients.push(client)
  await client.connectTCP(HOST, { port: emulator.getTcpPort() as number })
  client.setID(1)
  client.setTimeout(timeout)
  return client
}

// close() of modbus-serial never calls back when the connection is closed already
const disconnect = async (client: ModbusRTU): Promise<void> => {
  if (client.isOpen) {
    await new Promise<void>((resolve) => client.close(() => resolve()))
  }
}

const read = async (client: ModbusRTU): Promise<number[]> =>
  (await client.readHoldingRegisters(0, 1)).data

// Connects and waits until the emulator closes the connection
const expectDisconnected = async (): Promise<void> => {
  const socket = new Socket()
  socket.on('error', () => undefined) // a reset also closes the connection
  socket.resume()
  socket.connect(emulator.getTcpPort() as number, HOST)
  await once(socket, 'close')
}

it('disconnects a client above maxConnections and serves a new one after the first leaves', async () => {
  await startEmulator(1)
  const first = await connect()
  await expect(read(first)).resolves.toEqual([230])

  await expectDisconnected()
  await expect(read(first)).resolves.toEqual([230])

  await disconnect(first)
  // The emulator can notice that the first client left a moment after the client did
  let values: number[] | undefined
  for (let attempt = 0; attempt < 15 && !values; attempt++) {
    values = await connect(200) // a client that is disconnected fails at its timeout
      .then(read)
      .catch(() => undefined)
  }
  expect(values).toEqual([230])
})

it.each([undefined, null])('has no limit when maxConnections is %p', async (maxConnections) => {
  await startEmulator(maxConnections)

  const connected = await Promise.all(Array.from({ length: 20 }, () => connect()))

  await expect(Promise.all(connected.map(read))).resolves.toEqual(connected.map(() => [230]))
})
