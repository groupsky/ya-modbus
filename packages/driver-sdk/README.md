# @ya-modbus/driver-sdk

Runtime SDK for ya-modbus device drivers with transformation utilities and helpers.

## Overview

This package provides reusable utilities for developing Modbus device drivers:

- **Codec functions**: Read/write scaled integer values from/to register buffers
- **Validators**: Type-safe configuration validation with TypeScript type narrowing
- **Error formatting**: Consistent validation error messages
- **Block read**: Read data points in blocks of registers, with one request per block

## Installation

```bash
npm install @ya-modbus/driver-sdk
```

## API Reference

### Codec Functions

Utilities for reading and writing scaled integer values from Modbus register buffers.

#### `readScaledUInt16BE(buffer, offset, scale)`

Read and scale an unsigned 16-bit integer from a buffer.

**Parameters:**

- `buffer: Buffer` - Buffer containing register data
- `offset: number` - Byte offset to start reading from
- `scale: number` - Scale factor (e.g., 10 for ×10 values)

**Returns:** `number` - Scaled floating-point value

**Throws:** Error if scale is not a finite positive number

**Example:**

```typescript
import { readScaledUInt16BE } from '@ya-modbus/driver-sdk'

// Device stores temperature as integer ×10 (235 = 23.5°C)
const buffer = await transport.readInputRegisters(0, 1)
const temperature = readScaledUInt16BE(buffer, 0, 10)
// temperature = 23.5
```

#### `readScaledInt16BE(buffer, offset, scale)`

Read and scale a signed 16-bit integer from a buffer.

**Parameters:**

- `buffer: Buffer` - Buffer containing register data
- `offset: number` - Byte offset to start reading from
- `scale: number` - Scale factor (e.g., 10 for ×10 values)

**Returns:** `number` - Scaled floating-point value

**Throws:** Error if scale is not a finite positive number

**Example:**

```typescript
import { readScaledInt16BE } from '@ya-modbus/driver-sdk'

// Device stores correction offset as signed integer ×10 (-50 = -5.0°C)
const buffer = await transport.readHoldingRegisters(0x103, 1)
const correction = readScaledInt16BE(buffer, 0, 10)
// correction = -5.0
```

#### `readScaledUInt32BE(buffer, offset, scale)`

Read and scale an unsigned 32-bit integer from a buffer (2 consecutive registers).

**Parameters:**

- `buffer: Buffer` - Buffer containing register data
- `offset: number` - Byte offset to start reading from
- `scale: number` - Scale factor (e.g., 100 for ×100 values)

**Returns:** `number` - Scaled floating-point value

**Throws:** Error if scale is not a finite positive number

**Example:**

```typescript
import { readScaledUInt32BE } from '@ya-modbus/driver-sdk'

// Device stores total energy as 32-bit integer ×100 (1000000 = 10000.00 kWh)
const buffer = await transport.readHoldingRegisters(0x0007, 2)
const totalEnergy = readScaledUInt32BE(buffer, 0, 100)
// totalEnergy = 10000.0
```

#### `writeScaledUInt16BE(value, scale)`

Encode and scale a value to an unsigned 16-bit integer buffer.

**Parameters:**

- `value: number` - Value to encode
- `scale: number` - Scale factor (e.g., 10 for ×10 values)

**Returns:** `Buffer` - 2-byte buffer containing the scaled value

**Throws:** Error if value is not finite, scale is invalid, or scaled value exceeds uint16 range

**Example:**

```typescript
import { writeScaledUInt16BE } from '@ya-modbus/driver-sdk'

// Write humidity correction of 5.5% (stored as 55)
const buffer = writeScaledUInt16BE(5.5, 10)
await transport.writeMultipleRegisters(0x104, buffer)
```

#### `writeScaledInt16BE(value, scale)`

Encode and scale a value to a signed 16-bit integer buffer.

**Parameters:**

- `value: number` - Value to encode
- `scale: number` - Scale factor (e.g., 10 for ×10 values)

