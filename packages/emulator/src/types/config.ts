/**
 * Configuration types for the Modbus emulator
 */

export interface EmulatorConfig {
  /** Transport type */
  transport: 'tcp' | 'rtu' | 'memory'
  /** Port number (TCP) or serial port path (RTU) */
  port?: number | string
  /** Host address for TCP transport */
  host?: string
  /** Maximum number of connections at the same time (TCP) - default: no limit */
  maxConnections?: number
  /** Baud rate for RTU transport */
  baudRate?: number
  /** Parity for RTU transport */
  parity?: 'none' | 'even' | 'odd'
  /** Stop bits for RTU transport */
  stopBits?: 1 | 2
  /** Data bits for RTU transport */
  dataBits?: 7 | 8
  /** Enable exclusive port locking (RTU) - default: true */
  lock?: boolean
  /** Enable verbose logging of operations */
  verbose?: boolean
}

export interface RegisterStorage {
  /** Holding registers (read/write) */
  holding?: Record<number, number>
  /** Input registers (read-only) */
  input?: Record<number, number>
  /** Coils (read/write bits) */
  coils?: Record<number, boolean>
  /** Discrete inputs (read-only bits) */
  discreteInputs?: Record<number, boolean>
}

export interface TimingBehavior {
  /** Time device takes to notice incoming command (ms) */
  commandDetectionDelay?: number | [min: number, max: number]
  /** Internal polling interval (ms) - realistic: 1-100ms */
  pollingInterval?: number
  /** Base processing time per command (ms) */
  processingDelay?: number | [min: number, max: number]
  /** Additional delay per register read/written (ms) */
  perRegisterDelay?: number
  /** Baud rate (affects transmission time for RTU) */
  baudRate?: number
  /** Auto-calculate transmission delay based on frame size */
  autoCalculateTransmissionDelay?: boolean
  /**
   * Shortest pause (ms) after the emulator answered another slave before this device answers
   * a request. The device does not answer a request that comes sooner, and the client runs into
   * its timeout. A request to the same slave as the last answer is not affected.
   */
  minGapAfterOtherSlave?: number
}

/**
 * Answer to Read Device Identification (function code 0x2B). Every text is 1 to 58 printable
 * ASCII characters.
 */
export interface DeviceIdentification {
  vendorName: string
  productCode: string
  /** Major and minor revision */
  revision: string
  modelName?: string
}

export interface DeviceConfig {
  /** Slave ID (1-247) */
  slaveId: number
  /** Answer to Read Device Identification, TCP and RTU only - default: exception 0x01 */
  identification?: DeviceIdentification
  /** Initial register values */
  registers?: RegisterStorage
  /**
   * Answer exception 0x02 (Illegal Data Address) to a read or write that touches an address that
   * is not in `registers`, as many real devices do - default: false, the address reads as 0 or off
   */
  refuseUnknownAddresses?: boolean
  /** Timing behavior configuration */
  timing?: TimingBehavior
}
