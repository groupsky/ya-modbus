import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'

import ModbusRTU from 'modbus-serial'

import { ModbusConnection } from './connection.js'

test('only ten consecutive TCP timeouts across all slaves replace the socket', async () => {
  let connections = 0
  const server = createServer((socket) => {
    connections++
    socket.on('data', (request: Buffer) => {
      // Slave 1 stays silent on the first connection. Slaves 2 to 4 reply.
      if (connections === 1 && request[6] === 1) return
      const replies: Record<number, number[]> = { 3: [3, 0x83, 2], 4: [4, 3, 4, 0, 42, 0, 42] }
      const id = request.readUInt8(6)
      const reply = replies[id] ?? [id, 3, 2, 0, 42]
      socket.write(
        Buffer.concat([request.subarray(0, 4), Buffer.from([0, reply.length, ...reply])])
      )
    })
  })
  server.listen(0, 'localhost')
  await once(server, 'listening')
  const { address, port } = server.address() as AddressInfo
  const open = async (): Promise<ModbusRTU> => {
    const client = new ModbusRTU()
    await client.connectTCP(address, { port })
    client.setTimeout(100)
    return client
  }
  const connection = new ModbusConnection(await open(), address, open)
  const read = (id: number): Promise<number[]> =>
    connection.run(async (client) => {
      client.setID(id)
      return (await client.readHoldingRegisters(0, 1)).data
    })
  const timeout = async (): Promise<void> => {
    await expect(read(1)).rejects.toMatchObject({ errno: 'ETIMEDOUT' })
  }
  const nineTimeouts = async (): Promise<void> => {
    for (let i = 0; i < 9; i++) await timeout()
  }
  try {
    await nineTimeouts()
    await expect(read(2)).resolves.toEqual([42])
    await nineTimeouts()
    await expect(read(3)).rejects.toMatchObject({ modbusCode: 2 })
    await nineTimeouts()
    // Slave 4 answers with a wrong length
    await expect(read(4)).rejects.toThrow('Data length error')
    await nineTimeouts()
    expect(connection.error).toBeUndefined()
    expect(connections).toBe(1)
    await timeout()
    expect(connection.error?.name).toBe('ConnectionLostError')
    // No reopen delay: the working slave answers at once
    await expect(read(2)).resolves.toEqual([42])
    expect(connections).toBe(2)
  } finally {
    await connection.close()
    server.close()
  }
}, 10000)

test('timeouts do not close a TCP client that cannot be opened again', async () => {
  let requests = 0
  const server = createServer((socket) => {
    socket.on('data', (request: Buffer) => {
      if (++requests <= 10) return
      socket.write(Buffer.concat([request.subarray(0, 4), Buffer.from([0, 5, 1, 3, 2, 0, 42])]))
    })
  })
  server.listen(0, 'localhost')
  await once(server, 'listening')
  const { address, port } = server.address() as AddressInfo
  const client = new ModbusRTU()
  await client.connectTCP(address, { port })
  client.setID(1)
  client.setTimeout(100)
  const connection = new ModbusConnection(client)
  const read = (): Promise<unknown> => connection.run((c) => c.readHoldingRegisters(0, 1))
  try {
    for (let i = 0; i < 10; i++) {
      await expect(read()).rejects.toMatchObject({ errno: 'ETIMEDOUT' })
    }
    await expect(read()).resolves.toMatchObject({ data: [42] })
  } finally {
    await connection.close()
    server.close()
  }
}, 10000)
