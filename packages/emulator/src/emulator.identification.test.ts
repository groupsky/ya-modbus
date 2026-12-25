/**
 * Tests of Read Device Identification (function code 0x2B, issue #324) with the real
 * modbus-serial client
 *
 * The RTU transport needs a serial port. Its service vector is served by a real ServerTCP, which
 * uses the same modbus-serial handlers as ServerSerial, so the tests see what a client gets.
 */

import { describe, it, expect, afterEach, beforeEach, jest } from '@jest/globals'
import ModbusRTU, { ServerTCP } from 'modbus-serial'

import { ModbusEmulator } from './emulator.js'
import type { DeviceConfig, DeviceIdentification } from './types/config.js'

const HOST = '127.0.0.1'
const BASIC = 1
const REGULAR = 2
const SPECIFIC = 4
const MODEL_NAME = 5

type Vector = ConstructorParameters<typeof ServerTCP>[0]
const mockSerial: { vector: Vector } = { vector: {} }

jest.mock('modbus-serial', () => ({
  ...jest.requireActual<object>('modbus-serial'),
  __esModule: true,
  ServerSerial: jest.fn((vector: Vector, options: { openCallback: (err: null) => void }) => {
    mockSerial.vector = vector
    setImmediate(() => options.openCallback(null))
    return { on: jest.fn(), close: (cb: (err: null) => void) => cb(null) }
  }),
}))

const IDENTIFICATION = { vendorName: 'Example', productCode: 'EX-1', revision: '1.0' }
const LONGEST = {
  vendorName: 'v'.repeat(58),
  productCode: 'p'.repeat(58),
  revision: 'r'.repeat(58),
  modelName: 'm'.repeat(58),
}
const DEVICES: DeviceConfig[] = [
  { slaveId: 1, identification: { ...IDENTIFICATION, modelName: 'Example 1' } },
  { slaveId: 2, identification: IDENTIFICATION },
  { slaveId: 3 },
  { slaveId: 5, identification: LONGEST },
  { slaveId: 4, identification: IDENTIFICATION, timing: { minGapAfterOtherSlave: 60_000 } },
]
const NO_DEVICE = 9

