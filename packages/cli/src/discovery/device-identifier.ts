import type ModbusRTU from 'modbus-serial'

/**
 * FC43 Read Device ID Code values (MEI type)
 * See Modbus specification 6.21 - Read Device Identification (FC43/0x2B)
 */
const FC43_READ_DEVICE_ID_CODE = {
  /** Basic device identification (VendorName, ProductCode, Revision) */
  BASIC: 1,
  /** Regular device identification (adds additional standard objects) */
  REGULAR: 2,
  /** Extended device identification (includes vendor-specific objects) */
  EXTENDED: 3,
  /** Specific individual object request */
  SPECIFIC: 4,
} as const

/** Conformity levels of a device that supports SPECIFIC (individual access) */
const FC43_INDIVIDUAL_ACCESS = [0x81, 0x82, 0x83]

/**
 * FC43 Object ID values for device identification
 * See Modbus specification 6.21 - Read Device Identification object IDs
 */
const FC43_OBJECT_ID = {
  /** Vendor/manufacturer name */
  VENDOR_NAME: 0,
  /** Product code/identifier */
  PRODUCT_CODE: 1,
  /** Major/minor revision number */
  MAJOR_MINOR_REVISION: 2,
  /** Vendor URL */
  VENDOR_URL: 3,
  /** Product name/model */
  PRODUCT_NAME: 4,
  /** Model name */
  MODEL_NAME: 5,
  /** User application name */
  USER_APPLICATION_NAME: 6,
} as const

/**
 * Exception codes with which a gateway answers a request that it cannot pass on to a device:
 * 0x0A Gateway Path Unavailable and 0x0B Gateway Target Device Failed to Respond. A Modbus TCP
 * gateway answers so for a slave ID that has no device behind it.
 */
const GATEWAY_EXCEPTION_CODES: readonly number[] = [0x0a, 0x0b]

/**
 * Device identification result from discovery attempt
 * Provides comprehensive information about device presence and capabilities
 */
export interface DeviceIdentificationResult {
  /** Whether a Modbus device is present at this address/configuration */
  present: boolean

  /** Response time in milliseconds */
  responseTimeMs: number

  // Device identification data (from FC43)
  /** Vendor/manufacturer name (from FC43) */
  vendorName?: string

  /** Product code/identifier (from FC43) */
  productCode?: string

  /** Model name (from FC43) */
  modelName?: string

  /** Firmware/hardware revision (from FC43) */
  revision?: string

  // Function code support detection
  /** Whether device supports FC43 (Read Device Identification) */
  supportsFC43?: boolean

  // Error classification
  /** Device present but returned Modbus exception code (not a gateway exception) */
  exceptionCode?: number

  /** Request timed out (no response) */
  timeout?: boolean

  /** CRC check failed (wrong serial parameters) */
  crcError?: boolean
}

/**
 * Check if error is a Modbus exception and return its code. Whether the exception comes from
 * a device or from a gateway depends on the code (see GATEWAY_EXCEPTION_CODES).
 */
function isModbusException(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'modbusCode' in error) {
    const code = error.modbusCode
    return typeof code === 'number' ? code : undefined
  }
  return undefined
}

/**
 * Check if error is a timeout (device not responding)
 *
 * The modbus-serial library can return timeout errors in different formats:
 * - Error with message containing "timeout" (most common)
 * - Error with errno='ETIMEDOUT' (serial port timeout)
 * - Error with code='ETIMEDOUT' (TCP socket timeout)
 *
 * We check all three formats to handle different error sources reliably.
 */
function isTimeout(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }

  const err = error as { message?: string; errno?: string; code?: string }

  return Boolean(
    (err.message?.toLowerCase().includes('timeout') ?? false) ||
    err.errno === 'ETIMEDOUT' ||
    err.code === 'ETIMEDOUT'
  )
}

