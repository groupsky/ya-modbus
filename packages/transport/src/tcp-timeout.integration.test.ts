import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'

import ModbusRTU from 'modbus-serial'

import { ModbusConnection, REOPEN_DELAY_MS } from './connection.js'

test('only ten consecutive TCP timeouts across all slaves replace the socket', async () => {
  let connections = 0
  const server = createServer((socket) => {
    connections++
    socket.on('data', (request: Buffer) => {
      // Slave 1 stays silent on the first connection. Slaves 2 and 3 reply.
      if (connections === 1 && request[6] === 1) return
      const reply = request[6] === 3 ? [3, 0x83, 2] : [request.readUInt8(6), 3, 2, 0, 42]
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
    expect(connection.error).toBeUndefined()
    expect(connections).toBe(1)
    await timeout()
    expect(connection.error?.name).toBe('ConnectionLostError')
    jest.spyOn(performance, 'now').mockReturnValue(performance.now() + REOPEN_DELAY_MS)
    await expect(read(1)).resolves.toEqual([42])
    expect(connections).toBe(2)
  } finally {
    jest.restoreAllMocks()
    await connection.close()
    server.close()
  }
}, 10000)
