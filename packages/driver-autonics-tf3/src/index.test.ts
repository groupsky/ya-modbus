import type { DeviceDriver, Transport } from '@ya-modbus/driver-types'

import { createDriver, DEFAULT_CONFIG, SUPPORTED_CONFIG } from './index.js'

const registers = (...values: number[]): Buffer => {
  const buffer = Buffer.alloc(values.length * 2)
  values.forEach((value, i) => buffer.writeUInt16BE(value & 0xffff, i * 2))
  return buffer
}

/** Status block with the given decimal-point register: 13 registers */
const status = (decimal: number, overrides: Record<number, number> = {}): Buffer => {
  const values = new Array<number>(13).fill(0)
  values[12] = decimal
  for (const [index, value] of Object.entries(overrides)) values[Number(index)] = value
  return registers(...values)
}

interface Mock {
  transport: Transport
  readInput: jest.Mock
  readHolding: jest.Mock
  readCoils: jest.Mock
  writeRegister: jest.Mock
  writeCoil: jest.Mock
}

function createMock(options: { statusBlock?: Buffer; delay?: number } = {}): Mock {
  const statusBlock = options.statusBlock ?? status(1)
  const readInput = jest.fn((address: number, count: number) =>
    Promise.resolve(address === 0x03e8 + 12 && count === 1 ? statusBlock.subarray(24) : statusBlock)
  )
  const readHolding = jest.fn((address: number) =>
    Promise.resolve(address === 0x0134 ? registers(options.delay ?? 0) : registers(0, 0))
  )
  const readCoils = jest.fn(() => Promise.resolve(Buffer.from([0b01])))
  const writeRegister = jest.fn(() => Promise.resolve())
  const writeCoil = jest.fn(() => Promise.resolve())
  const transport = {
    readInputRegisters: readInput,
    readHoldingRegisters: readHolding,
    readCoils,
    writeSingleRegister: writeRegister,
    writeSingleCoil: writeCoil,
  } as unknown as Transport
  return { transport, readInput, readHolding, readCoils, writeRegister, writeCoil }
}

async function setup(options?: Parameters<typeof createMock>[0]): Promise<[DeviceDriver, Mock]> {
  const mock = createMock(options)
  return [await createDriver({ transport: mock.transport, slaveId: 1 }), mock]
}

describe('configuration', () => {
  it('defaults to the factory settings: 9600 baud, 8 data bits, no parity, 2 stop bits', () => {
    expect(DEFAULT_CONFIG).toMatchObject({
      baudRate: 9600,
      dataBits: 8,
      parity: 'none',
      stopBits: 2,
    })
  })

  it('supports the defaults', () => {
    expect(SUPPORTED_CONFIG.validBaudRates).toContain(DEFAULT_CONFIG.baudRate)
    expect(SUPPORTED_CONFIG.validParity).toContain(DEFAULT_CONFIG.parity)
    expect(SUPPORTED_CONFIG.validDataBits).toContain(DEFAULT_CONFIG.dataBits)
    expect(SUPPORTED_CONFIG.validStopBits).toContain(DEFAULT_CONFIG.stopBits)
    const [min, max] = SUPPORTED_CONFIG.validAddressRange
    expect(DEFAULT_CONFIG.defaultAddress).toBeGreaterThanOrEqual(min)
    expect(DEFAULT_CONFIG.defaultAddress).toBeLessThanOrEqual(max)
  })
})

