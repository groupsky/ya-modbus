/**
 * Tests for RtuTransport with the real modbus-serial ServerSerial on a mocked serial port
 *
 * The tests with a mocked ServerSerial in rtu.test.ts cannot show which options reach the serial
 * port, because ServerSerial copies only some of them.
 */

import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'

import { RtuTransport, type RtuTransportConfig } from './rtu.js'

const PORT = '/dev/ttyMOCK0'

jest.mock('serialport', () => {
  const actual = jest.requireActual<{ SerialPortMock: unknown }>('serialport')
  return { ...actual, SerialPort: actual.SerialPortMock }
})

interface MockBinding {
  reset(): void
  createPort(path: string): void
  open(options: object): Promise<{ openOptions: object }>
}

const { binding } = jest.requireMock<{ SerialPort: { binding: MockBinding } }>(
  'serialport'
).SerialPort

describe('RtuTransport with the real ServerSerial', () => {
  let transport: RtuTransport | undefined

  beforeEach(() => {
    binding.createPort(PORT)
  })

  afterEach(async () => {
    await transport?.stop()
    transport = undefined
    jest.restoreAllMocks()
    binding.reset()
  })

  /** Start a transport and return the options its serial port is open with */
  async function openOptions(config: Omit<RtuTransportConfig, 'port'>): Promise<object> {
    const open = jest.spyOn(binding, 'open')
    transport = new RtuTransport({ port: PORT, ...config })
    await transport.start()

    expect(open).toHaveBeenCalledTimes(1)
    const port = await open.mock.results[0]!.value
    return (port as { openOptions: object }).openOptions
  }

  it('opens the port with 8 data bits, 1 stop bit and a lock by default', async () => {
    await expect(openOptions({})).resolves.toMatchObject({
      path: PORT,
      baudRate: 9600,
      parity: 'none',
      dataBits: 8,
      stopBits: 1,
      lock: true,
    })
  })

  it('opens the port with the defaults when a config file holds null', async () => {
    const config = { dataBits: null, stopBits: null } as unknown as RtuTransportConfig
    await expect(openOptions(config)).resolves.toMatchObject({ dataBits: 8, stopBits: 1 })
  })

  // ServerSerial drops the data bits and stop bits of its own options (#957)
  it.each<Omit<RtuTransportConfig, 'port'>>([
    { dataBits: 7 },
    { stopBits: 2 },
    { lock: false },
    { baudRate: 19200, parity: 'even', dataBits: 7, stopBits: 2, lock: false },
  ])('opens the port with %j', async (config) => {
    await expect(openOptions(config)).resolves.toMatchObject(config)
  })
})
