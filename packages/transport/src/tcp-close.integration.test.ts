import { once } from 'node:events'
import { createServer, Socket, type AddressInfo } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

import ModbusRTU from 'modbus-serial'

import { ModbusConnection } from './connection.js'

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
