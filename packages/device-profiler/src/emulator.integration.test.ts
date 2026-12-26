/**
 * Whole scans of an emulated device over a real TCP connection
 *
 * A proxy between the profiler and the emulator records the function code of every request. It can
 * also refuse requests with any exception code, or leave them without an answer.
 */

import { existsSync, rmSync } from 'node:fs'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { connect, createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { ModbusEmulator } from '@ya-modbus/emulator'
import { load } from 'js-yaml'

// The loader of the emulator command line tool, which the package does not export
import { loadConfig } from '../../emulator/src/utils/config-loader.js'

import { program } from './program.js'

const HOST = '127.0.0.1'
const ILLEGAL_FUNCTION = 1
const ILLEGAL_DATA_ADDRESS = 2
const DEVICE_BUSY = 6

interface Request {
  functionCode: number
  address: number
  count: number
}

/** Gives the exception code for a request that the device refuses, or 'silence' for no answer */
type Refuse = (request: Request) => number | 'silence' | undefined

interface Report {
  scan: { type: string | string[] }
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
    jest.spyOn(process.stdout, 'write').mockImplementation(((_text: string, done?: () => void) => {
      done?.()
      return true
    }) as typeof process.stdout.write)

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
        } else if (exceptionCode !== 'silence') {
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

  it('scans several register types in one run', async () => {
    const report = await scan('--type coil input coil --end 1')

    expect(report.scan.type).toEqual(['coil', 'input'])
    expect(report.results).toMatchObject([
      { type: 'coil', address: 0, value: true },
      { type: 'coil', address: 1, value: false },
      { type: 'input', address: 0, value: 7 },
      { type: 'input', address: 1, value: 0 },
    ])
  })

  it('shows one progress for all register types', async () => {
    const output = await profile('--type holding coil --end 1')

    expect(output).toContain('Scanning holding registers and coils from 0 to 1...')
    const progress = jest.mocked(process.stdout.write).mock.calls.map(([text]) => String(text))
    expect(progress.at(-1)).toContain('Progress: 4/4 (100%)')
  })

  describe('--emulator-config', () => {
    const ALL_TYPES = '--type holding input coil discrete --end 19'
    let directory: string
    let consoleError: jest.SpyInstance

    beforeEach(async () => {
      directory = await mkdtemp(join(tmpdir(), 'profiler-emulator-'))
      consoleError = jest.spyOn(console, 'error').mockImplementation()
    })

    afterEach(async () => {
      await rm(directory, { recursive: true, force: true })
    })

    /** Replaces the emulated device by one from the config file */
    const startFromFile = async (file: string): Promise<void> => {
      const { transport, devices } = await loadConfig(file)
      await emulator.stop()
      // Port 0 is a free port, so the test does not need the port of the file
      emulator = new ModbusEmulator({ ...transport, transport: transport.type, port: 0 })
      devices.forEach((device) => emulator.addDevice(device))
      await emulator.start()
    }

    it.each(['yaml', 'yml', 'json'])(
      'gives the same registers and values when the emulator starts with the .%s file',
      async (extension) => {
        const file = join(directory, `device.${extension}`)

        const first = await scan(`${ALL_TYPES} --emulator-config ${file}`)
        await startFromFile(file)
        const second = await scan(ALL_TYPES)

        const readings = ({ results }: Report): unknown[] =>
          results.map(({ type, address, success, value }) => ({ type, address, success, value }))
        expect(readings(first)).toHaveLength(80)
        expect(
          readings(first).filter((reading) => JSON.stringify(reading).includes('null'))
        ).toEqual([])
        expect(readings(second)).toEqual(readings(first))
        expect(consoleError.mock.calls).toEqual([
          [`Wrote an emulator config with 80 values to ${file}`],
        ])
      }
    )

    it('leaves out what the device refused, and says so', async () => {
      const file = join(directory, 'device.json')
      refuse = ({ functionCode, address, count }) =>
        functionCode === 2 || address + count > 2 ? ILLEGAL_DATA_ADDRESS : undefined

      await scan(`--type holding discrete --end 2 --emulator-config ${file}`)

      expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({
        transport: { type: 'tcp', host: '127.0.0.1', port: 5020 },
        devices: [
          {
            slaveId: 1,
            refuseUnknownAddresses: true,
            registers: { holding: { 0: 0x1234, 1: 1 } },
          },
        ],
      })
      expect(consoleError).toHaveBeenCalledWith(
        `Wrote an emulator config with 2 values to ${file}. Refused by the device: 4. ` +
          'The emulator refuses every address not in the file'
      )
    })

    it('shows the same refused addresses when the emulator starts with the file', async () => {
      const file = join(directory, 'device.yaml')
      // Few addresses, because the transport repeats every refused read
      const types = '--type holding input coil discrete --end 2 --batch 1'
      // The device has the addresses 0 and 2 of every type, but no discrete inputs
      refuse = ({ functionCode, address }) => {
        if (functionCode === 2) return ILLEGAL_FUNCTION
        return address === 1 ? ILLEGAL_DATA_ADDRESS : undefined
      }

      const first = await scan(`${types} --emulator-config ${file}`)
      refuse = () => undefined
      await startFromFile(file)
      const second = await scan(types)

      const readings = ({ results }: Report): unknown[] =>
        results.map(({ type, address, success, value, errorType }) => ({
          type,
          address,
          success,
          value,
          errorType,
        }))
      expect(first.results.map(({ success }) => success)).toEqual([
        ...[true, false, true],
        ...[true, false, true],
        ...[true, false, true],
        ...[false, false, false],
      ])
      expect(readings(second)).toEqual(readings(first))
    }, 20_000)

    it.each([
      {
        name: 'the device refused nothing',
        refusedFrom: 6,
        option: undefined,
        message:
          'Failed for another reason and left out: holding registers 1-2, 4 and coils 1. ' +
          'The emulator answers 0 for them',
      },
      {
        name: 'the device refused other addresses',
        refusedFrom: 5,
        option: true,
        message:
          'Refused by the device: 2. The emulator refuses every address not in the file. ' +
          'Failed for another reason and left out: holding registers 1-2, 4 and coils 1. ' +
          'The emulator refuses them too',
      },
    ])(
      'names the addresses that failed for another reason when $name',
      async ({ refusedFrom, option, message }) => {
        const file = join(directory, 'device.json')
        refuse = ({ functionCode, address }) => {
          if ((functionCode === 3 ? [1, 2, 4] : [1]).includes(address)) return DEVICE_BUSY
          return address >= refusedFrom ? ILLEGAL_DATA_ADDRESS : undefined
        }

        await scan(`--type holding coil --end 5 --batch 1 --emulator-config ${file}`)

        const { devices } = await loadConfig(file)
        expect(devices[0]?.refuseUnknownAddresses).toBe(option)
        expect(consoleError.mock.calls).toEqual([[expect.stringMatching(/^Wrote .* values to /)]])
        expect(String(consoleError.mock.calls[0]?.[0])).toContain(`${file}. ${message}`)
      }
    )

    it('does not take a timeout for a refused address', async () => {
      const file = join(directory, 'device.json')
      refuse = ({ address, count }) => (address + count > 2 ? 'silence' : undefined)

      await scan(`--end 2 --batch 1 --timeout 50 --emulator-config ${file}`)

      expect((await loadConfig(file)).devices).toEqual([
        { slaveId: 1, registers: { holding: { 0: 0x1234, 1: 1 } } },
      ])
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('left out: holding registers 2. The emulator answers 0 for them')
      )
    })

    it('writes the file before it prints the table', async () => {
      const file = join(directory, 'device.yaml')
      let existedBefore: boolean | undefined
      log.mockImplementation((text?: string) => {
        if (text?.includes('Address')) existedBefore = existsSync(file)
      })

      await profile(`--type coil --end 1 --emulator-config ${file}`)

      expect(existedBefore).toBe(true)
    })

    // A program that reads both files from named pipes opens the one with the result first
    it('writes the --output file before the config file', async () => {
      const [output, file] = ['scan.json', 'device.json'].map((name) => join(directory, name)) as [
        string,
        string,
      ]

      await profile(`--type coil --end 1 --output ${output} --emulator-config ${file}`)

      const [first, second] = [await stat(output), await stat(file)]
      expect(first.mtimeMs).toBeLessThanOrEqual(second.mtimeMs)
      expect(consoleError.mock.calls.map(([text]) => String(text).split(' to ')[1])).toEqual([
        output,
        file,
      ])
    })

    it('writes no connection details of the device, and warns about sharing', async () => {
      const file = join(directory, 'device.yaml')

      await scan(`--type coil --end 1 --emulator-config ${file}`)

      expect(await readFile(file, 'utf8'))
        .toBe(`# Config for ya-modbus-emulator, made from a scan with ya-modbus-profile.
# Before you share it: the registers of a device can hold its serial number or network settings.
transport:
  type: tcp
  host: 127.0.0.1
  port: 5020
devices:
  - slaveId: 1
    registers:
      coils:
        0: true
        1: false
`)
    })

    describe('errors', () => {
      beforeEach(() => {
        jest.spyOn(process, 'exit').mockImplementation((() => undefined) as () => never)
      })

      it('prints the result and writes no file when nothing could be read', async () => {
        const file = join(directory, 'device.yaml')
        refuse = () => ILLEGAL_FUNCTION

        const report = await scan(`--type coil --end 1 --emulator-config ${file}`)

        expect(report.results).toHaveLength(2)
        await expect(readFile(file)).rejects.toThrow('ENOENT')
        expect(consoleError).toHaveBeenCalledWith(
          'Error:',
          `No address could be read, so there is no emulator config to write to ${file}`
        )
        expect(process.exit).toHaveBeenCalledWith(1)
      })

      it('prints the result when the file cannot be written after the scan', async () => {
        const file = join(directory, 'device.yaml')
        // The directory is there when the scan starts, and gone when it ends
        refuse = () => {
          rmSync(directory, { recursive: true, force: true })
          return undefined
        }

        const report = await scan(`--type coil --end 1 --emulator-config ${file}`)

        expect(values(report)).toEqual([true, false])
        expect(consoleError).toHaveBeenCalledWith(
          'Error:',
          expect.stringContaining(`Cannot write to ${file}: ENOENT`)
        )
        expect(process.exit).toHaveBeenCalledWith(1)
      })

      // The process exits after the error, and what is still on its way to a pipe is lost
      it('waits until the result is printed before it gives the error', async () => {
        const events: string[] = []
        const slowPipe = ((_text: string, done?: () => void) => {
          if (done) {
            setTimeout(() => {
              events.push('printed')
              done()
            }, 50)
          }
          return false
        }) as typeof process.stdout.write
        jest.mocked(process.stdout.write).mockImplementation(slowPipe)
        jest.mocked(process.exit).mockImplementation((() => events.push('exit')) as () => never)
        refuse = () => ILLEGAL_FUNCTION

        await scan(`--type coil --end 0 --emulator-config ${join(directory, 'device.yaml')}`)

        expect(events).toEqual(['printed', 'exit'])
      })

      it('gives both errors when both files cannot be written', async () => {
        const outputDirectory = await mkdtemp(join(directory, 'output-'))
        const [output, file] = ['scan.json', 'device.json'].map((name) =>
          join(outputDirectory, name)
        ) as [string, string]
        refuse = () => {
          rmSync(outputDirectory, { recursive: true, force: true })
          return undefined
        }

        await profile(`--type coil --end 1 --output ${output} --emulator-config ${file}`)

        const message = String(consoleError.mock.calls[0]?.[1])
        expect(message).toContain(`Cannot write to ${output}: ENOENT`)
        expect(message).toContain(`Cannot write to ${file}: ENOENT`)
        expect(process.exit).toHaveBeenCalledWith(1)
      })

      it('writes the config also when the --output file cannot be written', async () => {
        const outputDirectory = await mkdtemp(join(directory, 'output-'))
        const output = join(outputDirectory, 'scan.json')
        const file = join(directory, 'device.json')
        refuse = () => {
          rmSync(outputDirectory, { recursive: true, force: true })
          return undefined
        }

        await profile(`--type coil --end 1 --output ${output} --emulator-config ${file}`)

        expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({
          devices: [{ registers: { coils: { 0: true, 1: false } } }],
        })
        expect(consoleError).toHaveBeenCalledWith(
          'Error:',
          expect.stringContaining(`Cannot write to ${output}: ENOENT`)
        )
        expect(process.exit).toHaveBeenCalledWith(1)
      })

      it.each([
        {
          name: 'a name that the emulator cannot read',
          file: 'device.txt',
          message: 'Use a .yaml',
        },
        { name: 'a missing directory', file: 'missing/device.yaml', message: 'Cannot write to' },
        {
          name: 'the same file as --output',
          file: 'device.yaml',
          args: '--output ./device.yaml',
          message: 'must be two different files',
        },
      ])('rejects $name before the scan', async ({ file, args = '', message }) => {
        const inDirectory = (text: string): string => text.replace('./', `${directory}/./`)

        await profile(
          `--end 1 --emulator-config ${join(directory, file)} ${inDirectory(args)}`.trim()
        )

        expect(consoleError).toHaveBeenCalledWith('Error:', expect.stringContaining(message))
        expect(process.exit).toHaveBeenCalledWith(1)
        expect(requests).toEqual([])
      })
    })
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