/**
 * Check if error is a CRC error (wrong serial parameters)
 *
 * The modbus-serial library can return CRC errors in different formats:
 * - Error with message containing "crc" (most common, e.g., "CRC error")
 * - Error with errno='CRC' (serial port CRC validation failure)
 *
 * CRC errors indicate wrong serial parameters (baud rate, parity, etc.)
 * and are distinguished from timeouts to guide parameter tuning.
 */
function isCRCError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false
  }

  const err = error as { message?: string; errno?: string }

  return Boolean((err.message?.toLowerCase().includes('crc') ?? false) || err.errno === 'CRC')
}

/** Objects of a device, by object ID */
type DeviceObjects = Record<number, string | undefined>

type FC43Callback = (
  error: unknown,
  result?: { data: DeviceObjects; conformityLevel?: number }
) => void

/** The method with which modbus-serial asks for the rest of a split answer. Not in its types. */
interface FollowUpClient {
  writeFC43: (address: number, readCode: number, objectId: number, next: FC43Callback) => void
}

/**
 * Read device identification objects with FC43, also when the answer is split
 *
 * When a device announces that more objects follow, modbus-serial asks for them itself, with no
 * limit. When such a follow-up request fails, its callback throws outside of the promise, which
 * stops the process. So this ends the follow-ups itself: after a failed one, and when the device
 * announces an object that it already sent or that is not needed. The result then has the objects
 * received so far, and no conformity level, because modbus-serial does not pass it on.
 *
 * @param client - Configured ModbusRTU client
 * @param readCode - Read device ID code
 * @param firstObjectId - Object to start at
 * @param lastObjectId - Last object that is needed
 * @returns The objects, and the conformity level of the device if it is known
 * @throws Error when the first request fails
 */
async function readObjects(
  client: ModbusRTU,
  readCode: number,
  firstObjectId: number,
  lastObjectId: number
): Promise<{ objects: DeviceObjects; conformityLevel: number | undefined }> {
  const { writeFC43 } = Object.getPrototypeOf(client) as FollowUpClient
  let requestedId = firstObjectId
  let active = true

  // modbus-serial calls this only for follow-ups, and adds the earlier objects to the result.
  // It stays on the client after the read: a second device with the same slave ID can still send
  // a late answer that announces more objects.
  const sendFollowUp: FollowUpClient['writeFC43'] = (address, code, objectId, next) => {
    const stop = (): void => next(null, { data: {} })
    if (!active || objectId <= requestedId || objectId > lastObjectId) {
      stop()
      return
    }
    requestedId = objectId
    writeFC43.call(client, address, code, objectId, (error, result) => {
      if (error) stop()
      else next(null, result)
    })
  }
  Object.assign(client, { writeFC43: sendFollowUp })

  try {
    const response = await client.readDeviceIdentification(readCode, firstObjectId)
    return {
      // The types say string[], but modbus-serial returns { 0: "vendor", 1: "product" }
      objects: response.data ?? {},
      conformityLevel: response.conformityLevel,
    }
  } finally {
    active = false
  }
}

/**
 * Read the model name with FC43. The basic read does not return it, and it is optional: a
 * device can answer with an exception or without the object, or not answer at all.
 *
 * @param client - Client of a device that answered the basic read
 * @returns The model name, or undefined when the device does not give one
 */
async function readModelName(client: ModbusRTU): Promise<string | undefined> {
  try {
    const { objects } = await readObjects(
      client,
      FC43_READ_DEVICE_ID_CODE.SPECIFIC,
      FC43_OBJECT_ID.MODEL_NAME,
      FC43_OBJECT_ID.MODEL_NAME
    )
    // Some devices fill a fixed length with zero bytes or spaces
    const modelName = objects[FC43_OBJECT_ID.MODEL_NAME]?.replaceAll('\0', '').trim()
    return modelName === '' ? undefined : modelName
  } catch {
    return undefined
  }
}