describe('data points', () => {
  it('reads only the measured values and the outputs on every poll', async () => {
    const [driver, mock] = await setup()
    const polled = driver.dataPoints.filter((p) => p.pollType !== 'static').map((p) => p.id)

    expect(polled).toEqual([
      'current_temp',
      'target_temp',
      'temperature_unit',
      'inputs',
      's1_temp',
      's2_temp',
      's3_temp',
      'virtual_temp',
      'temp_divisor',
      'aux_enabled',
      'comp_enabled',
    ])

    await driver.readDataPoints(polled)
    mock.readHolding.mockClear()
    mock.readInput.mockClear()
    mock.readCoils.mockClear()
    await driver.readDataPoints(polled)

    expect(mock.readInput.mock.calls).toEqual([[0x03e8, 13]])
    expect(mock.readCoils.mock.calls).toEqual([[0, 2]])
    expect(mock.readHolding).not.toHaveBeenCalled()
  })

  it('has unique ids in lower snake case', async () => {
    const [driver] = await setup()
    const ids = driver.dataPoints.map((point) => point.id)

    expect(new Set(ids).size).toBe(ids.length)
    ids.forEach((id) => expect(id).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/))
  })

  it('does not offer factory reset or the communication setup', async () => {
    const [driver] = await setup()
    const ids = driver.dataPoints.map((point) => point.id).join(' ')

    expect(ids).not.toMatch(/reset|baud|parity|stop_bits|address|response_delay/)
  })

  it('lets only the documented settings be written', async () => {
    const [driver] = await setup()
    const writable = driver.dataPoints.filter((p) => p.access === 'rw').map((p) => p.id)

    expect([...writable].sort()).toEqual([
      'aux_enabled',
      'comp_enabled',
      'compressor_continuous_operation',
      'compressor_min_cycle_time',
      'compressor_min_run_time',
      'compressor_restart_delay',
      'compressor_startup_delay',
      'defrost_cycle',
      'defrost_method',
      'high_temp_limit',
      'hysteresis',
      'input1_correction',
      'input2_correction',
      'input3_correction',
      'low_temp_limit',
      'mode',
      'offset',
      'target_temp',
      'virtual_temp_rate',
    ])
  })

  it('gives every enum point a label for each value', async () => {
    const [driver] = await setup()

    driver.dataPoints
      .filter((point) => point.type === 'enum')
      .forEach((point) => expect(Object.keys(point.enumValues ?? {}).length).toBeGreaterThan(1))
  })
})

describe('reading temperatures', () => {
  it('divides by 10 when the decimal-point register is 1', async () => {
    const [driver] = await setup({ statusBlock: status(1, { 0: 215 }) })

    expect(await driver.readDataPoint('current_temp')).toBe(21.5)
  })

  it('does not divide when the decimal-point register is 0', async () => {
    const [driver] = await setup({ statusBlock: status(0, { 0: 215 }) })

    expect(await driver.readDataPoint('current_temp')).toBe(215)
  })

  it('reads signed temperatures below zero', async () => {
    const [driver] = await setup({ statusBlock: status(1, { 8: -35, 9: -1, 10: -32768 }) })

    expect(await driver.readDataPoints(['s1_temp', 's2_temp', 's3_temp'])).toEqual({
      s1_temp: -3.5,
      s2_temp: -0.1,
      s3_temp: -3276.8,
    })
  })

  it('refuses a decimal-point register it does not know', async () => {
    const [driver] = await setup({ statusBlock: status(2) })

    await expect(driver.readDataPoint('current_temp')).rejects.toThrow(/decimal point/i)
  })

  it('reads points that are not temperatures although the decimal-point register is unknown', async () => {
    const [driver] = await setup({ statusBlock: status(2, { 7: 5 }) })

    expect(await driver.readDataPoint('inputs')).toBe(5)
  })

  it('reads a setting that is a temperature with the status block for the scale', async () => {
    const [driver, mock] = await setup({ statusBlock: status(0) })

    await driver.readDataPoint('hysteresis')

    expect(mock.readInput).toHaveBeenCalledWith(0x03e8, 13)
    expect(mock.readHolding).toHaveBeenCalledWith(0x0096, 22)
  })
})

describe('reading in groups', () => {
  it('reads one register group once for all its points', async () => {
    const [driver, mock] = await setup()

    await driver.readDataPoints(['target_temp', 'inputs', 'temperature_unit', 'temp_divisor'])

    expect(mock.readInput).toHaveBeenCalledTimes(1)
    expect(mock.readHolding.mock.calls).toEqual([[0x0134, 1]]) // the response delay
  })

  it('does not read the status block for points that are not temperatures', async () => {
    const [driver, mock] = await setup()

    await driver.readDataPoint('defrost_cycle')

    expect(mock.readInput).not.toHaveBeenCalled()
  })

  it('reads the two coils', async () => {
    const [driver] = await setup()

    expect(await driver.readDataPoints(['aux_enabled', 'comp_enabled'])).toEqual({
      aux_enabled: true,
      comp_enabled: false,
    })
  })

  it('rejects an unknown data point', async () => {
    const [driver] = await setup()

    await expect(driver.readDataPoint('nope')).rejects.toThrow('Unknown data point: nope')
  })
})

