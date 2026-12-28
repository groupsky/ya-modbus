# ya-modbus

> Modbus to MQTT bridge with automatic bus collision prevention and adaptive polling

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/Node-22.12%2B%20%7C%2024-green.svg)](https://nodejs.org/)
[![codecov](https://codecov.io/gh/groupsky/ya-modbus/graph/badge.svg)](https://codecov.io/gh/groupsky/ya-modbus)

## Features

- **Automatic bus collision prevention** - Zero-config async-mutex per connection (RTU serial bus or TCP host and port)
- **Adaptive polling** - Different rates for dynamic vs static registers (60-80% traffic reduction)
- **Device discovery** - Auto-detect devices, baud rate, parity, and slave ID
- **Multi-register optimization** - Batch adjacent registers (70-90% fewer operations)
- **Monitoring** - Retained bridge and device status with the last error, poll stats, MQTT last-will
- **RTU & TCP support** - Serial (RS-485/RS-232) and network Modbus devices
- **Software emulator** - Test device drivers without physical hardware
- **Agent-friendly** - Comprehensive documentation, per-directory guides for AI assistants

## Quick Start

### Installation

```bash
npm install -g @ya-modbus/cli @ya-modbus/mqtt-bridge
```

Or run a tool without installing it. Each command has a short package name:

| Command                  | Runs                         |
| ------------------------ | ---------------------------- |
| `npx ya-modbus`          | `@ya-modbus/cli`             |
| `npx ya-modbus-bridge`   | `@ya-modbus/mqtt-bridge`     |
| `npx ya-modbus-emulator` | `@ya-modbus/emulator`        |
| `npx ya-modbus-profile`  | `@ya-modbus/device-profiler` |

### Basic Usage

```bash
# Start the MQTT bridge with a configuration file (package @ya-modbus/mqtt-bridge)
ya-modbus-bridge run --config config.json

# Find devices on a serial bus
ya-modbus discover --port /dev/ttyUSB0

# Read all data points from one device
ya-modbus read --driver @ya-modbus/driver-xymd1 --port /dev/ttyUSB0 --slave-id 1 --all
```

### Configuration Example

```json
{
  "mqtt": {
    "url": "mqtt://localhost:1883",
    "username": "user",
    "password": "pass"
  },
  "devices": [
    {
      "deviceId": "meter_1",
      "driver": "@ya-modbus/driver-sdm630",
      "connection": {
        "type": "rtu",
        "port": "/dev/ttyUSB0",
        "baudRate": 9600,
        "slaveId": 1
      },
      "polling": { "interval": 5000 }
    },
    {
      "deviceId": "inverter_1",
      "driver": "@ya-modbus/driver-sun2000",
      "connection": {
        "type": "tcp",
        "host": "192.168.1.100",
        "port": 502,
        "slaveId": 1
      },
      "polling": { "interval": 10000 }
    }
  ]
}
```

Install the driver packages that the file names, for example `npm install -g @ya-modbus/driver-sdm630 @ya-modbus/driver-sun2000`. Then check the file without starting the bridge: `ya-modbus-bridge check --config config.json`.

Every option: [Configuration File](packages/mqtt-bridge/README.md#configuration-file).

## Why ya-modbus?

### The Multi-Device Problem

Modbus RTU uses a shared serial bus. Reading from multiple devices simultaneously causes protocol violations:

```
Device 1: Read request →  [Bus collision!]  ← Device 2: Read request
Result: Timeouts, CRC errors, data corruption
```

**Common workaround** (manual delays):

```javascript
await device1.read()
await sleep(100) // Manual delay - error-prone!
await device2.read()
```

**Our solution** (automatic mutex):

```javascript
await device1.read() // Mutex acquired automatically
await device2.read() // Waits for mutex, then executes
// No manual delays, no collisions, no configuration needed
```

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    MQTT Interface                       │
│  Data publishing, writes, status                        │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│               Bridge Orchestrator                       │
│  Device lifecycle, polling coordination                 │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│          Adaptive Polling Engine                        │
│  Dynamic/static polling, multi-register optimization    │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│            Device Abstraction Layer                     │
│  Driver interface, register definitions, constraints    │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│         Mutex Layer (one per connection)                │
│  One request at a time per bus or TCP connection        │
└────────────────────────┬────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────┐
│              Transport Layer                            │
│  RTU (serial), TCP (network)                            │
└─────────────────────────────────────────────────────────┘
```

See [ARCHITECTURE.md](./docs/ARCHITECTURE.md) for details.

## Supported Devices

### Built-in Drivers

#### Energy Meters

- **SDM630** - Eastron 3-phase energy meter
- **DDS519MR** - Sinotimer single-phase energy meter
- **DDS024MR** - Sinotimer 3-phase energy meter
- **OR-WE-514** - ORNO single-phase energy meter
- **OR-WE-516** - ORNO 3-phase energy meter
- **OR-WE-526** - ORNO single-phase multi-tariff energy meter
- **SPM01R** - Bituo SPM01R FLEX single-phase energy meter
- **EX9EM** - NOARK energy meter

#### Solar Inverters

- **SUN2000** - Huawei solar inverter

#### HVAC

- **BAC002** - Climate controller
- **MICROSYST-SR04** - Microsyst SR04 solar heater controller
- **TF3** - Autonics temperature controller

#### Sensors

- **XYMD1** - Temperature and humidity sensor

#### Relay Modules

- **MOD-16RO** - Aspar module with 16 relay outputs

#### Digital Input Modules

- **MBSL32DI** - Module with 32 digital inputs ("Dio Smart")

There is no generic driver: each device needs a driver of its own. If yours is not in the list, you can [write a driver](./docs/DRIVER-DEVELOPMENT.md) or [ask for one](https://github.com/groupsky/ya-modbus/issues/new/choose).

### Third-Party Driver Ecosystem

Device drivers can be distributed as independent npm packages:

```bash
# Install bridge + third-party driver
npm install -g @ya-modbus/mqtt-bridge ya-modbus-driver-solar
```

Then name the driver package in the configuration:

```json
{
  "devices": [
    {
      "deviceId": "inverter_2",
      "driver": "ya-modbus-driver-solar",
      "device": "X1000",
      "connection": { "type": "tcp", "host": "192.168.1.100", "slaveId": 1 }
    }
  ]
}
```

`device` is optional. It selects the model when a driver supports several models. Without it, the driver uses its default model or detects the model.

**Naming conventions**:

- Monorepo packages: `@ya-modbus/driver-<name>` (e.g., `@ya-modbus/driver-ex9em`)
- Third-party packages: `ya-modbus-driver-<name>` or `@<scope>/ya-modbus-driver-<name>` for easy discovery
- `<name>` and `<scope>` use only lowercase letters, numbers and hyphens

**Want to create a driver?** See [docs/DRIVER-DEVELOPMENT.md](./docs/DRIVER-DEVELOPMENT.md)

**Driver developers get**:

- Standardized SDK with TypeScript types
- Test harness with emulator integration
- Device characterization tools (auto-discover capabilities)
- CLI for testing with real devices
- Independent release cycle

## Documentation

- **[Quick Start](#quick-start)** - Installation, configuration, first steps
- **[Architecture](./docs/ARCHITECTURE.md)** - System design, key decisions, data flow
- **[Driver Development](./docs/DRIVER-DEVELOPMENT.md)** - Creating third-party device drivers
- **[Contributing](./CONTRIBUTING.md)** - Development workflow, testing, code style
- **[AGENTS.md](./AGENTS.md)** - Quick guide for AI assistants and developers
- **[Package Docs](./packages/)** - Package APIs and interfaces, one README per package
- **[systemd Service](./packages/mqtt-bridge/systemd/INSTALL.md)** - Run the MQTT bridge as a Linux service
- **[CLI Troubleshooting](./packages/cli/README.md#troubleshooting)** - Serial port permissions, missing drivers, timeouts

## Development

### Prerequisites

- Node.js 22.12+ or 24 (see `.nvmrc`)
- npm 10+

### Setup

```bash
# Clone repository
git clone https://github.com/groupsky/ya-modbus.git
cd ya-modbus

# Install dependencies
npm install

# Build all packages
npm run build

# Run tests
npm test

# Start development mode
npm run dev
```

### Project Structure

```
packages/
├── mqtt-bridge/      # Bridge orchestration, MQTT publishing, polling
├── cli/              # Command-line tool (read, write, discover)
├── transport/        # RTU/TCP transport implementations
├── driver-types/     # TypeScript type definitions
├── driver-sdk/       # Runtime SDK for driver development
├── driver-loader/    # Dynamic driver loading
├── device-profiler/  # Device discovery and register scanning
├── emulator/         # Software Modbus device emulator for testing
└── driver-*/         # Device drivers (e.g., driver-ex9em, driver-xymd1)
```

## Monitoring

The bridge publishes the data of each device on `modbus/{deviceId}/data`, and a retained state on `modbus/{deviceId}/status` and `modbus/bridge/status`:

```bash
mosquitto_sub -v -t "modbus/#"
```

Every topic, with QoS, retain and full message examples: [MQTT Topics](packages/mqtt-bridge/README.md#mqtt-topics).

### Integration with Telegraf

```toml
# telegraf.conf
[[inputs.mqtt_consumer]]
  servers = ["tcp://localhost:1883"]
  topics = ["modbus/+/data"]
  data_format = "json"
  tag_keys = ["deviceId"]

[[outputs.influxdb_v2]]
  urls = ["http://localhost:8086"]
  token = "$INFLUX_TOKEN"
  organization = "my-org"
  bucket = "modbus"
```

## Performance

### RTU Performance (9600 baud)

| Scenario                        | Operations/cycle | Time/cycle | Improvement |
| ------------------------------- | ---------------- | ---------- | ----------- |
| Individual reads (10 registers) | 10 reads         | ~100ms     | Baseline    |
| Batched reads (10 registers)    | 1 read           | ~10ms      | **90%**     |
| Uniform polling (all registers) | Continuous       | -          | Baseline    |
| Adaptive polling (dynamic only) | Continuous       | -          | **60-80%**  |

### TCP Performance

- Devices on different TCP connections are polled in parallel
- Devices on the same host and port share one connection and take turns
- 100+ polls/second per device
- Limited by network bandwidth and CPU

## How this project is made

AI agents write most of the code, and other agents review it. A person decides what is built and released, and answers for it.

You may use AI tools for your contributions too: see [AI tools](./CONTRIBUTING.md#ai-tools).

## License

GPL-3.0-or-later - see [LICENSE](./LICENSE) for details

## Contributing

Contributions welcome! See [CONTRIBUTING.md](./CONTRIBUTING.md) for:

- Development workflow
- Testing guidelines
- Code style guidelines
- Pull request process

## Support

- **GitHub Issues**: [Bug reports, features, questions and ideas](https://github.com/groupsky/ya-modbus/issues)
- **Security**: [How to report a vulnerability in private](./SECURITY.md)
- **Documentation**: [Full docs](./docs/)

## Acknowledgments

- Inspired by [zigbee2mqtt](https://www.zigbee2mqtt.io/) architecture
- Uses [modbus-serial](https://github.com/yaacov/node-modbus-serial) for Modbus protocol implementation
- Uses [async-mutex](https://github.com/DirtyHairy/async-mutex) for per-connection locking

## Roadmap

See the [open issues](https://github.com/groupsky/ya-modbus/issues) for planned work.

Key upcoming features:

- Runtime configuration via MQTT: add, change and remove devices without a restart
- Web UI for configuration and monitoring
- Advanced device fingerprinting
- High-availability mode with failover
- Additional device drivers (community-driven)
