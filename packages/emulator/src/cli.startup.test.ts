/**
 * The bin file imports cli.ts and calls main(). Importing cli.ts must not start the
 * emulator by itself, otherwise it starts twice and prints the startup banner twice.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { ModbusEmulator as Emulator } from './emulator.js'
import type { MemoryTransport } from './transports/memory.js'
import { getFreePort } from './transports/test-free-port.js'

jest.mock('./transports/rtu.js')
const dir = mkdtempSync(join(tmpdir(), 'emulator-cli-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const originalArgv = process.argv
const startBanner = '[INFO] Starting Modbus emulator...'
const tcpArgs = [
  'node',
  'ya-modbus-emulator',
  '--transport',
  'tcp',
  '--host',
  'localhost',
  '--slave-id',
  '1',
]
let logSpy: jest.SpyInstance
let signalListenersBefore: Record<'SIGINT' | 'SIGTERM', NodeJS.SignalsListener[]>

const countBanners = (): number => logSpy.mock.calls.filter(([line]) => line === startBanner).length
const flushPendingWork = async (): Promise<void> => {
  await new Promise((resolve) => setImmediate(resolve))
}

beforeEach(() => {
  jest.resetModules()
  process.argv = ['node', 'ya-modbus-emulator', '--transport', 'memory', '--slave-id', '1']
  logSpy = jest.spyOn(console, 'log').mockImplementation()
  jest.spyOn(process, 'exit').mockImplementation(() => {
    throw new Error('process.exit called')
  })
  signalListenersBefore = {
    SIGINT: process.listeners('SIGINT'),
    SIGTERM: process.listeners('SIGTERM'),
  }
})

afterEach(async () => {
  process.argv = originalArgv
  const shutdown = process
    .listeners('SIGTERM')
    .find((listener) => !signalListenersBefore.SIGTERM.includes(listener))
  if (shutdown && !jest.mocked(process.exit).mock.calls.some(([code]) => code === 0)) {
    await new Promise<void>((resolve) => {
      jest.mocked(process.exit).mockImplementationOnce(() => {
        resolve()
        return undefined as never
      })
      shutdown('SIGTERM')
    })
  }

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    for (const listener of process.listeners(signal)) {
      if (!signalListenersBefore[signal].includes(listener)) {
        process.removeListener(signal, listener)
      }
    }
  }
  jest.restoreAllMocks()
})

test('importing the CLI module does not start the emulator', async () => {
  await import('./cli.js')
  await flushPendingWork()

  expect(countBanners()).toBe(0)
})

test('calling main() after importing the CLI module starts the emulator once', async () => {
  const { main } = await import('./cli.js')
  await main()
  await flushPendingWork()

  expect(countBanners()).toBe(1)
})

test.each([
  {
    flag: '--host',
    line: '--host <host> TCP bind host (required with --transport tcp when using flags)',
  },
  // Issue #176: --quiet keeps the request log that --verbose asks for
  {
    flag: '--quiet',
    line: '--quiet Hide info messages. Errors and the request log of --verbose still print',
  },
])('help describes $flag', async ({ line }) => {
  process.argv = ['node', 'ya-modbus-emulator', '--help']
  const stdoutSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true)

  await expect(import('./cli.js')).rejects.toThrow('process.exit called')

  const help = stdoutSpy.mock.calls
    .map(([output]) => String(output))
    .join('')
    .replace(/\s+/g, ' ')
  expect(process.exit).toHaveBeenCalledWith(0)
  expect(help).toContain(line)
})

test('TCP flags without a host tell the user to pass --host', async () => {
  process.argv = [
    'node',
    'ya-modbus-emulator',
    '--transport',
    'tcp',
    '--port',
    '0',
    '--slave-id',
    '1',
  ]
  const errorSpy = jest.spyOn(console, 'error').mockImplementation()

  const { main } = await import('./cli.js')
  await expect(main()).rejects.toThrow('process.exit called')

  expect(process.exit).toHaveBeenCalledWith(1)
  expect(errorSpy).toHaveBeenCalledWith('Error: --host is required with --transport tcp')
})

test.each(['a specified port', 'port 0'])(
  'starts TCP on %s and reports the bound port',
  async (mode) => {
    const port = mode === 'port 0' ? 0 : await getFreePort()
    process.argv = [...tcpArgs, '--port', String(port)]

    const { main } = await import('./cli.js')
    await main()

    const banner = logSpy.mock.calls.find(
      (args): args is [string] =>
        typeof args[0] === 'string' && /^\[INFO\] Transport: TCP on \d+$/.test(args[0])
    )
    const boundPort = Number(banner?.[0].split(' ').at(-1))
    expect(boundPort).toBeGreaterThan(0)
    const anyPort = expect.any(Number)
    expect(boundPort).toEqual(port === 0 ? anyPort : port)

    const socket = createConnection({ host: 'localhost', port: boundPort })
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', resolve)
        socket.once('error', reject)
      })
    } finally {
      socket.destroy()
    }
  }
)

test.each(['abc', '5020abc', ''])(
  'rejects invalid TCP port %j with a clear error',
  async (port) => {
    process.argv = [...tcpArgs, '--port', port]
    const errorSpy = jest.spyOn(console, 'error').mockImplementation()

    const { main } = await import('./cli.js')
    await expect(main()).rejects.toThrow('process.exit called')

    expect(process.exit).toHaveBeenCalledWith(1)
    expect(errorSpy).toHaveBeenCalledWith(
      '[ERROR]',
      `TCP port must be a whole number from 0 to 65535 (0 picks a free port), got ${JSON.stringify(port)}`
    )
  }
)

test.each([
  ['--slave-id', 'abc', 'Slave ID must be a whole number from 1 to 247, got "abc"'],
  ['--slave-id', '0', 'Slave ID must be a whole number from 1 to 247, got 0'],
  ['--slave-id', '1x', 'Slave ID must be a whole number from 1 to 247, got "1x"'],
  ['--baud-rate', 'abc', 'Baud rate must be a whole number above 0, got "abc"'],
  ['--baud-rate', '9600abc', 'Baud rate must be a whole number above 0, got "9600abc"'],
  ['--parity', 'foo', 'Parity must be none, even or odd, got "foo"'],
  ['--port', ' ', 'RTU transport requires port (serial port path)'],
])('rejects %s %j with a clear error', async (flag, value, message) => {
  // The last value of a flag counts. The config is rejected before a serial port is opened.
  process.argv = [
    ...['node', 'ya-modbus-emulator', '--transport', 'rtu', '--port', '/dev/does-not-exist'],
    ...['--slave-id', '1', flag, value],
  ]
  const errorSpy = jest.spyOn(console, 'error').mockImplementation()

  const { main } = await import('./cli.js')
  await expect(main()).rejects.toThrow('process.exit called')

  expect(process.exit).toHaveBeenCalledWith(1)
  expect(errorSpy).toHaveBeenCalledWith('[ERROR]', message)
})

test('a config file can set maxConnections', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'emulator-cli-'))
  const file = join(dir, 'config.yaml')
  writeFileSync(
    file,
    'transport: { type: tcp, host: 127.0.0.1, port: 0, maxConnections: 0 }\ndevices: [{ slaveId: 1 }]\n'
  )
  process.argv = ['node', 'ya-modbus-emulator', '--config', file]
  const errorSpy = jest.spyOn(console, 'error').mockImplementation()
  try {
    const { main } = await import('./cli.js')
    await expect(main()).rejects.toThrow('process.exit called')
  } finally {
    rmSync(dir, { recursive: true })
  }

  // The error shows that the value reaches the emulator
  expect(errorSpy).toHaveBeenCalledWith(
    '[ERROR]',
    'Maximum number of connections must be a whole number of 1 or more, got 0'
  )
})

async function run(...args: string[]): Promise<void> {
  process.argv = ['node', 'ya-modbus-emulator', ...args]
  const { main } = await import('./cli.js')
  await main()
}

test.each([
  { args: [], message: '--transport is required' },
  { args: ['--transport', 'memory'], message: '--slave-id is required' },
  { args: ['--config', join(dir, 'missing.yaml')], message: 'missing.yaml' },
])('exits with a clear error for $args', async ({ args, message }) => {
  const error = jest.spyOn(console, 'error').mockImplementation()
  await expect(run(...args)).rejects.toThrow('process.exit called')
  expect(process.exit).toHaveBeenCalledWith(1)
  expect(error.mock.calls[0]?.join(' ')).toContain(message)
})

const serial = { port: 'mock-port', baudRate: 19200, parity: 'even', lock: false }

test('passes RTU flags to the serial transport', async () => {
  const { RtuTransport } = await import('./transports/rtu.js')
  await run(
    '--transport',
    'rtu',
    '--port',
    serial.port,
    '--baud-rate',
    '19200',
    '--parity',
    'even',
    '--no-lock',
    '--slave-id',
    '7'
  )
  expect(RtuTransport).toHaveBeenCalledWith(serial)
})

test.each([
  [
    'yaml',
    `transport:
  type: rtu
  port: mock-port
  baudRate: 19200
  parity: even
  dataBits: 7
  stopBits: 2
  lock: false
devices:
  - slaveId: 7
  - slaveId: 9`,
  ],
  [
    'json',
    JSON.stringify({
      transport: { type: 'rtu', ...serial, dataBits: 7, stopBits: 2 },
      devices: [{ slaveId: 7 }, { slaveId: 9 }],
    }),
  ],
])('loads transport settings and both devices from %s', async (extension, content) => {
  const path = join(dir, 'devices.' + extension)
  writeFileSync(path, content)
  const { RtuTransport } = await import('./transports/rtu.js')
  const { ModbusEmulator } = await import('./emulator.js')
  const start = jest.spyOn(ModbusEmulator.prototype, 'start')
  await run('--config', path)
  expect(RtuTransport).toHaveBeenCalledWith({ ...serial, dataBits: 7, stopBits: 2 })
  const emulator = start.mock.contexts[0] as Emulator
  expect(emulator.getDevice(7)).toBeDefined()
  expect(emulator.getDevice(9)).toBeDefined()
})

test('passes the TCP host from a config file to the transport', async () => {
  const path = join(dir, 'tcp.json')
  const transport = { type: 'tcp', host: 'localhost', port: 0 }
  writeFileSync(path, JSON.stringify({ transport, devices: [{ slaveId: 1 }] }))
  await run('--config', path)
  expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/^\[INFO\] Transport: TCP on \d+$/))
})

function memoryArgs(fromFile: boolean): string[] {
  if (!fromFile) return ['--transport', 'memory', '--slave-id', '1']
  const path = join(dir, 'memory.json')
  writeFileSync(path, JSON.stringify({ transport: { type: 'memory' }, devices: [{ slaveId: 1 }] }))
  return ['--config', path]
}

const fileAndQuiet = [
  { fromFile: false, quiet: false },
  { fromFile: false, quiet: true },
  { fromFile: true, quiet: false },
  { fromFile: true, quiet: true },
]

test.each(fileAndQuiet)('logs requests and shuts down with %j', async ({ fromFile, quiet }) => {
  const { MemoryTransport } = await import('./transports/memory.js')
  const start = jest.spyOn(MemoryTransport.prototype, 'start')
  const stop = jest.spyOn(MemoryTransport.prototype, 'stop')
  await run(...memoryArgs(fromFile), '--verbose', ...(quiet ? ['--quiet'] : []))
  expect(countBanners()).toBe(quiet ? 0 : 1)
  const transport = start.mock.contexts[0] as MemoryTransport
  const beforeRequest = logSpy.mock.calls.length
  await transport.sendRequest(1, Buffer.from([1, 3, 0, 0, 0, 1]))
  expect(logSpy.mock.calls.slice(beforeRequest)).toContainEqual([
    expect.stringMatching(/^\[VERBOSE\]/),
  ])
  jest.spyOn(process, 'exit').mockImplementation(() => undefined as never)
  const signal = fromFile ? 'SIGINT' : 'SIGTERM'
  const shutdown = process
    .listeners(signal)
    .find((listener) => !signalListenersBefore[signal].includes(listener))
  shutdown?.(signal)
  await flushPendingWork()
  expect(stop).toHaveBeenCalledTimes(1)
  expect(process.exit).toHaveBeenCalledWith(0)
  expect(logSpy.mock.calls.every(([line]) => String(line).startsWith('[VERBOSE]'))).toBe(quiet)
})

test.each(fileAndQuiet)('omits verbose output with %j', async ({ fromFile, quiet }) => {
  const { MemoryTransport } = await import('./transports/memory.js')
  const start = jest.spyOn(MemoryTransport.prototype, 'start')
  await run(...memoryArgs(fromFile), ...(quiet ? ['--quiet'] : []))
  const transport = start.mock.contexts[0] as MemoryTransport
  await transport.sendRequest(1, Buffer.from([1, 3, 0, 0, 0, 1]))
  expect(logSpy).not.toHaveBeenCalledWith(expect.stringContaining('[VERBOSE]'))
  expect(countBanners()).toBe(quiet ? 0 : 1)
})
