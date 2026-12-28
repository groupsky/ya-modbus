# Discovery Command

Auto-detection of Modbus RTU devices on serial ports.

## Usage

```bash
ya-modbus discover --port <path> [options]
```

## Architecture

```
src/
├── discovery/
│   ├── parameter-generator.ts  # Generate serial parameter combinations
│   ├── device-identifier.ts    # Try FC43 to identify devices
│   ├── scanner.ts              # Core scanning loop
│   ├── progress.ts             # Progress tracking with ETA
│   └── (tests for all above)
├── commands/
│   └── discover.ts             # Command implementation
└── formatters/
    └── discovery-results.ts    # Table/JSON output formatting
```

## Key Design Patterns

### Parameter Generator

- Generator function yields combinations in priority order
- Supports quick (common params) and thorough (all params) strategies
- Prioritizes DEFAULT_CONFIG from driver packages
- Respects SUPPORTED_CONFIG to limit scan space

### Device Identifier

- Uses FC43 (Read Device Identification) to probe for device presence and gather vendor/product info. A second FC43 request reads the model name of a found device that supports the read of a single object. A device can split its answer ("more follows"): `device-identifier.ts` ends these follow-up requests itself, because `modbus-serial` has no limit and throws outside of the promise when one fails
- Distinguishes timeout (no device) vs exception (device present but unsupported function) vs CRC error (wrong serial params). Gateway exceptions 0x0A and 0x0B mean no device
- Measures response time for each device

### Scanner

- Creates one ModbusRTU client per serial configuration (baud rate, parity, data bits, stop bits) and reuses it for all slave IDs with `setID`. Closes it after the last slave ID of that configuration.
- Configurable delay between attempts (default 100ms) to prevent bus contention. After an attempt that does not find a device, it waits only `delay - timeout` ms (and only when `delay` is larger than `timeout`), because the timeout already used that time. After a found device it waits the full delay, unless `--max-devices` is reached and the scan stops.
- Progress callbacks for real-time status updates
- Error handling: serial settings that cannot be opened are skipped with a warning on stderr. When none can be opened, `scanForDevices` throws the first error

### Progress Tracking

- Calculates completion percentage and ETA
- Throttled updates (max 1/second) to avoid console spam
- Human-readable duration formatting

## Discovery Strategies

- **Quick** (default): Tests SUPPORTED_CONFIG params or common Modbus params (9600, 19200 baud, N/E/O parity, 8 data bits, 1 stop bit)
- **Thorough**: Tests all standard Modbus parameters (8 baud rates, 3 parity, 2 data/stop bits, 247 addresses)

## Time Estimates

With default timeout=1000ms, delay=100ms:

- Quick with driver: ~25 minutes (1,482 combinations for XYMD1, varies with the driver's SUPPORTED_CONFIG, ~1.0s per combination)
- Quick without driver: ~25 minutes (1,482 combinations, ~1.0s per combination)
- Thorough: ~6.6 hours (23,712 combinations, ~1.0s per combination)

**Note**: Reduce timeout (e.g., `--timeout 500`) for faster scans at ~0.5s per combination (2x speedup)

## Testing

- `parameter-generator.test.ts`: Verifies combination generation, prioritization, DEFAULT_CONFIG handling
- `device-identifier.test.ts`: Mocks ModbusRTU client, tests FC43 device identification, error classification
- `device-identifier.integration.test.ts`: Split FC43 answers with the real `modbus-serial` client on a fake port

## Future Enhancements

- Checkpoint/resume for long scans
- Find the maximum batch size and timing limits (#123, #122)

To find which registers can be read, use `ya-modbus-profile` (`@ya-modbus/device-profiler`).
