/**
 * Read testing utilities for Modbus registers
 */

import type { Transport } from '@ya-modbus/driver-types'
import { classifyError, normalizeModbusError, ErrorType } from '@ya-modbus/transport'

/**
 * Modbus register type
 */
export enum RegisterType {
  /** Holding registers (FC03) */
  Holding = 'holding',
  /** Input registers (FC04) */
  Input = 'input',
  /** Coils (FC01), one bit each */
  Coil = 'coil',
  /** Discrete inputs (FC02), one bit each */
  Discrete = 'discrete',
}

/** Read request of each register type */
const READ_METHODS = {
  [RegisterType.Holding]: 'readHoldingRegisters',
  [RegisterType.Input]: 'readInputRegisters',
  [RegisterType.Coil]: 'readCoils',
  [RegisterType.Discrete]: 'readDiscreteInputs',
} as const satisfies Record<RegisterType, keyof Transport>

/**
 * The part of a transport that the profiler uses. It has no write methods, so a write does not compile.
 */
export type ReadTransport = Pick<Transport, (typeof READ_METHODS)[RegisterType]>

/**
 * Result of a register read test
 */
export interface ReadTestResult {
  /** Whether the read was successful */
  success: boolean
  /** Data of the response if successful: 2 bytes per register, or 8 coils or discrete inputs per byte */
  data?: Buffer
  /** Time taken for the read operation in milliseconds, without the wait for late replies */
  timing: number
  /** Error message if failed */
  error?: string
  /** Classified error type if failed */
  errorType?: ErrorType
  /** Code of the Modbus exception if the device answered with one, for example 2 */
  exceptionCode?: number
}

/**
 * Test reading registers, coils or discrete inputs with timing measurement
 *
 * @param transport - Modbus transport
 * @param type - Register type
 * @param address - Starting register address
 * @param count - Number of registers to read
 * @param getWaitMs - Total time in milliseconds that the transport has waited for late replies
 *   of earlier requests. The wait during this read is not part of its timing.
 * @returns Read test result with timing information
 */
export async function testRead(
  transport: ReadTransport,
  type: RegisterType,
  address: number,
  count: number,
  getWaitMs: () => number = () => 0
): Promise<ReadTestResult> {
  const now = (): number => performance.now() - getWaitMs()
  const startTime = now()

  try {
    const data = await transport[READ_METHODS[type]](address, count)
    const timing = now() - startTime

    return {
      success: true,
      data,
      timing,
    }
  } catch (err) {
    const timing = now() - startTime
    const error = err instanceof Error ? err : new Error(String(err))
    const { modbusCode } = normalizeModbusError(err)

    return {
      success: false,
      timing,
      error: error.message,
      errorType: classifyError(error),
      ...(modbusCode !== undefined && { exceptionCode: modbusCode }),
    }
  }
}