describe('device information', () => {
  it('reads the product number as an unsigned 32 bit number', async () => {
    const mock = createMock()
    mock.readInput.mockResolvedValue(registers(0x8000, 0x0001, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0))
    const driver = await createDriver({ transport: mock.transport, slaveId: 1 })

    expect(await driver.readDataPoint('product_number')).toBe(0x80000001)
  })

  it('reads the model without padding or NUL characters', async () => {
    const mock = createMock()
    const model = Buffer.alloc(20)
    model.write('TF3\0 ', 0, 'latin1')
    mock.readInput.mockResolvedValue(Buffer.concat([registers(0, 0, 1, 2), model]))
    const driver = await createDriver({ transport: mock.transport, slaveId: 1 })

    expect(await driver.readDataPoint('model')).toBe('TF3')
  })
})

describe('response delay', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it('waits the response delay before each request', async () => {
    jest.useFakeTimers()
    const [driver, mock] = await setup({ delay: 30 })

    const read = driver.readDataPoints(['inputs', 'aux_enabled'])
    await jest.advanceTimersByTimeAsync(29)
    expect(mock.readInput).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)
    expect(mock.readInput).toHaveBeenCalledTimes(1)
    expect(mock.readCoils).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(30)
    expect(mock.readCoils).toHaveBeenCalledTimes(1)
    await read
  })

  it('waits the response delay before a write', async () => {
    jest.useFakeTimers()
    const [driver, mock] = await setup({ delay: 30 })

    const write = driver.writeDataPoint('comp_enabled', true)
    await jest.advanceTimersByTimeAsync(29)
    expect(mock.writeCoil).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)
    expect(mock.writeCoil).toHaveBeenCalledTimes(1)
    await write
  })

  it.each([
    [0, 5],
    [0xffff, 99],
  ])('keeps a delay setting of %d inside the range of the manual (%d ms)', async (raw, ms) => {
    jest.useFakeTimers()
    const [driver, mock] = await setup({ delay: raw })

    const read = driver.readDataPoint('inputs')
    await jest.advanceTimersByTimeAsync(ms - 1)
    expect(mock.readInput).not.toHaveBeenCalled()
    await jest.advanceTimersByTimeAsync(1)
    expect(mock.readInput).toHaveBeenCalledTimes(1)
    await read
  })

  it('reads the delay setting only once', async () => {
    const [driver, mock] = await setup({ delay: 1 })

    await driver.readDataPoint('inputs')
    await driver.readDataPoint('inputs')

    const delayReads = mock.readHolding.mock.calls.filter(([address]) => address === 0x0134)
    expect(delayReads).toEqual([[0x0134, 1]])
  })

  it('reads the delay setting again after a failed read', async () => {
    const [driver, mock] = await setup()
    mock.readHolding.mockRejectedValueOnce(new Error('timeout'))

    await expect(driver.readDataPoint('inputs')).rejects.toThrow('timeout')
    expect(await driver.readDataPoint('inputs')).toBe(0)

    const delayReads = mock.readHolding.mock.calls.filter(([address]) => address === 0x0134)
    expect(delayReads).toHaveLength(2)
  })
})

