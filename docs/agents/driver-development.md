---
paths: packages/driver-*/**/*.ts
---

# Driver Development Guidelines

## Architecture

- Single factory function per package: `createDriver(config)`
- Functional approach: no classes, composable functions
- One package can export multiple device types
- Auto-detection when possible (read device registers)

## Data Points vs Registers

- External API: semantic names (`voltage_l1`, `total_energy`)
- Internal: raw registers (driver responsibility)
- Users NEVER see register addresses
- Use standard units: `V`, `A`, `W`, `kWh`
- Use standard types: `float`, `integer`, `boolean`, `timestamp`

## Driver SDK Utilities

Use `@ya-modbus/driver-sdk` for codec functions, validators, error formatting, and the read of register blocks.

See: `packages/driver-sdk/src/codec.ts` for buffer transformation functions
See: `packages/driver-sdk/src/validators.ts` for configuration validators
See: `packages/driver-sdk/src/errors.ts` for error formatting
See: `packages/driver-sdk/src/read-blocks.ts` to read each block once and decode its data points (example: `packages/driver-sdm630/src/index.ts`)
See: `packages/driver-sdk/README.md` for API reference
See: `packages/driver-ex9em/src/device.ts` for usage examples

## Naming Conventions

- Package: `@ya-modbus/driver-<name>` (e.g., `@ya-modbus/driver-ex9em`)
- Third-party: `ya-modbus-driver-<name>` or `@<scope>/ya-modbus-driver-<name>`
- Names use only lowercase letters, numbers and hyphens. The MQTT bridge rejects other names.
- Data points: semantic, not `reg_0000` or `holding_6`
- Units: canonical from driver-sdk (`V` not `volts`)

See: `packages/driver-loader/src/driver-package-name.ts` for the shared rule behind the package names

## Development Workflow

1. Write test with emulator first (TDD)
2. Implement driver to pass test
3. Test with real device using CLI tools
4. Use characterization tools to discover device limits

### Required Exports

- `createDriver(config)` - Factory function

### Recommended Exports

- `DEFAULT_CONFIG` - Factory defaults (use `DefaultSerialConfig` or `DefaultTCPConfig`)
- `SUPPORTED_CONFIG` - Device constraints (use `SupportedSerialConfig` or `SupportedTCPConfig`)
- `DEVICES` - Device registry for multi-device drivers (use `DeviceRegistry`)

If exporting configs, add cross-validation tests:

- DEFAULT_CONFIG values within SUPPORTED_CONFIG ranges
- `DEVICES[*].defaultConfig` within `DEVICES[*].supportedConfig` (or driver-level SUPPORTED_CONFIG)

## Testing

- Emulator for fast iteration (`@ya-modbus/emulator`)
- Real device testing via `npx ya-modbus` commands
- Test both explicit device type and auto-detection

## Package Structure

- `src/index.ts` - Export `createDriver` function
- `src/device.ts` - Driver implementation
- `src/device.test.ts` - Tests
- `package.json` - Must include `"ya-modbus-driver"` in keywords and `engines` field

See: `docs/DRIVER-DEVELOPMENT.md` for complete guide
See: `packages/driver-*/` for reference implementations
