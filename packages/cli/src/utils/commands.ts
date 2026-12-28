import readline from 'readline/promises'

import {
  applyDriverDefaults,
  getEffectiveDriverMetadata,
  loadDriver,
  validateSerialOptions,
  ValidationError,
  type LoadedDriver,
} from '@ya-modbus/driver-loader'
import type {
  BaudRate,
  DataBits,
  DataPoint,
  DeviceDriver,
  Parity,
  StopBits,
  Transport,
} from '@ya-modbus/driver-types'
import {
  createTransport,
  DEFAULT_TIMEOUT_MS,
  getSerialNodeWarning,
  MAX_RETRIES,
  RETRY_DELAY_MS,
  type ModbusError,
  type TransportConfig,
} from '@ya-modbus/transport'

import { omitUndefined } from './object-utils.js'
import { validateConnectionOptions } from './validation.js'

/**
 * Default RTU transport configuration values
 */
export const DEFAULT_RTU_CONFIG = {
  port: '/dev/ttyUSB0',
  baudRate: 9600 as BaudRate,
  dataBits: 8 as DataBits,
  parity: 'even' as Parity,
  stopBits: 1 as StopBits,
} as const

/**
 * Default TCP port for Modbus TCP
 */
export const DEFAULT_TCP_PORT = 502

/**
 * Check if a data point is readable
 */
export function isReadable(dataPoint: DataPoint): boolean {
  const access = dataPoint.access ?? 'r'
  return access === 'r' || access === 'rw'
}

/**
 * Check if a data point is writable
 */
export function isWritable(dataPoint: DataPoint): boolean {
  const access = dataPoint.access ?? 'r'
  return access === 'w' || access === 'rw'
}

/**
 * Find a data point by ID
 *
 * @param driver - Device driver instance
 * @param id - Data point ID
 * @returns Data point definition
 * @throws Error if data point not found
 */
export function findDataPoint(driver: DeviceDriver, id: string): DataPoint {
  const dataPoint = driver.dataPoints.find((dp) => dp.id === id)

  if (!dataPoint) {
    throw new Error(`Data point not found: ${id}`)
  }

  return dataPoint
}

/**
 * Find and validate a readable data point
 *
 * @param driver - Device driver instance
 * @param id - Data point ID
 * @returns Data point definition
 * @throws Error if data point not found or not readable
 */
export function findReadableDataPoint(driver: DeviceDriver, id: string): DataPoint {
  const dataPoint = findDataPoint(driver, id)

  if (!isReadable(dataPoint)) {
    throw new Error(`Data point is write-only: ${id}`)
  }

  return dataPoint
}

/**
 * Find and validate a writable data point
 *
 * @param driver - Device driver instance
 * @param id - Data point ID
 * @returns Data point definition
 * @throws Error if data point not found or not writable
 */
export function findWritableDataPoint(driver: DeviceDriver, id: string): DataPoint {
  const dataPoint = findDataPoint(driver, id)

  if (!isWritable(dataPoint)) {
    throw new Error(`Data point is read-only: ${id}`)
  }

  return dataPoint
}

/**
 * Compare two floating point numbers for approximate equality
 *
 * Uses relative error to handle both very small and very large values correctly.
 * Also checks absolute error to handle values near zero.
 *
 * @param a - First value
 * @param b - Second value
 * @param relativeEpsilon - Relative error tolerance (default: 1e-6, or 0.0001%)
 * @param absoluteEpsilon - Absolute error tolerance for values near zero (default: 1e-9)
 * @returns True if values are approximately equal
 */
export function floatsEqual(
  a: number,
  b: number,
  relativeEpsilon = 1e-6,
  absoluteEpsilon = 1e-9
): boolean {
  const absoluteError = Math.abs(a - b)

  // Check absolute error first (handles values near zero)
  if (absoluteError < absoluteEpsilon) {
    return true
  }

  // Check relative error (handles large and small values)
  const largestMagnitude = Math.max(Math.abs(a), Math.abs(b))
  const relativeError = absoluteError / largestMagnitude

  return relativeError < relativeEpsilon
}

/** A whole number, for example 42 or -10 */
const INTEGER = /^[+-]?\d+$/

/**
 * A decimal number, optionally with an exponent, for example -2.5 or 1e-3. A longer exponent
 * would give 0 or Infinity.
 */
const FLOAT = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d{1,2})?$/i