describe('writing', () => {
  it('writes the target temperature with the scale of the controller, rounded', async () => {
    const [driver, mock] = await setup({ statusBlock: status(1) })

    await driver.writeDataPoint('target_temp', 20.3)

    expect(mock.writeRegister).toHaveBeenCalledWith(0x0000, 203)
  })

  it('writes a negative correction as two complement', async () => {
    const [driver, mock] = await setup({ statusBlock: status(1) })

    await driver.writeDataPoint('input1_correction', -0.5)

    expect(mock.writeRegister).toHaveBeenCalledWith(0x0069, 0xfffb)
  })

  it('writes an unsigned setting and a plain integer setting', async () => {
    const [driver, mock] = await setup({ statusBlock: status(0) })

    await driver.writeDataPoint('hysteresis', 3)
    await driver.writeDataPoint('compressor_startup_delay', 120)

    expect(mock.writeRegister).toHaveBeenCalledWith(0x0097, 3)
    expect(mock.writeRegister).toHaveBeenCalledWith(0x00a4, 120)
  })

  it('writes an enum value and a coil', async () => {
    const [driver, mock] = await setup()

    await driver.writeDataPoint('defrost_method', 3)
    await driver.writeDataPoint('aux_enabled', false)

    expect(mock.writeRegister).toHaveBeenCalledWith(0x00c8, 3)
    expect(mock.writeCoil).toHaveBeenCalledWith(0, false)
  })

  it.each([
    ['current_temp', 20],
    ['model', 'x'],
    ['alarm_delay_after_continuous_operation', 5],
  ])('refuses to write %s', async (id, value) => {
    const [driver, mock] = await setup()

    await expect(driver.writeDataPoint(id, value)).rejects.toThrow(/read-only/)
    expect(mock.writeRegister).not.toHaveBeenCalled()
  })

  it('refuses an unknown data point', async () => {
    const [driver] = await setup()

    await expect(driver.writeDataPoint('nope', 1)).rejects.toThrow('Unknown data point: nope')
  })

  it.each([
    ['target_temp', '20'],
    ['target_temp', Number.NaN],
    ['target_temp', 4000], // 40000 does not fit a signed register
    ['hysteresis', -1],
    ['defrost_cycle', 1.5],
    ['defrost_cycle', 70000],
    ['mode', 2],
    ['mode', 0.5],
  ])('refuses %s = %p and writes nothing', async (id, value) => {
    const [driver, mock] = await setup({ statusBlock: status(1) })

    await expect(driver.writeDataPoint(id, value)).rejects.toThrow(/Invalid value/)
    expect(mock.writeRegister).not.toHaveBeenCalled()
  })

  it('refuses a coil value that is not a boolean', async () => {
    const [driver, mock] = await setup()

    await expect(driver.writeDataPoint('comp_enabled', 1)).rejects.toThrow(/true or false/)
    expect(mock.writeCoil).not.toHaveBeenCalled()
  })

  it('lists the valid enum values in the error', async () => {
    const [driver] = await setup()

    await expect(driver.writeDataPoint('mode', 5)).rejects.toThrow(/valid: 0, 1/)
  })

  describe('when the device refuses a write', () => {
    const refused = new Error('Modbus exception 1')

    it.each([
      ['target_temp', 20, 'writeRegister'],
      ['comp_enabled', true, 'writeCoil'],
    ] as const)('says when writes are disabled on the device (%s)', async (id, value, write) => {
      const [driver, mock] = await setup()
      mock[write].mockRejectedValue(refused)
      mock.readHolding.mockResolvedValue(registers(1))

      const error = (await driver.writeDataPoint(id, value).catch((e: unknown) => e)) as Error
      expect(error.message).toMatch(/writes over Modbus are disabled.*COW.*0x0135/)
      expect(error.cause).toBe(refused)
      expect(mock.readHolding).toHaveBeenCalledWith(0x0135, 1)
    })

    it('keeps the first error when writes are enabled', async () => {
      const [driver, mock] = await setup()
      mock.writeRegister.mockRejectedValue(refused)
      mock.readHolding.mockResolvedValue(registers(0))

      await expect(driver.writeDataPoint('defrost_method', 1)).rejects.toBe(refused)
    })

    it('keeps the first error when the setting cannot be read', async () => {
      const [driver, mock] = await setup()
      mock.writeRegister.mockRejectedValue(refused)
      mock.readHolding
        .mockResolvedValueOnce(registers(0)) // the response delay
        .mockRejectedValue(new Error('timeout'))

      await expect(driver.writeDataPoint('defrost_method', 1)).rejects.toBe(refused)
    })
  })
})
