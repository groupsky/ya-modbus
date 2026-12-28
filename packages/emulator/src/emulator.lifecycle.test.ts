/**
 * Tests for overlapping start() and stop() calls of ModbusEmulator (issue #272)
 *
 * TCP uses the real modbus-serial server, because only a real server binds a port. The serial
 * server is mocked.
 */

import { createServer } from 'node:net'

import { describe, it, expect, afterEach, beforeEach, jest } from '@jest/globals'

import { ModbusEmulator } from './emulator.js'
import { getFreePort } from './transports/test-free-port.js'

const HOST = '127.0.0.1'

type Callback = (err: Error | null) => void

// Stands in for the serial port. It opens and closes on the next turn of the event loop, and
// like a real port it cannot be opened twice, or closed when it is not open.
const serialPort = { isOpen: false, closeError: undefined as Error | undefined }

jest.mock('modbus-serial', () => ({
  ...jest.requireActual<object>('modbus-serial'),
  ServerSerial: jest.fn((_vector: unknown, options: { openCallback: Callback }) => {
    setImmediate(() => {
      if (serialPort.isOpen) {
        options.openCallback(new Error('Cannot lock port'))
        return
      }
      serialPort.isOpen = true
      options.openCallback(null)
    })
    return {
      on: jest.fn(),
      close: (cb: Callback) => {
        setImmediate(() => {
          if (!serialPort.isOpen || serialPort.closeError) {
            cb(serialPort.closeError ?? new Error('Port is not open'))
            return
          }
          serialPort.isOpen = false
          cb(null)
        })
      },
    }
  }),
}))

const isTcpPortFree = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, HOST, () => probe.close(() => resolve(true)))
  })

const cancelled = {
  status: 'rejected',
  reason: new Error('Transport stopped during initialization'),
}
const done = { status: 'fulfilled', value: undefined }

let emulator: ModbusEmulator

beforeEach(() => {
  serialPort.isOpen = false
  serialPort.closeError = undefined
})

afterEach(async () => {
  await emulator.stop()
})

describe.each(['tcp', 'rtu', 'memory'] as const)('ModbusEmulator on %s', (transport) => {
  let isPortFree: () => Promise<boolean>

  beforeEach(async () => {
    if (transport === 'tcp') {
      const port = await getFreePort()
      emulator = new ModbusEmulator({ transport, host: HOST, port })
      isPortFree = () => isTcpPortFree(port)
    } else {
      emulator = new ModbusEmulator({ transport, port: '/dev/ttyUSB0' })
      isPortFree = () => Promise.resolve(!serialPort.isOpen)
    }
  })

  it('resolves two stop() calls at the same time after the port is released', async () => {
    await emulator.start()

    const firstStop = emulator.stop()
    await emulator.stop()

    await expect(isPortFree()).resolves.toBe(true)
    await expect(firstStop).resolves.toBeUndefined()
  })

  it('releases the port and rejects start() when stop() is called during start()', async () => {
    let startError: unknown
    const start = emulator.start().catch((err: unknown) => (startError = err))

    await emulator.stop()

    // start() has rejected before stop() resolves
    expect(startError).toEqual(cancelled.reason)
    await expect(isPortFree()).resolves.toBe(true)
    await start
  })

  it('can start again after stop() during start()', async () => {
    const results = await Promise.allSettled([emulator.start(), emulator.stop(), emulator.stop()])
    expect(results).toEqual([cancelled, done, done])

    await expect(emulator.start()).resolves.toBeUndefined()
    await expect(emulator.start()).rejects.toThrow('Emulator already started')
  })

  it('rejects start() while another start() or a stop() is pending', async () => {
    const firstStart = emulator.start()
    await expect(emulator.start()).rejects.toThrow('Emulator already starting')
    await firstStart

    const stop = emulator.stop()
    await expect(emulator.start()).rejects.toThrow('Emulator is stopping')
    await stop
  })
})

it.each(['during start()', 'after start()'])(
  'rejects two stop() calls %s when closing fails, and the next stop() tries again',
  async (when) => {
    emulator = new ModbusEmulator({ transport: 'rtu', port: '/dev/ttyUSB0' })
    const start = emulator.start().catch(() => undefined)
    if (when === 'after start()') {
      await start
    }
    serialPort.closeError = new Error('Failed to close port')

    const results = await Promise.allSettled([emulator.stop(), emulator.stop()])

    const failed = { status: 'rejected', reason: serialPort.closeError }
    expect(results).toEqual([failed, failed])
    await expect(emulator.start()).rejects.toThrow('Emulator already started')

    serialPort.closeError = undefined
    await expect(emulator.stop()).resolves.toBeUndefined()
    expect(serialPort.isOpen).toBe(false)
  }
)