/**
 * Parse value string based on data point type
 *
 * @param valueStr - Text that the user typed
 * @param dataPoint - Data point to write
 * @returns Value for the driver
 * @throws Error if the text is not exactly a value of the type. A guess would write another
 *   value to the device than the one typed.
 */
export function parseValue(valueStr: string, dataPoint: DataPoint): unknown {
  const invalid = (hint: string): Error =>
    new Error(`Invalid value for ${dataPoint.id} (${dataPoint.type}): "${valueStr}". ${hint}`)

  switch (dataPoint.type) {
    case 'float': {
      const value = FLOAT.test(valueStr) ? Number(valueStr) : NaN
      if (!Number.isFinite(value)) throw invalid('Use a number with a decimal point, such as 21.5')
      return value
    }

    case 'integer': {
      const value = INTEGER.test(valueStr) ? Number(valueStr) : NaN
      // A larger number would be rounded
      if (!Number.isSafeInteger(value)) throw invalid('Use a whole number, such as 42')
      return value
    }

    case 'boolean':
      switch (valueStr.toLowerCase()) {
        case 'true':
        case '1':
          return true
        case 'false':
        case '0':
          return false
        default:
          throw invalid('Use true, false, 1 or 0')
      }

    case 'enum': {
      const { enumValues } = dataPoint
      if (enumValues && !Object.hasOwn(enumValues, valueStr)) {
        throw invalid(`Valid values: ${Object.keys(enumValues).join(', ')}`)
      }
      // Drivers get a whole-number key as a number, and any other key as text
      const value = Number(valueStr)
      return Number.isSafeInteger(value) && String(value) === valueStr ? value : valueStr
    }

    default:
      return valueStr
  }
}

/**
 * Validate value against data point constraints
 */
export function validateValue(value: unknown, dataPoint: DataPoint): void {
  // Check min/max for numeric types
  if ((dataPoint.type === 'float' || dataPoint.type === 'integer') && typeof value === 'number') {
    if (dataPoint.min !== undefined && value < dataPoint.min) {
      throw new Error(
        `Value ${value} is outside valid range [${dataPoint.min}, ${dataPoint.max ?? '∞'}]`
      )
    }

    if (dataPoint.max !== undefined && value > dataPoint.max) {
      throw new Error(
        `Value ${value} is outside valid range [${dataPoint.min ?? '-∞'}, ${dataPoint.max}]`
      )
    }
  }

  // Validate enum values
  if (dataPoint.type === 'enum' && dataPoint.enumValues) {
    const validKeys = Object.keys(dataPoint.enumValues)
    const valueStr = String(value)

    if (!validKeys.includes(valueStr)) {
      throw new Error(`Invalid enum value: ${String(value)}. Valid values: ${validKeys.join(', ')}`)
    }
  }
}

/**
 * Prompt user for confirmation
 */
export async function confirm(message: string): Promise<boolean> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  try {
    const answer = await rl.question(`${message} (y/N): `)
    return answer.toLowerCase() === 'y'
  } finally {
    rl.close()
  }
}

/**
 * Options for creating a transport
 */
export interface TransportOptions {
  // TCP options
  host?: string
  tcpPort?: number

  // RTU options
  port?: string
  baudRate?: number
  dataBits?: number
  parity?: string
  stopBits?: number

  // Common options
  slaveId: number
  timeout?: number
  /** Times each request is sent before it fails (default: 3) */
  attempts?: number
  /** Pause between attempts in milliseconds (default: 100) */
  retryDelay?: number
  /** Print each retry of a failed request */
  verbose?: boolean
}

/**
 * Modbus traffic counted during one command
 */
export interface BusStats {
  /** Requests the driver sent (a retried request counts once) */
  requests: number
  /** Extra attempts sent after a failed attempt */
  retries: number
}

/**
 * Wrap a transport so that each request is counted in `stats`
 */
export function countRequests(transport: Transport, stats: BusStats): Transport {
  const count = <T>(request: () => Promise<T>): Promise<T> => {
    stats.requests++
    return request()
  }
  return {
    readHoldingRegisters: (a, n) => count(() => transport.readHoldingRegisters(a, n)),
    readInputRegisters: (a, n) => count(() => transport.readInputRegisters(a, n)),
    readCoils: (a, n) => count(() => transport.readCoils(a, n)),
    readDiscreteInputs: (a, n) => count(() => transport.readDiscreteInputs(a, n)),
    writeSingleRegister: (a, v) => count(() => transport.writeSingleRegister(a, v)),
    writeMultipleRegisters: (a, v) => count(() => transport.writeMultipleRegisters(a, v)),
    writeSingleCoil: (a, v) => count(() => transport.writeSingleCoil(a, v)),
    writeMultipleCoils: (a, v) => count(() => transport.writeMultipleCoils(a, v)),
    close: () => transport.close(),
  }
}

