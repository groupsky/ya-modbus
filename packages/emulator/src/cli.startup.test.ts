/**
 * The bin file imports cli.ts and calls main(). Importing cli.ts must not start the
 * emulator by itself, otherwise it starts twice and prints the startup banner twice.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { getFreePort } from './transports/test-free-port.js'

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
  if (shutdown) {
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

test('help says TCP requires --host when using flags', async () => {
  process.argv = ['node', 'ya-modbus-emulator', '--help']
  const stdoutSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true)

  await expect(import('./cli.js')).rejects.toThrow('process.exit called')

  const help = stdoutSpy.mock.calls
    .map(([output]) => String(output))
    .join('')
    .replace(/\s+/g, ' ')
  expect(process.exit).toHaveBeenCalledWith(0)
  expect(help).toContain(
    '--host <host> TCP bind host (required with --transport tcp when using flags)'
  )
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
