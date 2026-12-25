/**
 * Main ModbusEmulator class
 */

import { EmulatedDevice } from './device.js'
import type { BaseTransport } from './transports/base.js'
import { MemoryTransport } from './transports/memory.js'
import { RtuTransport } from './transports/rtu.js'
import { TcpTransport } from './transports/tcp.js'
import type { EmulatorConfig, DeviceConfig, DeviceIdentification } from './types/config.js'
import {
  GATEWAY_TARGET_DEVICE_FAILED,
  ILLEGAL_FUNCTION,
  ModbusExceptionError,
  READ_DEVICE_IDENTIFICATION,
} from './utils/modbus-protocol-helpers.js'
import {
  validateMaxConnections,
  validateSerialSettings,
  validateTcpPort,
} from './utils/validate-config.js'
import { VerboseLogger } from './verbose-logger.js'

export class ModbusEmulator {
  private devices: Map<number, EmulatedDevice> = new Map()
  private transport: BaseTransport
  private started = false
  private starting?: Promise<void>
  private stopping?: Promise<void>
  private verboseLogger?: VerboseLogger
  // The slave that answered last, and when (performance.now())
  private lastAnswer?: { slaveId: number; at: number }

  constructor(config: EmulatorConfig) {
    // Create verbose logger if enabled
    if (config.verbose === true) {
      this.verboseLogger = new VerboseLogger(true)
    }

    validateSerialSettings(config)
    // An empty key in a YAML config file is null
    const maxConnections = config.maxConnections ?? undefined
    if (maxConnections !== undefined) {
      validateMaxConnections(maxConnections)
    }

    // Create transport based on config
    if (config.transport === 'memory') {
      this.transport = new MemoryTransport()
    } else if (config.transport === 'rtu') {
      if (!config.port || typeof config.port !== 'string' || config.port.trim() === '') {
        throw new Error('RTU transport requires port (serial port path)')
      }
      // Build RTU config with only defined properties (exactOptionalPropertyTypes)
      const rtuConfig: {
        port: string
        baudRate?: number
        parity?: 'none' | 'even' | 'odd'
        dataBits?: 7 | 8
        stopBits?: 1 | 2
        lock?: boolean
      } = {
        port: config.port,
        ...(config.baudRate !== undefined && { baudRate: config.baudRate }),
        ...(config.parity !== undefined && { parity: config.parity }),
        ...(config.dataBits !== undefined && { dataBits: config.dataBits }),
        ...(config.stopBits !== undefined && { stopBits: config.stopBits }),
        ...(config.lock !== undefined && { lock: config.lock }),
      }
      this.transport = new RtuTransport(rtuConfig)
    } else if (config.transport === 'tcp') {
      if (!config.host) {
        throw new Error('TCP transport requires host')
      }
      // An empty `port:` in a YAML config file is null
      if (config.port === undefined || config.port === null) {
        throw new Error('TCP transport requires port')
      }
      validateTcpPort(config.port)
      this.transport = new TcpTransport(
        {
          host: config.host,
          port: config.port,
          ...(maxConnections !== undefined && { maxConnections }),
        },
        this.verboseLogger
      )
    } else {
      throw new Error(`Unsupported transport: ${String(config.transport)}`)
    }

    // Set up request handler
    this.transport.onRequest(this.handleRequest.bind(this))
    this.transport.onIdentify(this.handleIdentify.bind(this))
  }

  async start(): Promise<void> {
    if (this.stopping) {
      throw new Error('Emulator is stopping')
    }
    if (this.started) {
      throw new Error('Emulator already started')
    }
    if (this.starting) {
      throw new Error('Emulator already starting')
    }
    this.starting = this.startTransport().finally(() => {
      delete this.starting
    })
    return this.starting
  }

  private async startTransport(): Promise<void> {
    await this.transport.start()
    // The transport may have started just before stop() was called
    if (this.stopping) {
      throw new Error('Transport stopped during initialization')
    }
    this.started = true
  }

  /**
   * Stops the emulator, also while start() is still pending; that start() then rejects. A call
   * while an earlier one is still pending returns the promise of that call. When stopping fails,
   * the emulator stays started, so a later stop() tries again.
   */
  async stop(): Promise<void> {
    if (!this.started && !this.starting) {
      return
    }
    this.stopping ??= this.stopTransport().finally(() => {
      delete this.stopping
    })
    return this.stopping
  }

  private async stopTransport(): Promise<void> {
    const { starting } = this
    try {
      await this.transport.stop()
      this.started = false
    } catch (err) {
      // The transport still holds its port
      this.started = true
      throw err
    } finally {
      // A new start() is possible only after the cancelled one has rejected
      await starting?.catch(() => undefined)
    }
  }