**Returns:** `Buffer` - 2-byte buffer containing the scaled value

**Throws:** Error if value is not finite, scale is invalid, or scaled value exceeds int16 range

**Example:**

```typescript
import { writeScaledInt16BE } from '@ya-modbus/driver-sdk'

// Write temperature correction of -3.5°C (stored as -35)
const buffer = writeScaledInt16BE(-3.5, 10)
await transport.writeMultipleRegisters(0x103, buffer)
```

### Validation Functions

Type-safe validators for configuration values with proper TypeScript type narrowing.

#### `createEnumValidator(values)`

Create a type-safe enum validator function.

**Parameters:**

- `values: readonly T[]` - Readonly array of valid enum values

**Returns:** `(value: unknown) => value is T[number]` - Type guard function

**Example:**

```typescript
import { createEnumValidator, formatEnumError } from '@ya-modbus/driver-sdk'

const VALID_BAUD_RATES = [9600, 14400, 19200] as const
type ValidBaudRate = (typeof VALID_BAUD_RATES)[number]

const isValidBaudRate = createEnumValidator(VALID_BAUD_RATES)

if (!isValidBaudRate(value)) {
  throw new Error(formatEnumError('baud rate', VALID_BAUD_RATES))
}
// value is now typed as ValidBaudRate (9600 | 14400 | 19200)
```

#### `createRangeValidator(min, max)`

Create a numeric range validator function.

**Parameters:**

- `min: number` - Minimum valid value (inclusive)
- `max: number` - Maximum valid value (inclusive)

**Returns:** `(value: unknown) => value is number` - Validator function

**Example:**

```typescript
import { createRangeValidator, formatRangeError } from '@ya-modbus/driver-sdk'

const isValidAddress = createRangeValidator(1, 247)

if (!isValidAddress(value)) {
  throw new Error(formatRangeError('device address', 1, 247))
}
// value is a finite number between 1 and 247
```

#### `isValidInteger(value)`

Validate that a value is a finite integer.

**Parameters:**

- `value: unknown` - Value to validate

**Returns:** `value is number` - True if value is a finite integer

**Example:**

```typescript
import { isValidInteger } from '@ya-modbus/driver-sdk'

if (!isValidInteger(value)) {
  throw new Error('Device address must be an integer')
}
```

### Error Formatting

Utilities for consistent validation error messages.

#### `formatRangeError(name, min, max)`

Format a range validation error message.

**Parameters:**

- `name: string` - Field name for the error message
- `min: number` - Minimum valid value
- `max: number` - Maximum valid value

**Returns:** `string` - Formatted error message

**Example:**

```typescript
import { formatRangeError } from '@ya-modbus/driver-sdk'

formatRangeError('device address', 1, 247)
// => 'Invalid device address: must be between 1 and 247'
```

#### `formatEnumError(name, values)`

Format an enum validation error message.

**Parameters:**

- `name: string` - Field name for the error message
- `values: readonly unknown[]` - Valid enum values

**Returns:** `string` - Formatted error message

**Example:**

```typescript
import { formatEnumError } from '@ya-modbus/driver-sdk'

formatEnumError('baud rate', [9600, 14400, 19200])
// => 'Invalid baud rate: must be one of 9600, 14400, 19200'
```

### Block Read

#### `readBlocks(ids, registers, readBlock)`

Read the blocks of registers that the wanted data points need, each block once, and decode the values. The blocks are read one after the other, in the order in which the data points need them.

The driver chooses the blocks. The function does not join blocks and does not split a block that is too large for the device.

**Parameters:**

- `ids: readonly string[]` - IDs of the data points to read
- `registers: ReadonlyMap<string, BlockRegister>` - For each data point ID:
  - `block: RegisterBlock` - The block to read: `address` of the first register and `count` of registers. Data points of one request must share the same object
  - `register: number` - Address of the first register of the value
  - `decode: (buffer: Buffer, offset: number) => unknown` - Decodes the value; `offset` is its byte offset in the block