/**
 * Options for loading a driver
 */
export interface DriverOptions {
  driver?: string
  device?: string
  slaveId: number
}

/**
 * Execute a function with a transport, ensuring cleanup
 *
 * @param options - Transport configuration options
 * @param fn - Function to execute with the transport
 * @param stats - When given, requests and retries are counted here
 * @returns Result of the function
 */
export async function withTransport<T>(
  options: TransportOptions,
  fn: (transport: Transport) => Promise<T>,
  stats?: BusStats
): Promise<T> {
  const retry = {
    maxRetries: options.attempts,
    retryDelay: options.retryDelay,
    logger:
      options.verbose || stats
        ? (attempt: number, error: ModbusError, request?: string): void => {
            if (stats) stats.retries++
            if (options.verbose) {
              const timeout = options.timeout ?? DEFAULT_TIMEOUT_MS
              const details = request === undefined ? '' : `, ${request}`
              console.warn(
                `Attempt ${attempt} of ${options.attempts ?? MAX_RETRIES} failed: ${error.message} ` +
                  `(slave ${options.slaveId}${details}, timeout ${timeout} ms). ` +
                  `Retrying in ${options.retryDelay ?? RETRY_DELAY_MS} ms`
              )
            }
          }
        : undefined,
  }

  // Build transport configuration
  const transportConfig: TransportConfig = options.host
    ? {
        // TCP configuration
        host: options.host,
        port: options.tcpPort ?? DEFAULT_TCP_PORT,
        slaveId: options.slaveId,
        timeout: options.timeout,
        ...retry,
      }
    : {
        // RTU configuration
        port: options.port ?? DEFAULT_RTU_CONFIG.port,
        baudRate: options.baudRate ?? DEFAULT_RTU_CONFIG.baudRate,
        dataBits: (options.dataBits ?? DEFAULT_RTU_CONFIG.dataBits) as DataBits,
        parity: (options.parity ?? DEFAULT_RTU_CONFIG.parity) as Parity,
        stopBits: (options.stopBits ?? DEFAULT_RTU_CONFIG.stopBits) as StopBits,
        slaveId: options.slaveId,
        timeout: options.timeout,
        ...retry,
      }

  if (!options.host) {
    const serialWarning = getSerialNodeWarning(process.version)
    if (serialWarning) console.warn(serialWarning)
  }

  // Create transport
  const transport: Transport = await createTransport(transportConfig)

  try {
    return await fn(stats ? countRequests(transport, stats) : transport)
  } finally {
    // Always close the transport to release resources and allow process to exit
    await transport.close()
  }
}

/**
 * Load driver metadata without creating an instance
 *
 * When no driver name is provided, auto-detects from current working directory.
 *
 * @param driverName - Optional driver package name (auto-detects from cwd if not specified)
 * @returns Loaded driver metadata
 */
export async function loadDriverMetadata(driverName?: string): Promise<LoadedDriver> {
  return await loadDriver(driverName ? { driverPackage: driverName } : {})
}

/**
 * Execute a function with a driver instance, ensuring cleanup
 *
 * @param transport - Transport to use for driver communication
 * @param driverMetadata - Loaded driver metadata
 * @param slaveId - Modbus slave ID
 * @param device - Optional device key for multi-device drivers
 * @param fn - Function to execute with the driver
 * @returns Result of the function
 */
export async function withDriverInstance<T>(
  transport: Transport,
  driverMetadata: LoadedDriver,
  slaveId: number,
  device: string | undefined,
  fn: (driver: DeviceDriver) => Promise<T>
): Promise<T> {
  // Validate device key if DEVICES registry exists
  if (driverMetadata.devices) {
    const validDevices = Object.keys(driverMetadata.devices)
    if (device && !validDevices.includes(device)) {
      throw new Error(`Unknown device: ${device}. Valid devices: ${validDevices.join(', ')}`)
    }
  } else if (device) {
    // Warn user that --device is ignored for single-device drivers
    console.warn(
      `Warning: --device '${device}' ignored (driver does not export a DEVICES registry)`
    )
  }

  // Create driver instance - only include device if defined
  const driverConfig = device ? { transport, slaveId, device } : { transport, slaveId }

  const driver = await driverMetadata.createDriver(driverConfig)

  return await fn(driver)
}