  private async handleRequest(slaveId: number, request: Buffer): Promise<Buffer> {
    // Get the device for this slave ID
    const device = this.devices.get(slaveId)

    if (!device) {
      // No device found - return exception
      const response = Buffer.alloc(3)
      response[0] = slaveId
      const functionCode = request[1]
      response[1] = functionCode !== undefined ? functionCode | 0x80 : 0x80
      response[2] = GATEWAY_TARGET_DEVICE_FAILED
      this.logException(slaveId, request, response)
      return response
    }

    await this.waitUntilAnswer(device, request)

    // Import dynamically to avoid circular dependency issues
    const { handleModbusRequest } = await import('./behaviors/function-codes.js')
    const response = handleModbusRequest(device, request, this.verboseLogger)
    this.lastAnswer = { slaveId, at: performance.now() }
    this.logException(slaveId, request, response)
    return response
  }

  // Prints a line when the response is an exception
  private logException(slaveId: number, request: Buffer, response: Buffer): void {
    const [, functionCode, exceptionCode] = response
    if (functionCode !== undefined && (functionCode & 0x80) !== 0 && exceptionCode !== undefined) {
      this.verboseLogger?.logException(slaveId, request, exceptionCode)
    }
  }

  /**
   * Read Device Identification on the TCP and RTU transports, where modbus-serial reads the
   * request and builds the response
   */
  private async handleIdentify(slaveId: number): Promise<DeviceIdentification> {
    // modbus-serial does not pass the request on. The timing needs only its length.
    const request = Buffer.from([slaveId, READ_DEVICE_IDENTIFICATION, 0x0e, 0x01, 0x00])
    const device = this.devices.get(slaveId)
    if (!device) {
      this.verboseLogger?.logException(slaveId, request, GATEWAY_TARGET_DEVICE_FAILED)
      throw new ModbusExceptionError(READ_DEVICE_IDENTIFICATION, GATEWAY_TARGET_DEVICE_FAILED)
    }

    await this.waitUntilAnswer(device, request)
    this.lastAnswer = { slaveId, at: performance.now() }

    const identification = device.getIdentification()
    if (!identification) {
      this.verboseLogger?.logException(slaveId, request, ILLEGAL_FUNCTION)
      throw new ModbusExceptionError(READ_DEVICE_IDENTIFICATION, ILLEGAL_FUNCTION)
    }
    this.verboseLogger?.logIdentify(slaveId)
    return identification
  }

  /**
   * Waits as long as the device takes to answer the request. Never resolves when the device
   * ignores the request, so the client runs into its timeout.
   */
  private async waitUntilAnswer(device: EmulatedDevice, request: Buffer): Promise<void> {
    const { slaveId } = device
    const timingSimulator = device.getTimingSimulator()
    const { lastAnswer } = this
    if (
      lastAnswer !== undefined &&
      lastAnswer.slaveId !== slaveId &&
      timingSimulator?.ignoresRequest(performance.now() - lastAnswer.at) === true
    ) {
      this.verboseLogger?.logIgnored(slaveId, request)
      return new Promise<void>(() => undefined)
    }

    // Apply timing delay if configured
    if (timingSimulator !== undefined) {
      // Parse register count from request
      const registerCount = this.parseRegisterCount(request)
      await timingSimulator.delay(request, registerCount)
    }
  }

  /**
   * Parse register count from Modbus request. A coil or discrete input counts like a register.
   */
  private parseRegisterCount(request: Buffer): number {
    if (request.length < 6) {
      return 0
    }

    const functionCode = request[1]

    // For read operations, register count is in bytes 4-5
    if (
      functionCode === 0x01 ||
      functionCode === 0x02 ||
      functionCode === 0x03 ||
      functionCode === 0x04
    ) {
      return request.readUInt16BE(4)
    }

    // For write single register or coil, count is 1
    if (functionCode === 0x05 || functionCode === 0x06) {
      return 1
    }

    // For write multiple registers or coils, count is in bytes 4-5
    if (functionCode === 0x0f || functionCode === 0x10) {
      return request.readUInt16BE(4)
    }

    return 0
  }

  /**
   * The TCP port the emulator listens on, after start(). With `port: 0` this is the free port
   * that the system picked. Undefined before start() and for the other transports.
   */
  getTcpPort(): number | undefined {
    return this.transport instanceof TcpTransport ? this.transport.getPort() : undefined
  }

  getTransport(): BaseTransport {
    return this.transport
  }

  addDevice(config: DeviceConfig): EmulatedDevice {
    if (this.devices.has(config.slaveId)) {
      throw new Error(`Device with slave ID ${config.slaveId} already exists`)
    }

    const device = new EmulatedDevice(config)
    this.devices.set(config.slaveId, device)
    return device
  }

  removeDevice(slaveId: number): void {
    if (!this.devices.has(slaveId)) {
      throw new Error(`Device with slave ID ${slaveId} not found`)
    }
    this.devices.delete(slaveId)
  }

  getDevice(slaveId: number): EmulatedDevice | undefined {
    return this.devices.get(slaveId)
  }

  getVerboseLogger(): VerboseLogger | undefined {
    return this.verboseLogger
  }
}
