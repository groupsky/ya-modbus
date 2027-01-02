# @ya-modbus/device-profiler

Device profiler for discovering Modbus register maps through automated scanning.

## Features

- Scans holding registers (FC03), input registers (FC04), coils (FC01) and discrete inputs (FC02)
- Only reads: it never sends a write request to the device
- Batch reading with automatic fallback on errors
- Real-time progress display with the elapsed and the remaining time
- Timing measurement for each read operation
- Error classification (timeout, CRC, Modbus exceptions)
- Summary table of discovered registers
- **JSON and YAML output formats** for automation and integration
- Writes the result to a JSON or YAML file with `--output`
- Makes a config file for the [emulator](https://github.com/groupsky/ya-modbus/tree/main/packages/emulator#readme) from a scan, to test a driver without the device

## Installation

```bash
npm install @ya-modbus/device-profiler
```

Or run it without installing:

```bash
npx ya-modbus-profile --help
```

## Usage

### CLI

```bash
# Table output (default)
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --baud 9600

# JSON output for automation
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --format json

# YAML output
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --format yaml

# Coils 0 to 31, all in one read
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --type coil --end 31 --batch 32

# Write the result to a file (the format comes from the file extension)
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --output scan.json
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --output scan.yaml
```

Options:

- `--port` - Serial port (e.g., `/dev/ttyUSB0`) or TCP host:port (e.g., `localhost:502`)
- `--slave-id` - Modbus slave ID (1-247)
- `--type` - Register type: `holding`, `input`, `coil` or `discrete` (discrete inputs) (default: `holding`). For several types in one scan, put a space between them: `--type holding coil`
- `--start` - Start register address, 0-65535, not greater than `--end` (default: `0`)
- `--end` - End register address, 0-65535 (default: `100`)
- `--batch` - Batch size for reads, 1-125 registers, or 1-2000 when only coils or discrete inputs are scanned (default: `10`). Use `1` to get the time of each register, see [Table Format](#table-format-default)
- `--baud` - Baud rate for RTU, greater than 0 (default: `9600`)
- `--parity` - Parity for RTU: `none`, `even`, `odd` (default: `none`)
- `--data-bits` - Data bits for RTU (default: `8`)
- `--stop-bits` - Stop bits for RTU (default: `1`)
- `--timeout` - Response timeout in milliseconds, 1-2147483647 (default: `1000`). For TCP, also the longest time to open the connection
- `-f, --format` - Output format: `table`, `json` or `yaml` (default: `table`, or the format named by the `--output` file extension)
- `--output` - Write the result to a `json` or `yaml` file instead of printing it, see [Output File](#output-file)
- `--emulator-config` - Also write the values to a `yaml` or `json` config file for the emulator, see [Test a Driver Without the Device](#test-a-driver-without-the-device)

### Programmatic

```typescript
import { scanRegisters, RegisterType } from '@ya-modbus/device-profiler'

await scanRegisters({
  transport,
  type: RegisterType.Holding,
  startAddress: 0,
  endAddress: 100,
  batchSize: 10,
  onProgress: (current, total) => {
    console.log(`${current}/${total}`)
  },
  onResult: (result) => {
    console.log(result)
  },
})
```

To get the same JSON as `--format json`, collect the results and pass them to `formatJSON`:

```typescript
import {
  formatJSON,
  scanRegisters,
  RegisterType,
  type ScanResult,
} from '@ya-modbus/device-profiler'

const results: ScanResult[] = []

await scanRegisters({
  transport,
  type: RegisterType.Holding,
  startAddress: 0,
  endAddress: 100,
  batchSize: 10,
  onResult: (result) => results.push(result),
})

const json = formatJSON(results, {
  type: RegisterType.Holding,
  startAddress: 0,
  endAddress: 100,
  batchSize: 10,
  port: '/dev/ttyUSB0',
})
```

`value` of a `ScanResult` is a `Buffer`: the 2 bytes of a register, or 1 byte (`0` or `1`) for a coil or discrete input.

`formatYAML` takes the same arguments and returns the YAML document of `--format yaml`.

## Output

### Table Format (Default)

The scanner produces a summary table showing:

- Register address
- Register type (holding/input/coil/discrete)
- Read success/failure
- Value: a register in hex, a coil or discrete input as `true` or `false`
- Response time (milliseconds)
- Error details (if any)

Registers that are read together in one batch show the time of the batch divided by the number of its registers. For example, 10 registers read in 30 ms show 3 ms each. Use `--batch 1` to get the time of each register.

During the scan, one line shows the progress, the elapsed time and an estimate of the remaining time (ETA):

```
Progress: 120/1000 (12%) | Elapsed: 1m 5s | ETA: 7m 56s
```

Example:

```
Scanning holding registers from 0 to 2...

Progress: 3/3 (100%) | Elapsed: 2s

Scan complete!

┌─────────┬─────────┬────────┬───────┬─────────────┬──────────────────────────────┐
│ Address │ Type    │ Status │ Value │ Timing (ms) │ Error                        │
├─────────┼─────────┼────────┼───────┼─────────────┼──────────────────────────────┤
│ 0       │ holding │ OK     │ 1234  │ 15.2        │ -                            │
├─────────┼─────────┼────────┼───────┼─────────────┼──────────────────────────────┤
│ 1       │ holding │ FAIL   │ -     │ 1000.4      │ Timeout waiting for response │
├─────────┼─────────┼────────┼───────┼─────────────┼──────────────────────────────┤
│ 2       │ holding │ OK     │ 5678  │ 12.1        │ -                            │
└─────────┴─────────┴────────┴───────┴─────────────┴──────────────────────────────┘
```

Example of coils (`--type coil --end 2`):

```
Scanning coils from 0 to 2...

Progress: 3/3 (100%) | Elapsed: 0s

Scan complete!

┌─────────┬──────┬────────┬───────┬─────────────┬───────┐
│ Address │ Type │ Status │ Value │ Timing (ms) │ Error │
├─────────┼──────┼────────┼───────┼─────────────┼───────┤
│ 0       │ coil │ OK     │ true  │ 5.1         │ -     │
├─────────┼──────┼────────┼───────┼─────────────┼───────┤
│ 1       │ coil │ OK     │ false │ 5.1         │ -     │
├─────────┼──────┼────────┼───────┼─────────────┼───────┤
│ 2       │ coil │ OK     │ true  │ 5.1         │ -     │
└─────────┴──────┴────────┴───────┴─────────────┴───────┘
```

A device that does not support coils or discrete inputs refuses the function code. Then every address has the status `FAIL`. A device that does not answer at all gives a timeout for every address. Both are slow, because each address is tried on its own: use a small range first.

### JSON Format

For automation and integration with other tools, use `--format json` to output machine-readable JSON:

```bash
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --format json
```

#### JSON Structure

The JSON output includes:

- **`timestamp`** (string): ISO 8601 timestamp when the scan completed
- **`scan`** (object): Scan configuration
  - `type` (string | string[]): Register type (`"holding"`, `"input"`, `"coil"` or `"discrete"`), or an array when several types were scanned
  - `startAddress` (number): Starting register address
  - `endAddress` (number): Ending register address (inclusive)
  - `batchSize` (number): Batch size used for reading
- **`connection`** (object): Connection details
  - `port` (string): Serial port path or TCP host:port
- **`results`** (array): Array of scan results, one per register, in the order of the types and then of the addresses
  - `address` (number): Register address
  - `type` (string): Register type (`"holding"`, `"input"`, `"coil"` or `"discrete"`)
  - `success` (boolean): Whether the read succeeded
  - `value` (number | boolean | null): 16-bit register value (0-65535), `true` or `false` for a coil or discrete input, or `null` if failed
  - `timing` (number): Read operation duration in milliseconds, with its retries. On a serial port, the wait for late replies after an earlier timeout is not included. For registers of one batch, it is the time of the batch divided by their number; `--batch 1` gives the time of each register
  - `error` (string, optional): Error message (only present when `success=false`)
  - `errorType` (string, optional): Error classification (only present when `success=false`)
    - `"timeout"`: Device did not respond within timeout period
    - `"crc"`: CRC check failed (data corruption)
    - `"modbus_exception"`: Device returned a Modbus exception
    - `"unknown"`: Other errors
- **`summary`** (object): Scan statistics
  - `total` (number): Total registers scanned
  - `successful` (number): Number of successful reads
  - `failed` (number): Number of failed reads
  - `totalTimeMs` (number): Sum of the `timing` values in milliseconds
  - `averageTimeMs` (number): Average read time per register in milliseconds

#### JSON Example

```json
{
  "timestamp": "2026-02-13T18:17:41.367Z",
  "scan": {
    "type": "holding",
    "startAddress": 0,
    "endAddress": 10,
    "batchSize": 10
  },
  "connection": {
    "port": "/dev/ttyUSB0"
  },
  "results": [
    {
      "address": 0,
      "type": "holding",
      "success": true,
      "value": 4660,
      "timing": 15
    },
    {
      "address": 1,
      "type": "holding",
      "success": false,
      "value": null,
      "timing": 1000,
      "error": "Timeout waiting for response",
      "errorType": "timeout"
    },
    {
      "address": 2,
      "type": "holding",
      "success": true,
      "value": 22136,
      "timing": 12
    }
  ],
  "summary": {
    "total": 3,
    "successful": 2,
    "failed": 1,
    "totalTimeMs": 1027,
    "averageTimeMs": 342.33
  }
}
```

#### JSON Output Notes

- **Progress messages** are suppressed in JSON mode for clean output
- **Register values** are 16-bit unsigned integers (0-65535) in big-endian format
  - Direct numeric access, no parsing needed
  - Example: bytes `[0x12, 0x34]` = 4660 decimal (0x1234 hex)
  - Format as hex if needed: `value.toString(16).padStart(4, '0')`
- **Error fields** (`error`, `errorType`) are only included when `success=false`
- **Timing precision** is milliseconds with up to 2 decimal places
- **Output is formatted** with 2-space indentation for readability

### YAML Format

`--format yaml` prints the same data as the JSON format, written as YAML:

```bash
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --format yaml
```

See [JSON Structure](#json-structure) for the fields.

#### YAML Example

```yaml
timestamp: '2026-02-13T18:17:41.367Z'
scan:
  type: holding
  startAddress: 0
  endAddress: 10
  batchSize: 10
connection:
  port: /dev/ttyUSB0
results:
  - address: 0
    type: holding
    success: true
    value: 4660
    timing: 15
  - address: 1
    type: holding
    success: false
    value: null
    timing: 1000
    error: Timeout waiting for response
    errorType: timeout
  - address: 2
    type: holding
    success: true
    value: 22136
    timing: 12
summary:
  total: 3
  successful: 2
  failed: 1
  totalTimeMs: 1027
  averageTimeMs: 342.33
```

#### YAML Output Notes

- **Progress messages** are suppressed in YAML mode, like in JSON mode
- **Long error messages** stay on one line
- **`timestamp`** is quoted so YAML parsers read it as text, the same as in JSON

### Output File

`--output <file>` writes the result to a file instead of printing it:

```bash
# JSON, because of the .json extension
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --output scan.json

# YAML, because of the .yaml or .yml extension
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --output scan.yml

# --format sets the format and overrides the extension
ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 --format yaml --output scan.txt
```

- **Format**: `--format json` or `--format yaml`. Without `--format`, the extension decides: `.json` is JSON, `.yaml` and `.yml` are YAML, in any letter case. Any other file name without `--format` is an error. The `table` format cannot be written to a file.
- **File content**: the same document that `--format json` or `--format yaml` prints, with a newline at the end. An existing file is overwritten.
- **Progress messages** are never written to the file.
- **Standard output stays empty** when the file is written, so it is safe to use in scripts and pipes. One summary line goes to standard error, for example `Wrote 101 registers (98 ok, 3 failed) to scan.json`. Use `2>/dev/null` to hide it.
- **The file must be writable.** This is checked before the device is contacted, so a wrong path (a missing directory, a directory instead of a file, a read-only file, a symbolic link to a missing directory) does not cost a long scan. A named pipe (FIFO) is accepted without waiting for a reader.
- **If the file cannot be written after the scan** (for example, the disk is full), the result is not lost: the same document is printed to standard output and the error goes to standard error.
- **Exit code** is `0` when the file was written and `1` on any error.

## Test a Driver Without the Device

Scan the real device once with `--emulator-config`. The profiler writes the values to a config file that the emulator starts with. Then you can test the driver against the emulator, as often as you want and also with writes.

1. Scan every register type and address that the driver uses:

   ```bash
   npx ya-modbus-profile --port /dev/ttyUSB0 --slave-id 1 \
     --type holding input --start 0 --end 100 --emulator-config device.yaml
   ```

   Add `--baud`, `--parity` and the other serial settings of your device when they are not the defaults.

   The result is printed as usual, or written to the `--output` file. The config file is one more file, and its extension must be `.yaml`, `.yml` or `.json`. An existing file is overwritten.

2. Start the emulator with the file. It listens on `127.0.0.1`, TCP port 5020:

   ```bash
   npx ya-modbus-emulator --config device.yaml
   ```

3. Read the emulated device with the driver, in a second terminal. In the directory of your own driver (build it first):

   ```bash
   npx ya-modbus read --host 127.0.0.1 --tcp-port 5020 --slave-id 1 --all
   ```

   With a driver from npm, install it together with the command line tool:

   ```bash
   npm install ya-modbus @ya-modbus/driver-ex9em
   npx ya-modbus read --host 127.0.0.1 --tcp-port 5020 --slave-id 1 \
     --driver @ya-modbus/driver-ex9em --all
   ```

The file looks like this:

```yaml
transport:
  type: tcp
  host: 127.0.0.1
  port: 5020
devices:
  - slaveId: 1
    registers:
      holding:
        0: 2300
        1: 52
```

Good to know:

- **Addresses that could not be read are not in the file.** The profiler says how many of them the device refused: it answered with Modbus exception 1, 2 or 3.
- **When the device refused an address, the file has `refuseUnknownAddresses: true`.** The emulator then refuses every address that is not in the file, with exception 2. So the test of a driver that reads an address that the device does not have fails. It also refuses the addresses and register types that you did not scan: scan everything that the driver uses.
- **An address can fail for another reason**, for example a timeout or a busy device. The profiler names these addresses, because the device may have them: scan again before you trust the file. When the device refused nothing, the emulator answers `0` for them, or `false` for a coil or discrete input.
- **When no address could be read**, no file is written and the exit code is `1`.
- **One scan has one address range.** For more ranges, scan each one to its own file, and copy the registers into one file.
- **The values are the ones at the time of the scan.** They change only when you write to the emulator or change the file.

**Before you share the file:** it has no port, host name or address of your device, only its slave ID. But it has all values that were read, and many devices keep their serial number, network settings, a password or a location in registers. Look these registers up in the manual of the device, and set them to made-up values. The same is true for the result of a scan, which also has the port of the device in `connection`.

## License

GPL-3.0-or-later