/**
 * Try to identify device using FC43 (Read Device Identification)
 *
 * FC43/14 is the standard MEI (Modbus Encapsulated Interface) for device identification.
 * Not all devices support this - device-level support is handled via exception codes.
 *
 * Any Modbus response indicates a device is present, including an exception, except the
 * exceptions of a gateway (0x0A and 0x0B), which mean there is no device at this address.
 * Throws for timeout/CRC errors which indicate no device with these parameters, and for
 * gateway exceptions.
 *
 * @param client - Configured ModbusRTU client
 * @param startTime - Start time for response time calculation
 * @throws Error for timeout, CRC, gateway exception, or other communication failures
 * @returns DeviceIdentificationResult with present: true guaranteed
 */
async function tryFC43(client: ModbusRTU, startTime: number): Promise<DeviceIdentificationResult> {
  try {
    const { objects, conformityLevel } = await readObjects(
      client,
      FC43_READ_DEVICE_ID_CODE.BASIC,
      FC43_OBJECT_ID.VENDOR_NAME,
      FC43_OBJECT_ID.MAJOR_MINOR_REVISION
    )

    // Build result object with response time
    const result: DeviceIdentificationResult = {
      present: true,
      responseTimeMs: performance.now() - startTime,
      supportsFC43: true,
    }

    const vendorName = objects[FC43_OBJECT_ID.VENDOR_NAME]
    if (vendorName !== undefined) {
      result.vendorName = vendorName
    }

    const productCode = objects[FC43_OBJECT_ID.PRODUCT_CODE]
    if (productCode !== undefined) {
      result.productCode = productCode
    }

    const revision = objects[FC43_OBJECT_ID.MAJOR_MINOR_REVISION]
    if (revision !== undefined) {
      result.revision = revision
    }

    // Other devices get no second request, because they do not support it
    if (conformityLevel === undefined || FC43_INDIVIDUAL_ACCESS.includes(conformityLevel)) {
      const modelName = await readModelName(client)
      if (modelName !== undefined) {
        result.modelName = modelName
      }
    }

    return result
  } catch (error) {
    const responseTime = performance.now() - startTime
    const exceptionCode = isModbusException(error)

    if (exceptionCode !== undefined && !GATEWAY_EXCEPTION_CODES.includes(exceptionCode)) {
      // Exception means device is present but doesn't support FC43 or the specific registers
      // This is still a successful device detection - we found a device, just don't know what it is
      return {
        present: true,
        responseTimeMs: responseTime,
        supportsFC43: false,
        exceptionCode,
      }
    }

    // Timeout, CRC, gateway exception, or other communication error - let caller handle it
    throw error
  }
}

/**
 * Attempt to identify a Modbus device at the current client configuration
 *
 * Uses FC43 (Read Device Identification) to probe for device presence. A device that supports
 * the read of a single object gets a second FC43 request for its model name.
 * Any Modbus response indicates a device is present, including an exception.
 * Timeouts, CRC errors and the exceptions of a gateway (0x0A and 0x0B) mean no device with
 * these parameters.
 *
 * @param client - Configured ModbusRTU client (address, serial params, and timeout already set)
 * @returns Device identification result
 *
 * @example
 * ```typescript
 * const client = new ModbusRTU()
 * await client.connectRTUBuffered('/dev/ttyUSB0', { baudRate: 9600 })
 * client.setID(1)
 * client.setTimeout(1000)
 *
 * const result = await identifyDevice(client)
 * if (result.present) {
 *   console.log(`Found device: ${result.vendorName ?? 'Unknown'}`)
 * }
 * ```
 */
export async function identifyDevice(client: ModbusRTU): Promise<DeviceIdentificationResult> {
  const startTime = performance.now()

  try {
    // Try FC43 (provides device identification)
    return await tryFC43(client, startTime)
  } catch (error) {
    // Communication error - classify and return appropriate result
    const responseTime = performance.now() - startTime

    if (isTimeout(error)) {
      return {
        present: false,
        timeout: true,
        responseTimeMs: responseTime,
      }
    }

    if (isCRCError(error)) {
      return {
        present: false,
        crcError: true,
        responseTimeMs: responseTime,
      }
    }

    // Gateway exception, other error (network, etc.) - treat as not present
    return {
      present: false,
      responseTimeMs: responseTime,
    }
  }
}
