/**
 * Whole scans of an emulated device over a real TCP connection
 *
 * A proxy between the profiler and the emulator records the function code of every request. It can
 * also refuse requests, which the emulator does not do for a function code that it supports.
 */

import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net'

import { ModbusEmulator } from '@ya-modbus/emulator'
import { load } from 'js-yaml'

import { program } from './program.js'

const HOST = '127.0.0.1'
const ILLEGAL_FUNCTION = 1
const ILLEGAL_DATA_ADDRESS = 2

interface Request {
  functionCode: number
  address: number
  count: number
}

/** Gives the exception code for a request that the device refuses */
type Refuse = (request: Request) => number | undefined

interface Report {
  scan: { type: string }
  results: Array<{
    address: number
    type: string
    success: boolean
    value: unknown
    errorType?: string
  }>
}

const REGISTERS = {
  holding: { 0: 0x1234, 1: 1, 2: 65535 },
  input: { 0: 7, 2: 300 },
  coils: { 0: true, 3: true, 8: true, 9: true, 17: true },
  discreteInputs: { 1: true, 7: true, 10: true },
}

const values = (report: Report): unknown[] => report.results.map(({ value }) => value)

const bits = (count: number, on: number[]): boolean[] =>
  Array.from({ length: count }, (_, address) => on.includes(address))

describe('scan of an emulated device', () => {
  let emulator: ModbusEmulator
  let proxy: Server
  let sockets: Socket[]
  let requests: Request[]
  let refuse: Refuse
  let log: jest.SpyInstance

  beforeEach(async () => {
    requests = []
    sockets = []
    refuse = () => undefined
    log = jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true)

    emulator = new ModbusEmulator({ transport: 'tcp', host: HOST, port: 0 })
    emulator.addDevice({ slaveId: 1, registers: REGISTERS })
    await emulator.start()

    proxy = createServer((client) => {
      const device = connect(emulator.getTcpPort() as number, HOST)
      sockets.push(client, device)
      device.on('data', (data) => client.write(data))
      device.on('error', () => client.destroy())
      client.on('error', () => device.destroy())
      client.on('close', () => device.destroy())
      // The profiler waits for each response, so every chunk is one request
      client.on('data', (frame) => {
        const request = {
          functionCode: frame.readUInt8(7),
          address: frame.readUInt16BE(8),
          count: frame.readUInt16BE(10),
        }
        requests.push(request)
        const exceptionCode = refuse(request)
        if (exceptionCode === undefined) {
          device.write(frame)
        } else {
          const header = Buffer.from(frame.subarray(0, 7))
          header.writeUInt16BE(3, 4)
          client.write(
            Buffer.concat([header, Buffer.from([request.functionCode | 0x80, exceptionCode])])
          )
        }
      })
    })
    await new Promise<void>((resolve) => proxy.listen(0, HOST, resolve))
  })

  afterEach(async () => {
    jest.restoreAllMocks()
    sockets.forEach((socket) => socket.destroy())
    await new Promise((resolve) => proxy.close(resolve))
    await emulator.stop()
  })

  /** Runs the command line tool and returns what it prints */
  const profile = async (args: string): Promise<string> => {
    log.mockClear()
    const { port } = proxy.address() as AddressInfo
    await program.parseAsync(['--port', `${HOST}:${port}`, '--slave-id', '1', ...args.split(' ')], {
      from: 'user',
    })
    return log.mock.calls.map((call) => String(call[0] ?? '')).join('\n')
  }

  const scan = async (args: string): Promise<Report> =>
    JSON.parse(await profile(`${args} --format json`)) as Report

  // The batch of 9 starts the second and the third read in the middle of a byte
  it.each([
    { type: 'coil', functionCode: 1, end: 19, expected: bits(20, [0, 3, 8, 9, 17]) },
    { type: 'discrete', functionCode: 2, end: 10, expected: bits(11, [1, 7, 10]) },
    { type: 'holding', functionCode: 3, end: 2, expected: [0x1234, 1, 65535] },
    { type: 'input', functionCode: 4, end: 2, expected: [7, 0, 300] },
  ])('reads the values of type $type', async ({ type, functionCode, end, expected }) => {
    const report = await scan(`--type ${type} --end ${end} --batch 9`)

    expect(values(report)).toEqual(expected)
    expect(report.scan.type).toBe(type)
    expect(report.results.every((result) => result.success && result.type === type)).toBe(true)
    expect(new Set(requests.map((request) => request.functionCode))).toEqual(
      new Set([functionCode])
    )
  })

  it('scans holding registers 0 to 100 in batches of 10 by default', async () => {
    const report = await scan('--timeout 1000')

    expect(report.scan).toEqual({
      type: 'holding',
      startAddress: 0,
      endAddress: 100,
      batchSize: 10,
    })
    expect(requests[0]).toEqual({ functionCode: 3, address: 0, count: 10 })
    expect(requests).toHaveLength(11)
  })

  it('shows bits as true and false in the table', async () => {
    const output = await profile('--type coil --end 1')

    expect(output).toContain('Scanning coils from 0 to 1...')
    expect(output).toMatch(/0 .* coil .* OK .* true /)
    expect(output).toMatch(/1 .* coil .* OK .* false /)
  })

  it('shows bits as true and false in YAML', async () => {
    const report = load(await profile('--type discrete --end 1 --format yaml')) as Report

    expect(values(report)).toEqual([false, true])
  })

  it('reads the last addresses with the largest batch of bits', async () => {
    emulator.getDevice(1)?.setCoil(65535, true)

    const report = await scan('--type coil --start 63536 --end 65535 --batch 2000')

    expect(requests).toEqual([{ functionCode: 1, address: 63536, count: 2000 }])
    expect(report.results.filter(({ value }) => value === true)).toMatchObject([{ address: 65535 }])
  })

  it.each([
    { type: 'coil', functionCode: 1 },
    { type: 'discrete', functionCode: 2 },
  ])(
    'reports every address of type $type as failed when the device refuses the function',
    async ({ type, functionCode }) => {
      refuse = (request) => (request.functionCode === functionCode ? ILLEGAL_FUNCTION : undefined)

      const report = await scan(`--type ${type} --end 2`)

      expect(report.results).toMatchObject(
        [0, 1, 2].map((address) => ({
          address,
          type,
          success: false,
          value: null,
          errorType: 'modbus_exception',
        }))
      )
    }
  )

  it('reads coils one by one when the device refuses a batch', async () => {
    refuse = ({ address, count }) =>
      address <= 2 && address + count > 2 ? ILLEGAL_DATA_ADDRESS : undefined

    const report = await scan('--type coil --end 3')

    expect(values(report)).toEqual([true, false, null, true])
  })

  it('sends only read requests, also when the device refuses them', async () => {
    refuse = ({ address, count }) => (address + count > 2 ? ILLEGAL_DATA_ADDRESS : undefined)

    for (const type of ['holding', 'input', 'coil', 'discrete']) {
      await scan(`--type ${type} --end 2`)
    }

    // 1 to 4 are the read functions. The write functions are 5, 6, 15, 16, 22 and 23.
    expect(new Set(requests.map((request) => request.functionCode))).toEqual(new Set([1, 2, 3, 4]))
  })
})
