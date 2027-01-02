# MQTT Bridge Architecture

## Overview

The MQTT bridge orchestrates the following components:

1. **MQTT Client** - Connects to MQTT broker and manages subscriptions (`src/index.ts`)
2. **Device Manager** - Handles device lifecycle and driver loading (`src/device-manager.ts`, `src/driver-loader.ts`)
3. **Polling Scheduler** - Coordinates polling and writes across devices. Devices on one serial port, or on one TCP host and port, are polled and written one at a time, in turn (`src/polling-scheduler.ts`). With `connection.pollOrder: "fixed"` they take turns in config order (`src/fixed-poll-order.ts`)
4. **Adapter Selection** - Moves a device to another USB adapter while the bridge runs (`src/adapter-selection.ts`, `src/device-reconnect.ts`) and keeps the selection in `bridge-state.json` (`src/bridge-state.ts`). It can look for the adapter: it reads the device on each free adapter, on a connection of its own (`src/adapter-probe.ts`), also by itself with `port.probe: true` (`src/auto-probe.ts`)
5. **Transport Manager** - Manages Modbus connections (RTU/TCP) and shares one connection between the devices on a serial port or a TCP host and port, and closes it when the last device on it is removed (`TransportManager` in `@ya-modbus/transport`, used by `src/driver-loader.ts`)

## MQTT Topic Structure

### Configuration Topics

- `modbus/config/*` - Configuration commands (future)
- `modbus/config/devices/add` - Add new device (future)
- `modbus/config/devices/remove` - Remove device (future)
- `modbus/config/devices/{deviceId}/polling` - Update polling config (future)
- `modbus/config/devices/{deviceId}/enabled` - Enable/disable device (future)
- `modbus/config/bridge/reload` - Reload configuration (future)

### Data Topics

- `modbus/{deviceId}/data` - Device data publications (`src/index.ts`)
- `modbus/{deviceId}/status` - Device state changes (`src/index.ts`, see README.md, Device States)
- `modbus/{deviceId}/adapter` - USB adapter of a device with a USB identity in `connection.port`, or the candidates (`src/device-adapters.ts`, `src/usb-ports.ts`, see README.md, USB Identity of an Adapter)
- `modbus/{deviceId}/adapter/set` - Selects the USB adapter of the device (`src/adapter-commands.ts`, see README.md, Selecting an Adapter at Run Time)
- `modbus/{deviceId}/adapter/probe` - Looks for the USB adapter of the device (`src/adapter-commands.ts`, `src/adapter-probe.ts`, see README.md, Finding the Adapter of a Device)
- `modbus/{deviceId}/adapter/result` - Result of each adapter command
- `modbus/{deviceId}/set` - Data points to write, as a JSON object of data point IDs and values (`src/index.ts`, `src/device-writes.ts`, see README.md, Writing Data Points)
- `modbus/{deviceId}/set/result` - Result of each write message (`src/index.ts`)
- `modbus/{deviceId}/errors/*` - Device errors (future)
- `modbus/bridge/status/*` - Bridge health and status (future)

## Data Flow

The polling scheduler (`src/polling-scheduler.ts`) calls the driver's `readDataPoints(ids)` (`@ya-modbus/driver-types`). The driver returns an object with a key for each data point ID and its value, for example `{ "voltage": 230.5, "current": 10.2 }`. The scheduler adds the stored values of `static` points and leaves out points the device refused (`src/partial-read.ts`). The bridge publishes the object as the `data` field of a message on `modbus/{deviceId}/data`, unless the publish filter skips it (`src/publish-filter.ts`; see README.md, Data Messages).

## State Management

- Persistent state storage (JSON format with schema versioning) (future)
- Auto-save on changes, periodic saves, graceful shutdown (future)
- Recovery on startup with validation (future)

## Bridge Orchestration

The MQTT bridge acts as the central coordinator between Modbus devices and MQTT:

- Device lifecycle management (add, remove, enable/disable)
- Polling scheduler coordination
- State persistence and recovery (future)
- MQTT topic organization

## Current Implementation Status

### Phase 1 (Completed)

- MQTT connection management
- Topic publish/subscribe
- Device registry
- Basic device lifecycle (add/remove/list)

### Phase 2 (Completed)

- Driver integration (dynamic driver loading, devices from the config file)
- Polling coordination (interval and continuous mode, backoff after failed reads)
- Data and status publishing

### Phase 3 (Planned)

- State persistence
- MQTT configuration topics
- Bridge status publishing

See: ../../docs/ARCHITECTURE.md for complete system architecture
