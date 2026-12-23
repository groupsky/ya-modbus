import { once } from 'node:events'
import { createServer, Socket, type AddressInfo } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

import ModbusRTU from 'modbus-serial'

import { ModbusConnection } from './connection.js'
import { createTCPTransport } from './tcp-transport.js'

test('both closes finish after idle timeout even when the TCP peer never ends its side', async () => {
  let peer: Socket | undefined
  const server = createServer({ allowHalfOpen: true }, (socket) => {
    peer = socket
    socket.resume()
  })
  const socket = new Socket()
  try {
    server.listen(0, 'localhost')
    await once(server, 'listening')
    const { port, address } = server.address() as AddressInfo
    socket.connect(port, address)
    await once(socket, 'connect')
    const client = new ModbusRTU()
    await client.connectTCP(address, { port, socket, timeout: 50 })
    const connection = new ModbusConnection(client)
    // The idle timer has already fired and cannot rescue a hanging close.
    await once(socket, 'timeout')
    const closed = Promise.all([connection.close(), connection.close()])
    expect(await Promise.race([closed, sleep(1000, 'still open', { ref: false })])).toEqual([
      undefined,
      undefined,
    ])
    expect(socket.destroyed).toBe(true)
  } finally {
    socket.destroy()
    peer?.destroy()
    server.close()
  }
})

test('requests to a silent device reject at once when their transport is closed', async () => {
  const server = createServer()
  server.listen(0, 'localhost')
  await once(server, 'listening')
  const { port, address } = server.address() as AddressInfo
  try {
    const received = once(server, 'connection').then(([socket]) => once(socket as Socket, 'data'))
    const transport = await createTCPTransport({
      host: address,
      port,
      slaveId: 1,
      timeout: 1000,
      maxRetries: 1, // A retry after a timeout would hide a request that did not reject at once
    })
    const request = transport.readHoldingRegisters(0, 1)
    const error = request.catch((reason: unknown) => reason)
    await received
    const closed = transport.close()
    // The socket is still open here
    const later = transport.readHoldingRegisters(0, 1).catch((reason: unknown) => reason)
    expect(await error).toMatchObject({ name: 'ConnectionClosedError' })
    expect(await later).toMatchObject({ name: 'ConnectionClosedError' })
    await closed
  } finally {
    server.close()
  }
})