- `readBlock: (address: number, count: number) => Promise<Buffer>` - Read function of the transport, for input or holding registers

**Returns:** `Promise<Record<string, unknown>>` - Decoded values by data point ID

**Throws:** `Unknown data points: ...` before any read if an ID is not in `registers`. A failed read rejects with the error of the transport, and the blocks after it are not read.

**Example:**

```typescript
import {
  readBlocks,
  readFloatBE,
  type BlockRegister,
  type RegisterBlock,
} from '@ya-modbus/driver-sdk'

const ELECTRICAL: RegisterBlock = { address: 0x00, count: 10 }
const ENERGY: RegisterBlock = { address: 0x100, count: 2 }

const registers = new Map<string, BlockRegister>([
  ['voltage', { block: ELECTRICAL, register: 0x00, decode: readFloatBE }],
  ['current', { block: ELECTRICAL, register: 0x08, decode: readFloatBE }],
  ['total_energy', { block: ENERGY, register: 0x100, decode: readFloatBE }],
])

// One request for 10 registers, none for the energy
const values = await readBlocks(['voltage', 'current'], registers, (address, count) =>
  transport.readInputRegisters(address, count)
)
// values = { voltage: 230.1, current: 1.25 }
```

## Edge Case Handling

All codec functions include comprehensive edge case validation:

- **Division by zero**: Scale must be greater than 0
- **Non-finite values**: NaN and Infinity are rejected
- **Integer overflow**: Values exceeding uint16/int16 ranges throw errors
- **Negative scale**: Scale must be positive

**Example:**

```typescript
// Throws: Invalid scale: must be greater than 0
readScaledUInt16BE(buffer, 0, 0)

// Throws: Invalid value: must be a finite number
writeScaledUInt16BE(NaN, 10)

// Throws: Invalid scaled value: 65536 is outside uint16 range (0 to 65535)
writeScaledUInt16BE(6553.6, 10)
```

## TypeScript Support

All functions include full TypeScript type definitions with type narrowing support:

```typescript
const isValidBaudRate = createEnumValidator([9600, 14400, 19200] as const)

let value: unknown = getUserInput()

if (isValidBaudRate(value)) {
  // TypeScript knows: value is 9600 | 14400 | 19200
  const encoded = encodeBaudRate(value)
}
```

## Usage in Drivers

Typical driver implementation pattern:

```typescript
import type { DeviceDriver } from '@ya-modbus/driver-types'
import {
  readScaledUInt16BE,
  readScaledInt16BE,
  writeScaledUInt16BE,
  createEnumValidator,
  formatEnumError,
} from '@ya-modbus/driver-sdk'

const VALID_BAUD_RATES = [9600, 14400, 19200] as const
const isValidBaudRate = createEnumValidator(VALID_BAUD_RATES)

export const createDriver = async (config): Promise<DeviceDriver> => {
  // Validate configuration
  if (!isValidBaudRate(config.baudRate)) {
    throw new Error(formatEnumError('baud rate', VALID_BAUD_RATES))
  }

  return {
    name: 'my-device',

    async readDataPoint(id: string) {
      if (id === 'temperature') {
        const buffer = await transport.readInputRegisters(0, 1)
        return readScaledUInt16BE(buffer, 0, 10)
      }
      if (id === 'correction') {
        const buffer = await transport.readHoldingRegisters(0x103, 1)
        return readScaledInt16BE(buffer, 0, 10)
      }
    },

    async writeDataPoint(id: string, value: number) {
      if (id === 'correction') {
        const buffer = writeScaledInt16BE(value, 10)
        await transport.writeMultipleRegisters(0x103, buffer)
      }
    },
  }
}
```

## See Also

- [Driver Development Guide](../../docs/DRIVER-DEVELOPMENT.md)
- [Driver Types](../driver-types/README.md)
- [Example Drivers](../driver-xymd1/)

## License

GPL-3.0-or-later
