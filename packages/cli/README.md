# @ya-modbus/cli

CLI tool for testing and developing Modbus device drivers.

## Requirements

- Node.js 22.12+ or 24. On Node.js 26.4 and newer, serial (RTU) requests time out ([#507](https://github.com/groupsky/ya-modbus/issues/507)).

## Features

- **Discover devices** automatically by scanning serial ports for Modbus RTU devices
- **Read data points** from Modbus devices (RTU/TCP)
- **Write data points** to Modbus devices with confirmation
- **List supported devices** from multi-device drivers
- **Auto-detect drivers** from current package during development
- **Multiple output formats** (table, JSON)
- **Performance metrics** (response time, Modbus requests, retries, data points)
- **Value verification** after writes

## Installation

### Global Installation (Production)

```bash
npm install -g @ya-modbus/cli
```

### Local Development

```bash
npm install --save-dev @ya-modbus/cli
```

### Without Installing

```bash
npx ya-modbus --help
```

## Usage

### Read Data Points

**Read single data point:**

```bash
# RTU (serial) - uses driver defaults for baud rate, parity, etc.
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point temperature

# TCP
ya-modbus read \
  --host 192.168.1.100 \
  --slave-id 1 \
  --data-point temperature
```

**Read multiple data points:**

```bash
# Uses driver defaults
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point temperature humidity
```

**Read all readable data points:**

```bash
# Uses driver defaults
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --all
```

**When some data points fail:**

With several data points (or `--all`), `read` first asks for all of them at
once. If that fails, it prints one line on stderr and then reads each data
point on its own. The values that worked are printed as usual. The ones that
failed are listed on stderr:

```
Reading all data points at once failed (Timed out); reading each one on its own
...
Failed data points:
  humidity: Illegal address
```

With `--format json`, the failures are in the `errors` array next to
`dataPoints` (empty when nothing failed), and `performance.errors` is how many
failed:

```json
"errors": [{ "id": "humidity", "error": "Illegal address" }]
```

The exit code is 1 when any data point failed. If the first 3 single reads all
fail, `read` stops and shows the error from reading all data points at once, so a device that is off does not
cost many timeouts. It does the same when every data point fails. A single
data point that fails is an error, as before.

**JSON output:**

```bash
# Uses driver defaults
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point temperature \
  --format json
```

When the driver lists a label for an enum value, the JSON data point includes
a `label` field and keeps the numeric `value`:

```json
{ "id": "mode", "type": "enum", "value": 1, "label": "heating" }
```

The table shows the same value as `1 (heating)`. If there is no matching
label, both formats show the value alone.

### Write Data Points

**Write with confirmation:**

```bash
# Uses driver defaults
ya-modbus write \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point setpoint \
  --value 25.5
```

**Write without confirmation:**

```bash
# Uses driver defaults
ya-modbus write \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point setpoint \
  --value 25.5 \
  --yes
```

**Write with verification:**

```bash
# Uses driver defaults
ya-modbus write \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point setpoint \
  --value 25.5 \
  --yes \
  --verify
```

`--verify` reads the value back after the write. When the value read back is
different, or the read fails, the command prints the reason on stderr and the
exit code is 1. A data point that can only be written cannot be verified: the
command says so and the exit code stays 0.

A clock (a data point of type `timestamp`) runs on between the write and the
read. A value read back that is up to 5 seconds later than the written value is
good. An earlier or a later value is a mismatch.

**Accepted values** depend on the type of the data point:

| Type      | Accepted                                                         |
| --------- | ---------------------------------------------------------------- |
| `boolean` | `true`, `false`, `1` or `0`, in upper or lower case              |
| `integer` | Digits with an optional sign: `42`, `-10`                        |
| `float`   | A decimal number with a point, not a comma: `21.5`, `25`, `1e-3` |
| `enum`    | A key of the enum, as the driver lists it: `1`, `24h`            |
| `string`  | Any text                                                         |

Any other value is an error with exit code 1, and nothing is written.

### Discover Devices

**Automatic device discovery** scans a serial port to find Modbus RTU devices by testing different slave IDs and connection parameters.

**Quick discovery (uses driver configuration):**

```bash
# Discover using driver SUPPORTED_CONFIG to limit parameter combinations
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --driver @ya-modbus/driver-xymd1
```

**Discovery without driver (tests common parameters):**

```bash
# Tests standard baud rates (9600, 19200) and common parameters
ya-modbus discover --port /dev/ttyUSB0
```

**Thorough discovery (tests all parameters):**

```bash
# Tests all standard Modbus parameters (slower but comprehensive)
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --strategy thorough
```

**Control number of devices to find:**

```bash
# Stop after finding one device (default behavior)
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --driver @ya-modbus/driver-xymd1 \
  --max-devices 1

# Find unlimited devices
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --max-devices 0
```

**Silent mode (for scripts):**

```bash
# Suppress all progress messages, output only results
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --silent \
  --format json

# Example: Extract slave IDs with jq
devices=$(ya-modbus discover -p /dev/ttyUSB0 --silent -f json | jq '.[].slaveId')
```

**Verbose progress:**

```bash
# Show each parameter combination being tested
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --verbose
```

**Custom timing:**

```bash
# Adjust timeout for specific bus conditions
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --timeout 100
```

**Filter specific slave IDs:**

```bash
# Test only specific slave IDs (reduces scan time significantly)
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --id 1,2,3

# Test a range of IDs
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --id 1-10

# Combine ranges and individual IDs
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --id "1-5,10,15-20"

# Multiple --id specifications are merged
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --id 1,2 \
  --id 5-10
```

**Filter specific parities:**

```bash
# Test only specific parity modes
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --parity none

# Test multiple parities
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --parity "none,even"

# Multiple --parity specifications are merged
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --parity none \
  --parity even
```

**Filter specific baud rates:**

```bash
# Test only specific baud rates
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --baud-rate 9600

# Test multiple baud rates
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --baud-rate "9600,19200"

# Test a range of baud rates (includes intermediate standard rates)
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --baud-rate "9600-38400"  # Tests 9600, 14400, 19200, 38400

# Multiple --baud-rate specifications are merged
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --baud-rate 9600 \
  --baud-rate "19200,38400"
```

**Combine filters for fastest discovery:**

```bash
# When you know the device configuration, combine filters dramatically
# reduces scan time. Example: ~5 seconds vs 25 minutes
ya-modbus discover \
  --port /dev/ttyUSB0 \
  --id 1-5 \
  --parity none \
  --baud-rate 9600
```

**Discovery Options:**

- `--strategy <type>` - Discovery strategy: `quick` (default) or `thorough`
  - **Quick**: Tests SUPPORTED_CONFIG params or common Modbus parameters
  - **Thorough**: Tests all standard Modbus parameters (8 baud rates, 3 parity modes, 2 data bit and 2 stop bit options, 247 addresses)
- `--driver <package>` - Driver package name or short name (for example `xymd1`) to use for parameter prioritization (auto-detects from cwd if not specified)
- `--timeout <ms>` - Response timeout in milliseconds (default: 1000)
- `--delay <ms>` - Delay between attempts in milliseconds (default: 100). After an attempt that does not find a device, only `delay - timeout` ms are added, so a value at or below `--timeout` adds no wait
- `--max-devices <count>` - Maximum number of devices to find (default: 1, use 0 for unlimited)
- `--id <spec>` - Limit search to specific slave IDs (e.g., "1,2,3-5"). Dramatically reduces scan time. Can be specified multiple times
- `--parity <spec>` - Limit search to specific parities (e.g., "none,even"). Can be specified multiple times
- `--baud-rate <spec>` - Limit search to specific baud rates (e.g., "9600,19200" or "9600-38400"). Can be specified multiple times
- `--verbose` - Show detailed progress with current parameters being tested
- `--silent` - Suppress all output except final result (useful for scripts)
- `--format <type>` - Output format: `table` (default) or `json`. Any other value is an error

**Output Example:**

```
Starting Modbus device discovery on /dev/ttyUSB0...
Strategy: quick
Timeout: 1000ms, Delay: 100ms
Slave IDs: 1-247 (all)
Mode: Find up to 1 device(s)

Using driver: @ya-modbus/driver-xymd1
Using driver DEFAULT_CONFIG for parameter prioritization
Using driver SUPPORTED_CONFIG to limit parameter combinations

Testing 1482 parameter combinations...

✓ Found device: Slave ID 1 @ 9600,N,8,1

Discovery complete! Found 1 device(s).

┌──────────┬───────────┬────────┬───────────┬──────────┬────────┬───────┐
│ Slave ID │ Baud Rate │ Parity │ Data/Stop │ Response │ Vendor │ Model │
├──────────┼───────────┼────────┼───────────┼──────────┼────────┼───────┤
│ 1        │ 9600      │ N      │ 8N1       │ 46ms     │ -      │ -     │
└──────────┴───────────┴────────┴───────────┴──────────┴────────┴───────┘
```

`Vendor` and `Model` show `-` when the device answers but does not support the identification request (function code 0x2B).

**Discovery Time Estimates:**

Based on real-world testing with default settings (timeout=1000ms, delay=100ms):

- **Quick with driver**: ~25 minutes (1,482 combinations for XYMD1, varies with the driver's SUPPORTED_CONFIG, ~1.0s per combination)
- **Quick without driver**: ~25 minutes (1,482 combinations, ~1.0s per combination)
- **Thorough**: ~6.6 hours (23,712 combinations, ~1.0s per combination)

**Performance Tips:**

- **Reduce timeout** for faster scans: `--timeout 500` achieves ~0.5s per combination (2x faster)
- Use `--driver` to test the device's default settings first and limit the search to its supported parameters
- Use `--max-devices 1` (default) to stop after finding first device
- Further reduce `--timeout` if your devices respond quickly (e.g., `--timeout 100` for local devices)
- Set `--delay` larger than `--timeout` if you experience bus contention

### Connection Options

**RTU (Serial):**

- `--port <path>` - Serial port (e.g., `/dev/ttyUSB0`, `COM3`)
- `--baud-rate <rate>` - Baud rate (default: 9600)
- `--parity <type>` - Parity: none, even, odd (default: even)
- `--data-bits <bits>` - Data bits: 7 or 8 (default: 8)
- `--stop-bits <bits>` - Stop bits: 1 or 2 (default: 1)

**TCP:**

- `--host <host>` - TCP host (IP or hostname)
- `--tcp-port <port>` - TCP port (default: 502)

Use either `--port` (RTU) or `--host` (TCP), not both. The command fails with an error if both are given.

**Common:**

- `--slave-id <id>` - Modbus slave ID (1-247). `read` and `write` use the driver's default address (`DEFAULT_CONFIG.defaultAddress`) when it is not given, and print `Using slave ID N (driver default)` on stderr. With `--host` (driver defaults apply only to serial/RTU), or when the driver has no default address, the option is required.
- `--timeout <ms>` - Response timeout in milliseconds (default: 1000). With `--host`, also the longest time to open the TCP connection
- `--attempts <n>` - Times each request is sent before it fails (default: 3). `1` sends it once, with no retry. A device that does not answer costs `attempts × timeout + (attempts - 1) × retry-delay` ms per request: 3.2 s with the defaults. On a serial port, the next request then waits one more `timeout`, so that a late reply cannot give it wrong values
- `--retry-delay <ms>` - Pause between the attempts of a request in milliseconds (default: 100)
- `--verbose` - Print on stderr which driver is loaded, for example `Driver: @ya-modbus/driver-xymd1 (XY-MD1, 6 data points)` or `Driver: my-driver from the current directory (My Meter, 12 data points)`, and each retry of a failed request, for example `Attempt 1 of 3 failed: Timed out (slave 1, FC03 read holding registers, address 0 (0x0000), count 2, timeout 1000 ms). Retrying in 100 ms`
- `--driver <package>` - Driver package name or short name (for example `xymd1`)
- `--device <key>` - Device key for multi-device drivers (use `list-devices` to see available devices)

### Driver Loading

**Auto-detect (development mode):**

When running from a driver package directory, the CLI auto-detects the driver:

```bash
cd packages/driver-xymd1
npx ya-modbus read --port /dev/ttyUSB0 --slave-id 1 --data-point temperature
```

The CLI loads the built JavaScript file that `exports` (or `main`) in package.json names, so build the driver first (`npm run build`) and build it again after each change. If the driver is not built, the command fails with a message that says so (`discover` falls back to generic parameters and shows the message with `--verbose`). If `exports` or `main` names a TypeScript file, Node 22.18+ and 24 can load it without a build.

**Explicit driver (production mode):**

```bash
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --slave-id 1 \
  --data-point temperature
```

**Short driver name:**

A plain lowercase name such as `xymd1` is a short name. The CLI tries `@ya-modbus/driver-<name>`, then `ya-modbus-driver-<name>`, then a package called `<name>`:

```bash
# Same as --driver @ya-modbus/driver-xymd1
ya-modbus read \
  --driver xymd1 \
  --port /dev/ttyUSB0 \
  --slave-id 1 \
  --data-point temperature
```

Anything else (scoped names, `ya-modbus-driver-*` names, paths) is used as given.

### Driver Defaults and Validation

The CLI automatically uses configuration defaults from driver packages, reducing the number of required options.

**Driver-provided defaults:**

Drivers export `DEFAULT_CONFIG` and `SUPPORTED_CONFIG` constants that the CLI uses to:

- Apply sensible defaults for connection parameters (baud rate, parity, data bits, stop bits, slave ID)
- Validate user input against device-specific constraints
- Show helpful error messages with valid values and defaults

**Configuration priority** (highest to lowest):

1. **User-specified** - Command-line options (e.g., `--baud-rate 19200`)
2. **Device-specific** - `DEVICES[key].defaultConfig` when `--device` is used
3. **Driver-level** - `DEFAULT_CONFIG` export from driver package
4. **CLI fallback** - Built-in defaults (9600 8E1; no slave ID, `--slave-id` is required)

The same priority applies to validation constraints (`supportedConfig`).

**Before (manual configuration):**

```bash
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --baud-rate 9600 \
  --parity none \
  --data-bits 8 \
  --stop-bits 1 \
  --slave-id 1 \
  --data-point temperature
```

**After (using driver defaults):**

```bash
# CLI uses driver defaults - just specify port and data point
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point temperature
```

**Overriding defaults:**

User-specified values always take precedence over driver defaults:

```bash
# Use driver defaults but override baud rate and slave ID
ya-modbus read \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --baud-rate 19200 \
  --slave-id 5 \
  --data-point temperature
```

**Validation:**

The CLI validates user input against driver constraints. Invalid values trigger helpful error messages:

```bash
$ ya-modbus read --driver @ya-modbus/driver-xymd1 --port /dev/ttyUSB0 --baud-rate 115200
Error: Invalid baud rate 115200. This driver supports: 9600, 14400, 19200 (default: 9600)
```

**Backward compatibility:**

- Drivers without `DEFAULT_CONFIG` work as before (all parameters required)
- User-specified values always override defaults
- TCP connections ignore serial-specific defaults

### Working with Third-Party and Development Drivers

**⚠️ Important Safety Notes:**

The CLI supports loading drivers from:

- **First-party drivers** (official `@ya-modbus/driver-*` packages)
- **Third-party drivers** (community/vendor packages)
- **Development drivers** (local packages under development)

When using third-party or development drivers, be aware:

1. **Runtime Validation**: The CLI validates driver exports at load time and provides helpful error messages:

   ```bash
   $ ya-modbus read --driver broken-driver --port /dev/ttyUSB0
   Error: Invalid DEFAULT_CONFIG: baudRate must be a number, got string.
   Fix: export const DEFAULT_CONFIG = { baudRate: 9600, ... } // number, not string
   ```

2. **Development Mode Hints**: When loading local drivers via auto-detection, invalid configurations trigger detailed fix instructions to help driver developers.

3. **Configuration Safety**: Both `DEFAULT_CONFIG` and `SUPPORTED_CONFIG` are validated:
   - Type checking (baudRate must be number, not string)
   - Array validation (validBaudRates must be an array)
   - Range validation (validAddressRange must be [min, max])

4. **Merged Validation**: After applying defaults, the CLI validates that `DEFAULT_CONFIG` values comply with `SUPPORTED_CONFIG` constraints. This catches broken third-party driver defaults:
   ```bash
   Error: Invalid baud rate 38400. This driver supports: 9600, 14400, 19200 (default: 9600)
   ```

**Show Driver Defaults:**

Use the `show-defaults` command to inspect driver configuration before use:

```bash
# Show defaults from installed driver
ya-modbus show-defaults --driver @ya-modbus/driver-xymd1

# Show defaults from local development driver (auto-detects from cwd)
cd packages/my-driver
ya-modbus show-defaults

# JSON output for tooling
ya-modbus show-defaults --driver @ya-modbus/driver-xymd1 --format json
```

Output:

```
Driver Defaults
===============

DEFAULT_CONFIG:
  baudRate: 9600
  parity: "none"
  dataBits: 8
  stopBits: 1
  defaultAddress: 1

SUPPORTED_CONFIG:
  validBaudRates: [9600,14400,19200]
  validParity: ["even","none"]
  validDataBits: [8]
  validStopBits: [1]
  validAddressRange: [1,247]
```

**List Supported Devices (Multi-Device Drivers):**

Some drivers support multiple device variants (e.g., an energy meter family driver supporting OR-WE-514, OR-WE-516, etc.). Use `list-devices` to see available devices:

```bash
# List devices from installed driver
ya-modbus list-devices --driver ya-modbus-driver-orno-we

# List devices from local development driver (auto-detects from cwd)
cd packages/my-driver
ya-modbus list-devices

# JSON output for tooling
ya-modbus list-devices --driver ya-modbus-driver-orno-we --format json
```

Output:

```
Supported Devices

┌────────────┬──────────────┬───────────┬─────────────┬─────────────────────────┐
│ Device     │ Manufacturer │ Model     │ Config      │ Description             │
├────────────┼──────────────┼───────────┼─────────────┼─────────────────────────┤
│ or-we-514  │ ORNO         │ OR-WE-514 │ 9600 8E1    │ Single-phase meter      │
│ or-we-516  │ ORNO         │ OR-WE-516 │ 9600 8E1    │ Three-phase meter       │
└────────────┴──────────────┴───────────┴─────────────┴─────────────────────────┘

Total: 2 device(s)
```

For single-device drivers, the command indicates there is no DEVICES registry:

```
This driver does not export a DEVICES registry.
It is a single-device driver.

Default config: 9600 8E1
```

**Using Multi-Device Drivers:**

When using a multi-device driver, specify the device with `--device`:

```bash
# Read from a specific device variant
ya-modbus read \
  --driver ya-modbus-driver-orno-we \
  --device or-we-514 \
  --port /dev/ttyUSB0 \
  --data-point voltage

# The --device option applies device-specific defaults and validation
ya-modbus write \
  --driver ya-modbus-driver-orno-we \
  --device or-we-516 \
  --port /dev/ttyUSB0 \
  --data-point relay_state \
  --value 1
```

If `--device` is omitted with a multi-device driver, the driver-level defaults are used. If `--device` is specified with a single-device driver, a warning is shown and the option is ignored.

**Best Practices:**

1. **Test with `show-defaults`**: Before using a third-party driver, inspect its configuration
2. **Validate in development**: Run `ya-modbus show-defaults` from your driver directory to validate configuration
3. **Read error messages**: The CLI provides specific fix instructions for configuration errors
4. **Use first-party drivers**: Official drivers undergo rigorous validation

## Examples

### Read temperature from XY-MD1 sensor

```bash
# Auto-detect driver (from driver package directory) - uses driver defaults
cd packages/driver-xymd1
npx ya-modbus read \
  --port /dev/ttyUSB0 \
  --data-point temperature humidity \
  --format table
```

Output:

```
Data Point       Value      Unit
────────────────────────────────
Temperature      24.5       °C
Humidity         65.2       %

Performance:
  Response time: 45.0ms
  Requests: 1
  Retries: 0
  Data points: 2
```

`Requests` counts the Modbus requests sent on the bus. The driver reads
neighbouring registers together, so one request can give many data points.
`Retries` counts extra attempts after a failed one. With `--format json` the
same numbers are in `performance.requests`, `performance.retries` and
`performance.dataPoints`.

### Write and verify setpoint

```bash
# Uses driver defaults for baud rate, parity, etc.
ya-modbus write \
  --driver @ya-modbus/driver-xymd1 \
  --port /dev/ttyUSB0 \
  --data-point device_address \
  --value 5 \
  --yes \
  --verify
```

### Test TCP connection

```bash
ya-modbus read \
  --host 192.168.1.100 \
  --tcp-port 502 \
  --slave-id 1 \
  --driver @ya-modbus/driver-xymd1 \
  --all \
  --format json
```

## Development

### Running Tests

```bash
npm test
```

### Building

```bash
npm run build
```

### Watch Mode

```bash
npm run dev
```

## Troubleshooting

### Permission Denied (Linux)

Add your user to the `dialout` group:

```bash
sudo usermod -a -G dialout $USER
# Log out and log back in
```

### Driver Not Found

Ensure the driver package is installed:

```bash
npm install @ya-modbus/driver-xymd1
```

Or use auto-detect mode from the driver package directory.

If the driver is found but rejected with an `Invalid DEFAULT_CONFIG`, `Invalid SUPPORTED_CONFIG` or `Invalid baud rate` error, see [Driver Configuration Errors](#driver-configuration-errors).

### Timeout Errors

A failed request names the port (or host), serial settings, slave ID, function code, start address and count:

```
Error: Timed out (/dev/ttyUSB0 9600 8E1, slave 1, FC03 read holding registers, address 16 (0x0010), count 2)
```

A timeout does not always mean that the device is offline. The device gives no reply when:

- the parity, baud rate, data bits or stop bits are wrong (the device cannot read the request)
- the slave ID is wrong
- the register does not exist. Many meters do not answer a request for a register they do not have, instead of returning an exception. Read a register that you know exists, to tell this from an offline device.

What to check:

- Check physical connection (RS-485 termination, wiring)
- Verify slave ID is correct
- Verify parity and baud rate against the settings in the message
- Try slower baud rate (e.g., 4800)
- Increase timeout: `--timeout 2000`
- See each failed try with `--verbose`. To find out fast if a device answers at all, send each request once: `--attempts 1`

### Driver Configuration Errors

The CLI checks the `DEFAULT_CONFIG` and `SUPPORTED_CONFIG` exports of a driver when it loads the driver. See [Driver Defaults and Validation](#driver-defaults-and-validation) for how they are used and the [Driver Development Guide](../../docs/DRIVER-DEVELOPMENT.md#3-implement-drivers) for how to export them.

**Invalid DEFAULT_CONFIG**

```
Error: Invalid DEFAULT_CONFIG: baudRate must be a number, got string.
Fix: export const DEFAULT_CONFIG = { baudRate: 9600, ... } // number, not string
```

The driver exports a `DEFAULT_CONFIG` value with the wrong type. Fix it in the driver:

```typescript
// Wrong
export const DEFAULT_CONFIG = { baudRate: '9600' }

// Correct
export const DEFAULT_CONFIG = { baudRate: 9600 }
```

**Invalid SUPPORTED_CONFIG**

```
Error: Invalid SUPPORTED_CONFIG: validBaudRates must be an array, got number.
Fix: export const SUPPORTED_CONFIG = { validBaudRates: [9600, 19200], ... }
```

The driver exports a `SUPPORTED_CONFIG` with the wrong structure. Every `valid*` field must be an array. Fix it in the driver:

```typescript
// Wrong
export const SUPPORTED_CONFIG = { validBaudRates: 9600 }

// Correct
export const SUPPORTED_CONFIG = { validBaudRates: [9600, 14400, 19200] }
```

**Value not supported by the driver**

```
Error: Invalid baud rate 115200. This driver supports: 9600, 14400, 19200 (default: 9600)
```

There are two possible causes:

- You passed an option that the driver does not support (here `--baud-rate 115200`). Use one of the listed values.
- The driver's `DEFAULT_CONFIG` has a value that is not in its `SUPPORTED_CONFIG`. The CLI then prints a warning when it loads the driver, and fails with the same kind of error when it applies the defaults:

  ```
  Warning: Driver DEFAULT_CONFIG has configuration inconsistencies:
    - baudRate: 38400 is not in validBaudRates: [9600, 14400, 19200]
    This may indicate a driver authoring error
  ```

  Pass a supported value on the command line (for example `--baud-rate 9600`) to continue, and ask the driver author to fix the defaults:

  ```typescript
  export const SUPPORTED_CONFIG = {
    validBaudRates: [9600, 14400, 19200],
  }

  export const DEFAULT_CONFIG = {
    baudRate: 9600, // Must be in validBaudRates
  }
  ```

**Inspect the driver configuration**

Use `show-defaults` to see what a driver exports:

```bash
# Installed driver
ya-modbus show-defaults --driver @ya-modbus/driver-xymd1

# Local development driver (auto-detects from the current directory)
cd packages/my-driver
ya-modbus show-defaults
```

## See Also

- [Driver Development Guide](../../docs/DRIVER-DEVELOPMENT.md)
- [Architecture Documentation](../../docs/ARCHITECTURE.md)
- [XYMD1 Driver](../driver-xymd1/README.md)
