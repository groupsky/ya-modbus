/**
 * ORNO OR-WE-514 Single-Phase Energy Meter Driver
 *
 * Single-phase energy meter, DIN rail (1 module), RS-485, Modbus RTU.
 *
 * Factory default specifications are exported via the DEFAULT_CONFIG constant.
 * See DEFAULT_CONFIG for baud rate, parity, data bits, stop bits, and default address.
 *
 * Register mapping (holding registers, FC 03, big-endian, high word first):
 * - 0x130-0x131: frequency, voltage
 * - 0x139, 0x140, 0x148, 0x150, 0x158: current, powers, power factor
 * - 0xA000, 0xA01E: total active and reactive energy
 *
 * Power is in W, VAr and VA: the register list says 0.001 kW per count, which is 1 W.
 */

import {
  type BlockRegister,
  readBlocks,
  readScaledInt16BE,
  readScaledUInt16BE,
  readScaledUInt32BE,
  type RegisterBlock,
} from '@ya-modbus/driver-sdk'
import type {
  CreateDriverFunction,
  DataPoint,
  DefaultSerialConfig,
  DeviceDriver,
  DriverConfig,
  SupportedSerialConfig,
} from '@ya-modbus/driver-types'

/**
 * Supported configuration values for OR-WE-514
 *
 * Baud rates and address range come from the register list (settings table).
 * Even parity, 8 data bits and 1 stop bit come from the manual (section 8.1);
 * other parity settings are not checked on the meter.
 */
export const SUPPORTED_CONFIG = {
  validBaudRates: [1200, 2400, 4800, 9600],
  validParity: ['even'],
  validDataBits: [8],
  validStopBits: [1],
  validAddressRange: [1, 247],
} as const satisfies SupportedSerialConfig

/**
 * Default OR-WE-514 device configuration
 *
 * Use these values when connecting to a factory-default OR-WE-514 device.
 */
export const DEFAULT_CONFIG = {
  baudRate: 9600,
  parity: 'even',
  dataBits: 8,
  stopBits: 1,
  defaultAddress: 1,
} as const satisfies DefaultSerialConfig

// One request reads one block of holding registers.

/** Frequency and voltage are two neighbouring registers read together */
const FREQUENCY_VOLTAGE: RegisterBlock = { address: 0x130, count: 2 }
const CURRENT: RegisterBlock = { address: 0x139, count: 2 }
const ACTIVE_POWER: RegisterBlock = { address: 0x140, count: 2 }
const REACTIVE_POWER: RegisterBlock = { address: 0x148, count: 2 }
const APPARENT_POWER: RegisterBlock = { address: 0x150, count: 2 }
const POWER_FACTOR: RegisterBlock = { address: 0x158, count: 1 }
const ACTIVE_ENERGY: RegisterBlock = { address: 0xa000, count: 2 }
const REACTIVE_ENERGY: RegisterBlock = { address: 0xa01e, count: 2 }

interface Register extends BlockRegister {
  point: DataPoint
}

function floatPoint(
  id: string,
  name: string,
  unit: DataPoint['unit'],
  decimals: number,
  description: string
): DataPoint {
  return { id, name, type: 'float', ...(unit && { unit }), access: 'r', description, decimals }
}

function integerPoint(
  id: string,
  name: string,
  unit: NonNullable<DataPoint['unit']>,
  description: string
): DataPoint {
  return { id, name, type: 'integer', unit, access: 'r', description }
}

/** Signed 32-bit integer, 1 unit per count (the three powers) */
const readInt32BE = (buffer: Buffer, offset: number): number => buffer.readInt32BE(offset)

const REGISTERS: ReadonlyArray<Register> = [
  {
    block: FREQUENCY_VOLTAGE,
    register: 0x130,
    decode: (b, o) => readScaledUInt16BE(b, o, 100),
    point: floatPoint('frequency', 'Grid Frequency', 'Hz', 2, 'Grid frequency'),
  },
  {
    block: FREQUENCY_VOLTAGE,
    register: 0x131,
    decode: (b, o) => readScaledUInt16BE(b, o, 100),
    point: floatPoint('voltage', 'Voltage', 'V', 2, 'Line voltage'),
  },
  {
    block: CURRENT,
    register: 0x139,
    decode: (b, o) => readScaledUInt32BE(b, o, 1000),
    point: floatPoint('current', 'Current', 'A', 3, 'Line current'),
  },
  {
    block: ACTIVE_POWER,
    register: 0x140,
    decode: readInt32BE,
    point: integerPoint('active_power', 'Active Power', 'W', 'Active power'),
  },
  {
    block: REACTIVE_POWER,
    register: 0x148,
    decode: readInt32BE,
    point: integerPoint('reactive_power', 'Reactive Power', 'VAr', 'Reactive power'),
  },
  {
    block: APPARENT_POWER,
    register: 0x150,
    decode: readInt32BE,
    point: integerPoint('apparent_power', 'Apparent Power', 'VA', 'Apparent power'),
  },
  {
    block: POWER_FACTOR,
    register: 0x158,
    decode: (b, o) => readScaledInt16BE(b, o, 1000),
    point: floatPoint('power_factor', 'Power Factor', undefined, 3, 'Power factor'),
  },
  {
    block: ACTIVE_ENERGY,
    register: 0xa000,
    decode: (b, o) => readScaledUInt32BE(b, o, 100),
    point: floatPoint(
      'total_active_energy',
      'Total Active Energy',
      'kWh',
      2,
      'Total active energy'
    ),
  },
  {
    block: REACTIVE_ENERGY,
    register: 0xa01e,
    decode: (b, o) => readScaledUInt32BE(b, o, 100),
    point: floatPoint(
      'total_reactive_energy',
      'Total Reactive Energy',
      'kVArh',
      2,
      'Total reactive energy'
    ),
  },
]

const DATA_POINTS: ReadonlyArray<DataPoint> = REGISTERS.map((r) => r.point)

const REGISTER_BY_ID = new Map(REGISTERS.map((r) => [r.point.id, r]))

/**
 * Create OR-WE-514 device driver
 */
export const createDriver: CreateDriverFunction = (config: DriverConfig) => {
  const { transport } = config

  const read = (ids: string[]): Promise<Record<string, unknown>> =>
    readBlocks(ids, REGISTER_BY_ID, (address, count) =>
      transport.readHoldingRegisters(address, count)
    )

  const driver: DeviceDriver = {
    name: 'OR-WE-514',
    manufacturer: 'ORNO',
    model: 'OR-WE-514',
    dataPoints: DATA_POINTS,

    async readDataPoint(id: string): Promise<unknown> {
      if (!REGISTER_BY_ID.has(id)) {
        throw new Error(`Unknown data point: ${id}`)
      }
      return (await read([id]))[id]
    },

    writeDataPoint(id: string): Promise<void> {
      return Promise.reject(new Error(`Data point ${id} is read-only`))
    },

    readDataPoints: read,
  }

  return Promise.resolve(driver)
}