describe.each(['tcp', 'rtu'] as const)('Read Device Identification on %s', (transport) => {
  let emulator: ModbusEmulator
  let serialServer: ServerTCP | undefined
  let client: ModbusRTU
  let logSpy: jest.SpiedFunction<typeof console.log>

  beforeEach(async () => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined)
    emulator = new ModbusEmulator({
      transport,
      ...(transport === 'tcp' ? { host: HOST, port: 0 } : { port: '/dev/ttyUSB0' }),
      verbose: true,
    })
    DEVICES.forEach((device) => emulator.addDevice(device))
    await emulator.start()

    let port = emulator.getTcpPort()
    if (transport === 'rtu') {
      // ServerTCP turns the number 0 into 502, but not the string
      const options = { host: HOST, port: '0' as unknown as number, unitID: 255 }
      const server = new ServerTCP(mockSerial.vector, options)
      await new Promise<void>((resolve) => server.once('initialized', resolve))
      serialServer = server
      port = (
        server as unknown as { _server: { address: () => { port: number } } }
      )._server.address().port
    }
    client = new ModbusRTU()
    await client.connectTCP(HOST, { port: port as number })
    client.setTimeout(300)
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => client.close(() => resolve()))
    await new Promise<void>((resolve) =>
      serialServer ? serialServer.close(() => resolve()) : resolve()
    )
    serialServer = undefined
    await emulator.stop()
    logSpy.mockRestore()
  })

  const identify = (slaveId: number, code = BASIC, objectId = 0): Promise<unknown> => {
    client.setID(slaveId)
    return client.readDeviceIdentification(code, objectId).then(({ data }) => data)
  }

  it('answers for a device with an identification and logs it', async () => {
    await expect(identify(2)).resolves.toEqual({ 0: 'Example', 1: 'EX-1', 2: '1.0' })
    await expect(identify(1, REGULAR)).resolves.toMatchObject({ 0: 'Example', 5: 'Example 1' })

    expect(logSpy.mock.calls).toEqual([
      ['[VERBOSE] IDENTIFY slave=2'],
      ['[VERBOSE] IDENTIFY slave=1'],
    ])
  })

  it('answers with the longest texts in one response', async () => {
    // A second part that starts at the model name would never come (see validate-config.ts)
    await expect(identify(5)).resolves.toEqual({
      0: LONGEST.vendorName,
      1: LONGEST.productCode,
      2: LONGEST.revision,
      5: LONGEST.modelName,
    })
  })

  it('answers a request for the model name only', async () => {
    await expect(identify(1, SPECIFIC, MODEL_NAME)).resolves.toEqual({ 5: 'Example 1' })
  })

  it('answers a request for the model name with exception 0x02 when the device has none', async () => {
    await expect(identify(2, SPECIFIC, MODEL_NAME)).rejects.toMatchObject({ modbusCode: 0x02 })
  })

  it('answers with exception 0x01 for a device without an identification', async () => {
    await expect(identify(3)).rejects.toMatchObject({ modbusCode: 0x01 })
    expect(logSpy.mock.calls).toEqual([
      ['[VERBOSE] EXCEPTION slave=3 func=0x2B code=0x01 (Illegal Function)'],
    ])
  })

  it('treats a slave ID without a device like a read does', async () => {
    const expected = transport === 'tcp' ? { modbusCode: 0x0b } : { errno: 'ETIMEDOUT' }

    await expect(identify(NO_DEVICE)).rejects.toMatchObject(expected)
    await expect(client.readHoldingRegisters(0, 1)).rejects.toMatchObject(expected)
    // Issue #310: also on RTU, where the client gets no answer
    expect(logSpy.mock.calls).toEqual([
      ['[VERBOSE] EXCEPTION slave=9 func=0x2B code=0x0B (no device with this slave ID)'],
      [
        '[VERBOSE] EXCEPTION slave=9 func=0x03 addr=0x0000 count=1 code=0x0B (no device with this slave ID)',
      ],
    ])
  })

  it('does not answer when the request comes too soon after another slave', async () => {
    await identify(2)

    await expect(identify(4)).rejects.toMatchObject({ errno: 'ETIMEDOUT' })
    expect(logSpy).toHaveBeenLastCalledWith(
      '[VERBOSE] IGNORED slave=4 func=0x2B (too soon after another slave)'
    )
  })
})

describe('identification of a device config', () => {
  const add = (identification: unknown): void => {
    new ModbusEmulator({ transport: 'memory' }).addDevice({
      slaveId: 1,
      identification: identification as DeviceIdentification,
    })
  }

  it.each([
    { name: 'the required fields', identification: IDENTIFICATION },
    // An empty key in a YAML config file is null
    { name: 'an empty model name', identification: { ...IDENTIFICATION, modelName: null } },
    { name: 'an empty identification', identification: null },
  ])('accepts $name', ({ identification }) => {
    expect(() => add(identification)).not.toThrow()
  })

  it.each([
    { field: 'vendorName', value: undefined, shown: 'undefined' },
    { field: 'productCode', value: '', shown: '""' },
    { field: 'revision', value: 1.1, shown: '1.1' },
    { field: 'modelName', value: 'Größe', shown: '"Größe"' },
    { field: 'vendorName', value: 'x'.repeat(59), shown: `"${'x'.repeat(59)}"` },
  ])('rejects $field $shown', ({ field, value, shown }) => {
    expect(() => add({ ...IDENTIFICATION, [field]: value })).toThrow(
      `Device identification needs ${field} as a text of 1 to 58 ASCII characters (put a number in quotes), got ${shown}`
    )
  })

  it('rejects an identification that is not a set of fields', () => {
    expect(() => add('Example')).toThrow(
      'Device identification must have vendorName, productCode and revision, got "Example"'
    )
  })
})

it('the memory transport answers 0x2B with exception 0x01', async () => {
  const emulator = new ModbusEmulator({ transport: 'memory' })
  emulator.addDevice({ slaveId: 1, identification: IDENTIFICATION })
  const transport = emulator.getTransport() as unknown as {
    sendRequest: (slaveId: number, request: Buffer) => Promise<Buffer>
  }

  const response = await transport.sendRequest(1, Buffer.from([1, 0x2b, 0x0e, 1, 0]))

  expect([...response]).toEqual([1, 0xab, 0x01])
})