/** Print which driver is in use, on stderr so that JSON on stdout stays valid */
function printDriver(driver: DeviceDriver, { packageName, isLocal }: LoadedDriver): void {
  const source = `${packageName ?? 'unknown package'}${isLocal ? ' from the current directory' : ''}`
  const count = driver.dataPoints.length
  console.warn(`Driver: ${source} (${driver.name}, ${count} data point${count === 1 ? '' : 's'})`)
}

/**
 * Execute a function with a driver instance, handling the complete workflow
 *
 * This is a convenience function that:
 * 1. Rejects a serial port combined with a TCP host
 * 2. Loads driver metadata (DEFAULT_CONFIG, SUPPORTED_CONFIG)
 * 3. Validates user options against driver constraints (SUPPORTED_CONFIG)
 * 4. Applies driver defaults to user options
 * 5. Validates merged options (catches invalid third-party driver defaults)
 * 6. Creates transport with merged configuration
 * 7. Creates driver instance
 * 8. With `verbose`, prints which driver is in use
 * 9. Executes callback with driver and merged options
 * 10. Ensures cleanup (closes transport)
 *
 * @param options - Combined transport and driver options
 * @param fn - Function to execute with the driver (and optionally merged config)
 * @returns Result of the function
 * @throws ValidationError if both a serial port and a TCP host are given, if neither
 *   `slaveId` nor the driver gives a slave ID, or if user options or driver defaults violate
 *   constraints
 */
export async function withDriver<T>(
  options: Omit<TransportOptions, 'slaveId'> & {
    slaveId?: number
    driver?: string
    device?: string
  },
  fn: (driver: DeviceDriver, mergedOptions: TransportOptions, stats: BusStats) => Promise<T>
): Promise<T> {
  // Reject conflicting RTU/TCP options before any I/O
  validateConnectionOptions(options)

  // Load driver metadata first
  const driverMetadata = await loadDriverMetadata(options.driver)

  // Get effective metadata with device-specific configs resolved
  const effectiveMetadata = getEffectiveDriverMetadata(driverMetadata, options.device)

  // Validate user-specified options against device/driver constraints (only for RTU connections)
  if (!options.host) {
    const validationOptions = omitUndefined({
      baudRate: options.baudRate,
      parity: options.parity,
      dataBits: options.dataBits,
      stopBits: options.stopBits,
      slaveId: options.slaveId,
    })

    validateSerialOptions(validationOptions, effectiveMetadata)
  }

  // Apply driver defaults to options (device-specific if selected)
  const mergedOptions = applyDriverDefaults(options, driverMetadata, options.device)

  // The slave ID is the one given, or else the driver default
  const slaveId = mergedOptions.slaveId
  if (slaveId === undefined) {
    throw new ValidationError(
      options.host
        ? '--slave-id is required with --host (driver defaults apply only to serial/RTU)'
        : '--slave-id is required: the driver has no default slave ID',
      'slaveId'
    )
  }
  if (options.slaveId === undefined) {
    console.warn(`Using slave ID ${slaveId} (driver default)`)
  }

  // Validate merged options to catch invalid defaults from third-party drivers
  // This ensures driver DEFAULT_CONFIG values are valid according to SUPPORTED_CONFIG
  if (!mergedOptions.host) {
    const mergedValidationOptions = omitUndefined({
      baudRate: mergedOptions.baudRate,
      parity: mergedOptions.parity,
      dataBits: mergedOptions.dataBits,
      stopBits: mergedOptions.stopBits,
      slaveId: mergedOptions.slaveId,
    })

    validateSerialOptions(mergedValidationOptions, effectiveMetadata)
  }

  // Create transport with merged options
  const resolvedOptions = { ...mergedOptions, slaveId }
  const stats: BusStats = { requests: 0, retries: 0 }
  return await withTransport(
    resolvedOptions,
    async (transport) => {
      // Create driver instance
      return await withDriverInstance(
        transport,
        driverMetadata,
        slaveId,
        options.device,
        async (driver) => {
          if (options.verbose) printDriver(driver, driverMetadata)

          // Execute callback with driver, merged options and traffic counts
          return await fn(driver, resolvedOptions, stats)
        }
      )
    },
    stats
  )
}
