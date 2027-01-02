# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.41.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.41.1...@ya-modbus/mqtt-bridge@0.41.2) (2026-12-29)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.41.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.41.0...@ya-modbus/mqtt-bridge@0.41.1) (2026-12-28)

### Bug Fixes

* **driver-autonics-tf3:** read the settings once and again after a write ([#1025](https://github.com/groupsky/ya-modbus/issues/1025)) ([283ee76](https://github.com/groupsky/ya-modbus/commit/283ee7687be1ffad16cf213047ab1efe3da9bb96)), closes [#1024](https://github.com/groupsky/ya-modbus/issues/1024)

# [0.41.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.40.0...@ya-modbus/mqtt-bridge@0.41.0) (2026-12-27)

### Features

* **mqtt-bridge:** find the USB adapter of a device with a read on each free adapter ([#1005](https://github.com/groupsky/ya-modbus/issues/1005)) ([c994605](https://github.com/groupsky/ya-modbus/commit/c9946053b34f8df9a2d9592c241ea0bde3e3d232))
* **mqtt-bridge:** look for the USB adapter of a device by itself with port.probe ([#1006](https://github.com/groupsky/ya-modbus/issues/1006)) ([f6e1cd9](https://github.com/groupsky/ya-modbus/commit/f6e1cd9efff9d7ba90044b2a397f5634ef0dff21)), closes [#534](https://github.com/groupsky/ya-modbus/issues/534)

# [0.40.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.11...@ya-modbus/mqtt-bridge@0.40.0) (2026-12-26)

### Bug Fixes

* **mqtt-bridge:** poll only new devices after a stop and a new start ([#996](https://github.com/groupsky/ya-modbus/issues/996)) ([fc39f14](https://github.com/groupsky/ya-modbus/commit/fc39f14c7bb7643547d3a7520ddfe698419505b3)), closes [#924](https://github.com/groupsky/ya-modbus/issues/924)
* **mqtt-bridge:** support mqtt 5.18.1 for bridge status subscriptions ([#998](https://github.com/groupsky/ya-modbus/issues/998)) ([312c5d8](https://github.com/groupsky/ya-modbus/commit/312c5d88a5b49666bf55e703d3ff8239ed9c5b92))

### Features

* **mqtt-bridge:** drop the unused stateDir option, delete it from your config file ([#989](https://github.com/groupsky/ya-modbus/issues/989)) ([5a4cbf8](https://github.com/groupsky/ya-modbus/commit/5a4cbf8e51feeb72019c809eced6ccfb30301c64)), closes [#968](https://github.com/groupsky/ya-modbus/issues/968)
* **mqtt-bridge:** find the serial adapter of a device by its USB identity ([#1001](https://github.com/groupsky/ya-modbus/issues/1001)) ([b64ceb7](https://github.com/groupsky/ya-modbus/commit/b64ceb7228b109d11902f51d0e69c3f5261636e5))
* **mqtt-bridge:** select the adapter of a device and keep it after a restart ([#1002](https://github.com/groupsky/ya-modbus/issues/1002)) ([a5949b3](https://github.com/groupsky/ya-modbus/commit/a5949b36819a9338acc17ab4bd43cdcd56e52746))
* **mqtt-bridge:** select the USB adapter of a device with an MQTT command ([#1003](https://github.com/groupsky/ya-modbus/issues/1003)) ([0c39bc9](https://github.com/groupsky/ya-modbus/commit/0c39bc9266832544f43e5b7b0040a2c3825907bb))
* **transport:** let the caller log errors of closing a connection ([#997](https://github.com/groupsky/ya-modbus/issues/997)) ([7aaa5fe](https://github.com/groupsky/ya-modbus/commit/7aaa5fea4b1bca7cc0183aa56eeac46a46816791)), closes [#941](https://github.com/groupsky/ya-modbus/issues/941)
* **transport:** open a serial port by its USB identity ([#1000](https://github.com/groupsky/ya-modbus/issues/1000)) ([72da44e](https://github.com/groupsky/ya-modbus/commit/72da44eea2fdef94110b4432a71d2fbb45457517))

## [0.39.11](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.10...@ya-modbus/mqtt-bridge@0.39.11) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.10](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.9...@ya-modbus/mqtt-bridge@0.39.10) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.9](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.8...@ya-modbus/mqtt-bridge@0.39.9) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.7...@ya-modbus/mqtt-bridge@0.39.8) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.6...@ya-modbus/mqtt-bridge@0.39.7) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.5...@ya-modbus/mqtt-bridge@0.39.6) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.4...@ya-modbus/mqtt-bridge@0.39.5) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.3...@ya-modbus/mqtt-bridge@0.39.4) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.2...@ya-modbus/mqtt-bridge@0.39.3) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.1...@ya-modbus/mqtt-bridge@0.39.2) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.39.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.39.0...@ya-modbus/mqtt-bridge@0.39.1) (2026-12-24)

### Bug Fixes

* leave the build info of tsc out of the npm packages ([#935](https://github.com/groupsky/ya-modbus/issues/935)) ([960cb4a](https://github.com/groupsky/ya-modbus/commit/960cb4a5a114a31b5216955a7d7c31a8e3078f0d)), closes [#714](https://github.com/groupsky/ya-modbus/issues/714)

# [0.39.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.38.2...@ya-modbus/mqtt-bridge@0.39.0) (2026-12-24)

### Features

* **mqtt-bridge:** accept a logger instead of writing to the console ([#942](https://github.com/groupsky/ya-modbus/issues/942)) ([f0033cd](https://github.com/groupsky/ya-modbus/commit/f0033cdaf842a88be2c0953b5288f5463e2991e8)), closes [#941](https://github.com/groupsky/ya-modbus/issues/941) [#813](https://github.com/groupsky/ya-modbus/issues/813)

## [0.38.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.38.1...@ya-modbus/mqtt-bridge@0.38.2) (2026-12-24)

### Bug Fixes

* **mqtt-bridge:** correct a late last-will of an old session ([#929](https://github.com/groupsky/ya-modbus/issues/929)) ([d7ca858](https://github.com/groupsky/ya-modbus/commit/d7ca85825d20fd0c8d1594fcce04a3f2a124f114)), closes [#889](https://github.com/groupsky/ya-modbus/issues/889)

## [0.38.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.38.0...@ya-modbus/mqtt-bridge@0.38.1) (2026-12-24)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.38.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.20...@ya-modbus/mqtt-bridge@0.38.0) (2026-12-23)

### Features

* **transport:** name the request in the retry logs of the bridge ([#927](https://github.com/groupsky/ya-modbus/issues/927)) ([1ca163b](https://github.com/groupsky/ya-modbus/commit/1ca163b7663cbbdc693a7c893b053f924df1872a)), closes [#839](https://github.com/groupsky/ya-modbus/issues/839)

## [0.37.20](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.19...@ya-modbus/mqtt-bridge@0.37.20) (2026-12-23)

### Bug Fixes

* **mqtt-bridge:** name the config file that is not valid JSON ([#926](https://github.com/groupsky/ya-modbus/issues/926)) ([e7a0ff2](https://github.com/groupsky/ya-modbus/commit/e7a0ff2ab32794594473ed68c12b7ff4ff9961fd)), closes [#806](https://github.com/groupsky/ya-modbus/issues/806)

## [0.37.19](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.18...@ya-modbus/mqtt-bridge@0.37.19) (2026-12-23)

### Bug Fixes

* **mqtt-bridge:** measure durations with a clock that is never set back ([#925](https://github.com/groupsky/ya-modbus/issues/925)) ([44a246f](https://github.com/groupsky/ya-modbus/commit/44a246f5bb357f36354f5aef94bad986004c14ce)), closes [#891](https://github.com/groupsky/ya-modbus/issues/891)

## [0.37.18](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.17...@ya-modbus/mqtt-bridge@0.37.18) (2026-12-23)

### Bug Fixes

* **mqtt-bridge:** stop in bounded time while the broker is away or silent ([#923](https://github.com/groupsky/ya-modbus/issues/923)) ([7ac9e98](https://github.com/groupsky/ya-modbus/commit/7ac9e98e14f0412c4d45ad6c6dc91028c5c4923c)), closes [#908](https://github.com/groupsky/ya-modbus/issues/908) [#890](https://github.com/groupsky/ya-modbus/issues/890)

## [0.37.17](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.16...@ya-modbus/mqtt-bridge@0.37.17) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.16](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.15...@ya-modbus/mqtt-bridge@0.37.16) (2026-12-23)

### Bug Fixes

* **transport:** reject requests in flight when their connection is closed ([#911](https://github.com/groupsky/ya-modbus/issues/911)) ([ba4edb5](https://github.com/groupsky/ya-modbus/commit/ba4edb55091651e132a05309c9b3dc54aa6eb0a6)), closes [#903](https://github.com/groupsky/ya-modbus/issues/903)

## [0.37.15](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.14...@ya-modbus/mqtt-bridge@0.37.15) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.14](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.13...@ya-modbus/mqtt-bridge@0.37.14) (2026-12-23)

### Bug Fixes

* **mqtt-bridge:** retry refused logins after a successful connection ([#906](https://github.com/groupsky/ya-modbus/issues/906)) ([555ae5d](https://github.com/groupsky/ya-modbus/commit/555ae5d85b5125d851bb97fda96cae0c0dbd0757)), closes [#888](https://github.com/groupsky/ya-modbus/issues/888)

## [0.37.13](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.12...@ya-modbus/mqtt-bridge@0.37.13) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.12](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.11...@ya-modbus/mqtt-bridge@0.37.12) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.11](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.10...@ya-modbus/mqtt-bridge@0.37.11) (2026-12-22)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.10](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.9...@ya-modbus/mqtt-bridge@0.37.10) (2026-12-22)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.9](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.8...@ya-modbus/mqtt-bridge@0.37.9) (2026-12-21)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.7...@ya-modbus/mqtt-bridge@0.37.8) (2026-12-14)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.6...@ya-modbus/mqtt-bridge@0.37.7) (2026-12-14)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.5...@ya-modbus/mqtt-bridge@0.37.6) (2026-12-08)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.4...@ya-modbus/mqtt-bridge@0.37.5) (2026-12-02)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.3...@ya-modbus/mqtt-bridge@0.37.4) (2026-12-01)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.2...@ya-modbus/mqtt-bridge@0.37.3) (2026-12-01)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.37.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.1...@ya-modbus/mqtt-bridge@0.37.2) (2026-12-01)

### Bug Fixes

- **emulator:** accept TCP port numbers from the CLI ([#832](https://github.com/groupsky/ya-modbus/issues/832)) ([b694d34](https://github.com/groupsky/ya-modbus/commit/b694d34a37fa536fae65d6f150b6b6c0fb97e30c)), closes [#772](https://github.com/groupsky/ya-modbus/issues/772)

## [0.37.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.37.0...@ya-modbus/mqtt-bridge@0.37.1) (2026-12-01)

### Bug Fixes

- **mqtt-bridge:** honor zero values for CLI options ([#830](https://github.com/groupsky/ya-modbus/issues/830)) ([89c0f62](https://github.com/groupsky/ya-modbus/commit/89c0f626ede427fbcfaaed62a65aa2b28d316376)), closes [#766](https://github.com/groupsky/ya-modbus/issues/766)

# [0.37.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.11...@ya-modbus/mqtt-bridge@0.37.0) (2026-12-01)

### Bug Fixes

- **release:** link breaking changelog entries to commits ([#827](https://github.com/groupsky/ya-modbus/issues/827)) ([7b6b698](https://github.com/groupsky/ya-modbus/commit/7b6b69860ec25f4a9b0a1c66754ee01f1f0923b6)), closes [#761](https://github.com/groupsky/ya-modbus/issues/761)

### Features

- **mqtt-bridge:** add the seven new drivers to the container image ([#816](https://github.com/groupsky/ya-modbus/issues/816)) ([d7069bc](https://github.com/groupsky/ya-modbus/commit/d7069bcb793d54d55250ecbcd29229476b3c9840))

## [0.36.11](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.10...@ya-modbus/mqtt-bridge@0.36.11) (2026-11-28)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.36.10](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.9...@ya-modbus/mqtt-bridge@0.36.10) (2026-11-16)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.36.9](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.8...@ya-modbus/mqtt-bridge@0.36.9) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.36.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.7...@ya-modbus/mqtt-bridge@0.36.8) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.36.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.6...@ya-modbus/mqtt-bridge@0.36.7) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.36.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.5...@ya-modbus/mqtt-bridge@0.36.6) (2026-11-11)

### Bug Fixes

- **mqtt-bridge:** warn when a device ID "bridge" clashes with the bridge status topic ([#768](https://github.com/groupsky/ya-modbus/issues/768)) ([1091bca](https://github.com/groupsky/ya-modbus/commit/1091bca61f5bc9ddedbf7b4b3bcc17a7006ce779)), closes [#725](https://github.com/groupsky/ya-modbus/issues/725)

## [0.36.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.4...@ya-modbus/mqtt-bridge@0.36.5) (2026-11-11)

### Bug Fixes

- **mqtt-bridge:** polling and publish config errors say the allowed values ([#767](https://github.com/groupsky/ya-modbus/issues/767)) ([0122a85](https://github.com/groupsky/ya-modbus/commit/0122a859f325b245131a91766be25220d9e3bb5f)), closes [#731](https://github.com/groupsky/ya-modbus/issues/731) [#731](https://github.com/groupsky/ya-modbus/issues/731)

## [0.36.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.3...@ya-modbus/mqtt-bridge@0.36.4) (2026-11-11)

### Bug Fixes

- **mqtt-bridge:** config errors name the bad field ([#730](https://github.com/groupsky/ya-modbus/issues/730)) ([16ebe95](https://github.com/groupsky/ya-modbus/commit/16ebe95b7e148f62ce1db7cccddfc11be7a63258)), closes [#611](https://github.com/groupsky/ya-modbus/issues/611) [#611](https://github.com/groupsky/ya-modbus/issues/611) [#611](https://github.com/groupsky/ya-modbus/issues/611)

## [0.36.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.2...@ya-modbus/mqtt-bridge@0.36.3) (2026-11-11)

### Bug Fixes

- **mqtt-bridge:** reject non-number values for number CLI flags ([#765](https://github.com/groupsky/ya-modbus/issues/765)) ([6ddebdb](https://github.com/groupsky/ya-modbus/commit/6ddebdb4ceaa47c809a38dc83b75395e0e61d661)), closes [#727](https://github.com/groupsky/ya-modbus/issues/727)

## [0.36.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.1...@ya-modbus/mqtt-bridge@0.36.2) (2026-11-10)

### Bug Fixes

- **transport:** a port that cannot be opened prints 'Error:' once ([#763](https://github.com/groupsky/ya-modbus/issues/763)) ([c9468c9](https://github.com/groupsky/ya-modbus/commit/c9468c955a7fac62d3751b759f592b0682ffa11c)), closes [#748](https://github.com/groupsky/ya-modbus/issues/748)

## [0.36.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.36.0...@ya-modbus/mqtt-bridge@0.36.1) (2026-11-10)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.36.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.35.3...@ya-modbus/mqtt-bridge@0.36.0) (2026-11-10)

### Features

- **mqtt-bridge:** add polling.retryDelay, make interval optional in continuous mode ([#729](https://github.com/groupsky/ya-modbus/issues/729)) ([f822ba3](https://github.com/groupsky/ya-modbus/commit/f822ba3867026ede6a6b29330112ee287e0719a3)), closes [#616](https://github.com/groupsky/ya-modbus/issues/616) [#616](https://github.com/groupsky/ya-modbus/issues/616) [#616](https://github.com/groupsky/ya-modbus/issues/616)

## [0.35.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.35.2...@ya-modbus/mqtt-bridge@0.35.3) (2026-11-09)

### Bug Fixes

- **mqtt-bridge:** release the transport of a device removed while its driver loads ([#760](https://github.com/groupsky/ya-modbus/issues/760)) ([4cdbf39](https://github.com/groupsky/ya-modbus/commit/4cdbf3927da360f5e8437a9d642b90026eac5e4d)), closes [#594](https://github.com/groupsky/ya-modbus/issues/594)

## [0.35.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.35.1...@ya-modbus/mqtt-bridge@0.35.2) (2026-11-09)

### Bug Fixes

- declare and stop publishing the imports of test helpers ([#750](https://github.com/groupsky/ya-modbus/issues/750)) ([b3dde85](https://github.com/groupsky/ya-modbus/commit/b3dde850f3ba872e761021ccc82ff2ba4cc379c2)), closes [#597](https://github.com/groupsky/ya-modbus/issues/597) [#597](https://github.com/groupsky/ya-modbus/issues/597)

## [0.35.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.35.0...@ya-modbus/mqtt-bridge@0.35.1) (2026-11-08)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.35.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.34.0...@ya-modbus/mqtt-bridge@0.35.0) (2026-11-05)

### Features

- **mqtt-bridge:** allow nested topic prefixes such as home/modbus ([#739](https://github.com/groupsky/ya-modbus/issues/739)) ([a321581](https://github.com/groupsky/ya-modbus/commit/a32158160070272b0ee69d20278f4ecb83ccc09d)), closes [#620](https://github.com/groupsky/ya-modbus/issues/620)

# [0.34.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.33.0...@ya-modbus/mqtt-bridge@0.34.0) (2026-11-05)

### Features

- **mqtt-bridge:** device key in the device config for multi-device drivers ([#738](https://github.com/groupsky/ya-modbus/issues/738)) ([d96eb34](https://github.com/groupsky/ya-modbus/commit/d96eb342b8c2d704ea7502bc31c8d336330b25ab)), closes [#625](https://github.com/groupsky/ya-modbus/issues/625)

# [0.33.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.32.0...@ya-modbus/mqtt-bridge@0.33.0) (2026-11-04)

### Features

- set request attempts and retry delay from the CLI and the bridge config ([#736](https://github.com/groupsky/ya-modbus/issues/736)) ([42963d0](https://github.com/groupsky/ya-modbus/commit/42963d0ea295a073bb731f08ad0d436c6c3616bf)), closes [#624](https://github.com/groupsky/ya-modbus/issues/624)

# [0.32.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.31.0...@ya-modbus/mqtt-bridge@0.32.0) (2026-11-04)

### Features

- **mqtt-bridge:** accept short driver names such as xymd1 ([#735](https://github.com/groupsky/ya-modbus/issues/735)) ([7b4fbe6](https://github.com/groupsky/ya-modbus/commit/7b4fbe695b9fdc731ec988c6a5c0284b0053ecf9)), closes [#610](https://github.com/groupsky/ya-modbus/issues/610)

# [0.31.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.30.1...@ya-modbus/mqtt-bridge@0.31.0) (2026-11-04)

### Features

- **mqtt-bridge:** add a check command for config files ([#733](https://github.com/groupsky/ya-modbus/issues/733)) ([884be67](https://github.com/groupsky/ya-modbus/commit/884be677c93eece3dbdae7e1ab184738f499d3af)), closes [#613](https://github.com/groupsky/ya-modbus/issues/613)

## [0.30.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.30.0...@ya-modbus/mqtt-bridge@0.30.1) (2026-11-04)

### Bug Fixes

- **mqtt-bridge:** say clearly that stateDir is not used yet ([#732](https://github.com/groupsky/ya-modbus/issues/732)) ([2054b11](https://github.com/groupsky/ya-modbus/commit/2054b11dabcead89a7fc0f34dc6299d227f15a41)), closes [#621](https://github.com/groupsky/ya-modbus/issues/621)

# [0.30.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.29.0...@ya-modbus/mqtt-bridge@0.30.0) (2026-11-03)

### Features

- **mqtt-bridge:** add the read duration to data messages ([#728](https://github.com/groupsky/ya-modbus/issues/728)) ([72299b6](https://github.com/groupsky/ya-modbus/commit/72299b6f85bbb8452e9dc4427a51d5b739770ca7)), closes [#617](https://github.com/groupsky/ya-modbus/issues/617)

# [0.29.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.28.0...@ya-modbus/mqtt-bridge@0.29.0) (2026-11-03)

### Features

- **mqtt-bridge:** publish per-device poll statistics ([#726](https://github.com/groupsky/ya-modbus/issues/726)) ([31debd9](https://github.com/groupsky/ya-modbus/commit/31debd9b96191e041a1721f44cafeae067251231)), closes [#619](https://github.com/groupsky/ya-modbus/issues/619)

# [0.28.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.27.0...@ya-modbus/mqtt-bridge@0.28.0) (2026-11-03)

### Features

- **mqtt-bridge:** retained availability for the bridge and each device, with a last-will ([#724](https://github.com/groupsky/ya-modbus/issues/724)) ([171574f](https://github.com/groupsky/ya-modbus/commit/171574f676e6b0b470f1d4e8ef4e278af2488973)), closes [#618](https://github.com/groupsky/ya-modbus/issues/618)

# [0.27.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.26.0...@ya-modbus/mqtt-bridge@0.27.0) (2026-11-03)

### Features

- **mqtt-bridge:** opt-in fixed poll order for the devices on one line ([#722](https://github.com/groupsky/ya-modbus/issues/722)) ([4aec395](https://github.com/groupsky/ya-modbus/commit/4aec3957ee6f75419e45489f0de4e9ddaa4a9d24)), closes [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682) [#682](https://github.com/groupsky/ya-modbus/issues/682)

# [0.26.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.25.0...@ya-modbus/mqtt-bridge@0.26.0) (2026-11-03)

### Features

- **mqtt-bridge:** publish data points read fine when one block fails ([#720](https://github.com/groupsky/ya-modbus/issues/720)) ([fcdc964](https://github.com/groupsky/ya-modbus/commit/fcdc964225f26e38415c750b85c17afcfb8290ea)), closes [#604](https://github.com/groupsky/ya-modbus/issues/604)

# [0.25.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.24.2...@ya-modbus/mqtt-bridge@0.25.0) (2026-11-02)

### Features

- **mqtt-bridge:** publish only on change, with a heartbeat ([#703](https://github.com/groupsky/ya-modbus/issues/703)) ([4b48d08](https://github.com/groupsky/ya-modbus/commit/4b48d08063b0fb3342eb8464036fdb65c5425223)), closes [#695](https://github.com/groupsky/ya-modbus/issues/695)

## [0.24.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.24.1...@ya-modbus/mqtt-bridge@0.24.2) (2026-11-02)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.24.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.24.0...@ya-modbus/mqtt-bridge@0.24.1) (2026-10-27)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.24.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.23.1...@ya-modbus/mqtt-bridge@0.24.0) (2026-10-21)

### Features

- **mqtt-bridge:** write data points from MQTT, then read the device ([#676](https://github.com/groupsky/ya-modbus/issues/676)) ([eec51fb](https://github.com/groupsky/ya-modbus/commit/eec51fb50d35d78d2f85602d5240c3e442e2afd7)), closes [#675](https://github.com/groupsky/ya-modbus/issues/675)

## [0.23.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.23.0...@ya-modbus/mqtt-bridge@0.23.1) (2026-10-20)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.23.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.22.0...@ya-modbus/mqtt-bridge@0.23.0) (2026-10-18)

### Features

- **mqtt-bridge:** add the DDS519MR and OR-WE-514 drivers to the container image ([#659](https://github.com/groupsky/ya-modbus/issues/659)) ([d9f6e6f](https://github.com/groupsky/ya-modbus/commit/d9f6e6f7a45e2d1c4c6e7d48ff83d347a9de041d)), closes [#651](https://github.com/groupsky/ya-modbus/issues/651) [#652](https://github.com/groupsky/ya-modbus/issues/652)

# [0.22.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.21.0...@ya-modbus/mqtt-bridge@0.22.0) (2026-10-15)

### Features

- **mqtt-bridge:** poll a device that keeps failing less often ([#656](https://github.com/groupsky/ya-modbus/issues/656)) ([ba879dc](https://github.com/groupsky/ya-modbus/commit/ba879dcce3f16a6b2d648f88d660311fab8ee3fe)), closes [#650](https://github.com/groupsky/ya-modbus/issues/650)

# [0.21.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.20.0...@ya-modbus/mqtt-bridge@0.21.0) (2026-10-15)

### Features

- **mqtt-bridge:** pause between devices on one serial port and poll them in turn ([#657](https://github.com/groupsky/ya-modbus/issues/657)) ([52725e6](https://github.com/groupsky/ya-modbus/commit/52725e61a9860bf118162c3b1faba0ef9a9c8db6)), closes [#655](https://github.com/groupsky/ya-modbus/issues/655)

# [0.20.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.19.0...@ya-modbus/mqtt-bridge@0.20.0) (2026-10-15)

### Features

- **mqtt-bridge:** add Dockerfile and publish a container image on release ([#649](https://github.com/groupsky/ya-modbus/issues/649)) ([aef9b65](https://github.com/groupsky/ya-modbus/commit/aef9b65ebcf30f4378e23d502a9af0730259cf8a)), closes [#623](https://github.com/groupsky/ya-modbus/issues/623)

# [0.19.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.18.4...@ya-modbus/mqtt-bridge@0.19.0) (2026-10-15)

### Features

- **transport:** name port, slave, function and registers in request errors ([#648](https://github.com/groupsky/ya-modbus/issues/648)) ([48f185c](https://github.com/groupsky/ya-modbus/commit/48f185c0ab2a149f8611055882a101713f0be707)), closes [#605](https://github.com/groupsky/ya-modbus/issues/605)

## [0.18.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.18.3...@ya-modbus/mqtt-bridge@0.18.4) (2026-10-15)

### Bug Fixes

- **mqtt-bridge:** log one line per failed poll and log recovery ([#647](https://github.com/groupsky/ya-modbus/issues/647)) ([661a5c7](https://github.com/groupsky/ya-modbus/commit/661a5c7b8ccdb8b815fe6b0035391b4e33fb18de)), closes [#607](https://github.com/groupsky/ya-modbus/issues/607)

## [0.18.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.18.2...@ya-modbus/mqtt-bridge@0.18.3) (2026-10-15)

### Bug Fixes

- **mqtt-bridge:** print success after devices load and name the failing device ([#646](https://github.com/groupsky/ya-modbus/issues/646)) ([f5361a6](https://github.com/groupsky/ya-modbus/commit/f5361a67d10b6902378449e67a468367115ed3d3)), closes [#637](https://github.com/groupsky/ya-modbus/issues/637)

## [0.18.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.18.1...@ya-modbus/mqtt-bridge@0.18.2) (2026-10-15)

### Bug Fixes

- **deps:** require Node.js 22.12.0, the first version that can require() ESM ([#643](https://github.com/groupsky/ya-modbus/issues/643)) ([d3b0e4e](https://github.com/groupsky/ya-modbus/commit/d3b0e4e5137dda244d2e7fce47033992a6ef24d3)), closes [#641](https://github.com/groupsky/ya-modbus/issues/641)

## [0.18.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.18.0...@ya-modbus/mqtt-bridge@0.18.1) (2026-10-14)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.18.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.17.1...@ya-modbus/mqtt-bridge@0.18.0) (2026-10-14)

### Bug Fixes

- **mqtt-bridge:** reject unknown keys in the config file ([#639](https://github.com/groupsky/ya-modbus/issues/639)) ([b1511eb](https://github.com/groupsky/ya-modbus/commit/b1511eb6ad973acdf96dfb085a8201961fe86e95)), closes [#612](https://github.com/groupsky/ya-modbus/issues/612)

### BREAKING CHANGES

- **mqtt-bridge:** in mqtt-bridge, a config with an unknown or misspelled key now fails at startup, and addDevice() rejects such a device config. Remove the key or fix its spelling.

## [0.17.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.17.0...@ya-modbus/mqtt-bridge@0.17.1) (2026-10-14)

### Bug Fixes

- exclude Node.js 26.4+ in engines and warn about it for serial devices ([#636](https://github.com/groupsky/ya-modbus/issues/636)) ([8c46664](https://github.com/groupsky/ya-modbus/commit/8c46664bdffd90181e6dad4fb6a7fc31ef9fdcc0)), closes [#622](https://github.com/groupsky/ya-modbus/issues/622)

# [0.17.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.16.0...@ya-modbus/mqtt-bridge@0.17.0) (2026-10-14)

### Bug Fixes

- **mqtt-bridge:** use the driver's default serial settings and reject unsupported ones ([#627](https://github.com/groupsky/ya-modbus/issues/627)) ([334a908](https://github.com/groupsky/ya-modbus/commit/334a9081cc4fbd85a0efced82d4e632eb2c7a524)), closes [#609](https://github.com/groupsky/ya-modbus/issues/609)

### BREAKING CHANGES

- **mqtt-bridge:** in mqtt-bridge, a device config without parity used to get "none" and now gets the driver default. Set "parity": "none" to keep the old behavior. A serial setting the driver does not support now stops startup.

# [0.16.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.15.3...@ya-modbus/mqtt-bridge@0.16.0) (2026-10-14)

### Bug Fixes

- **mqtt-bridge:** poll only dynamic data points, read static ones once ([#602](https://github.com/groupsky/ya-modbus/issues/602)) ([a4dc72e](https://github.com/groupsky/ya-modbus/commit/a4dc72e07fa184c2c63d6ba05451d081632005a7)), closes [#599](https://github.com/groupsky/ya-modbus/issues/599)

### Features

- add unscoped npx wrapper packages ([#536](https://github.com/groupsky/ya-modbus/issues/536)) ([ab299d0](https://github.com/groupsky/ya-modbus/commit/ab299d0f36d9288c1c124f1cf8993d4e27101494)), closes [#153](https://github.com/groupsky/ya-modbus/issues/153)

## [0.15.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.15.2...@ya-modbus/mqtt-bridge@0.15.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.15.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.15.1...@ya-modbus/mqtt-bridge@0.15.2) (2026-10-12)

### Bug Fixes

- declare tslib for packages whose builds import it ([#595](https://github.com/groupsky/ya-modbus/issues/595)) ([3de61d4](https://github.com/groupsky/ya-modbus/commit/3de61d4059f3263f20cf443cfa418f7d6998012d)), closes [#564](https://github.com/groupsky/ya-modbus/issues/564)

## [0.15.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.15.0...@ya-modbus/mqtt-bridge@0.15.1) (2026-10-12)

### Bug Fixes

- **transport:** close a pooled connection when its last device is removed ([#593](https://github.com/groupsky/ya-modbus/issues/593)) ([cd58d95](https://github.com/groupsky/ya-modbus/commit/cd58d95450cebaf2c2958d5d8585fee81190a7cf)), closes [#534](https://github.com/groupsky/ya-modbus/issues/534) [#534](https://github.com/groupsky/ya-modbus/issues/534)

# [0.15.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.14.4...@ya-modbus/mqtt-bridge@0.15.0) (2026-10-12)

### Features

- **transport:** let the mqtt-bridge start when a serial adapter is missing ([#587](https://github.com/groupsky/ya-modbus/issues/587)) ([38a2c9b](https://github.com/groupsky/ya-modbus/commit/38a2c9b4dc07b987c474afec995f6bc0a67ed20f)), closes [#549](https://github.com/groupsky/ya-modbus/issues/549) [#568](https://github.com/groupsky/ya-modbus/issues/568)

## [0.14.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.14.3...@ya-modbus/mqtt-bridge@0.14.4) (2026-10-12)

### Bug Fixes

- **transport:** time out TCP connects that get no answer ([#588](https://github.com/groupsky/ya-modbus/issues/588)) ([2eeaf08](https://github.com/groupsky/ya-modbus/commit/2eeaf08e1c04c17953591bb3000a63339823bffc)), closes [#569](https://github.com/groupsky/ya-modbus/issues/569)

## [0.14.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.14.2...@ya-modbus/mqtt-bridge@0.14.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.14.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.14.1...@ya-modbus/mqtt-bridge@0.14.2) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.14.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.14.0...@ya-modbus/mqtt-bridge@0.14.1) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.14.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.13.1...@ya-modbus/mqtt-bridge@0.14.0) (2026-10-12)

### Features

- **driver-loader:** allow scoped third-party driver packages ([#573](https://github.com/groupsky/ya-modbus/issues/573)) ([63b2b83](https://github.com/groupsky/ya-modbus/commit/63b2b833dbb0b5198e8df7135f419793e32d95c3)), closes [#565](https://github.com/groupsky/ya-modbus/issues/565)

## [0.13.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.13.0...@ya-modbus/mqtt-bridge@0.13.1) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.13.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.12.4...@ya-modbus/mqtt-bridge@0.13.0) (2026-10-12)

### Features

- **transport:** survive a lost serial port and reopen it after a backoff ([#549](https://github.com/groupsky/ya-modbus/issues/549)) ([b5b3e34](https://github.com/groupsky/ya-modbus/commit/b5b3e34e3f219b6600cd975f98680adebafe3093)), closes [#517](https://github.com/groupsky/ya-modbus/issues/517)

## [0.12.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.12.3...@ya-modbus/mqtt-bridge@0.12.4) (2026-10-12)

### Bug Fixes

- **mqtt-bridge:** cap durations in device config at 24 hours ([#550](https://github.com/groupsky/ya-modbus/issues/550)) ([c516346](https://github.com/groupsky/ya-modbus/commit/c516346d6f22d80084897fa93a99bced31dddbaa)), closes [#518](https://github.com/groupsky/ya-modbus/issues/518)
- **mqtt-bridge:** stop the bridge when a device fails to load and cap reconnectPeriod ([#557](https://github.com/groupsky/ya-modbus/issues/557)) ([89d120b](https://github.com/groupsky/ya-modbus/commit/89d120b0e36f2ccb90c12bfe9d95719c947efefc)), closes [#342](https://github.com/groupsky/ya-modbus/issues/342) [#344](https://github.com/groupsky/ya-modbus/issues/344) [#518](https://github.com/groupsky/ya-modbus/issues/518)

## [0.12.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.12.2...@ya-modbus/mqtt-bridge@0.12.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.12.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.12.1...@ya-modbus/mqtt-bridge@0.12.2) (2026-10-12)

### Bug Fixes

- **mqtt-bridge:** keep one poll chain per device ([#540](https://github.com/groupsky/ya-modbus/issues/540)) ([b016779](https://github.com/groupsky/ya-modbus/commit/b016779553c277b36eaf3063429a50640f7a607e)), closes [#519](https://github.com/groupsky/ya-modbus/issues/519) [#519](https://github.com/groupsky/ya-modbus/issues/519)

## [0.12.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.12.0...@ya-modbus/mqtt-bridge@0.12.1) (2026-10-12)

### Bug Fixes

- **cli:** read CLI versions from package.json in ESM and CJS builds ([#539](https://github.com/groupsky/ya-modbus/issues/539)) ([f3275f3](https://github.com/groupsky/ya-modbus/commit/f3275f3ab3c0f4019304ca7abb0f0fdecc6faf11)), closes [#256](https://github.com/groupsky/ya-modbus/issues/256)

# [0.12.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.11.0...@ya-modbus/mqtt-bridge@0.12.0) (2026-10-12)

### Features

- **mqtt-bridge:** set device state to error after repeated failed reads ([#537](https://github.com/groupsky/ya-modbus/issues/537)) ([8a9302d](https://github.com/groupsky/ya-modbus/commit/8a9302df76a1c201da277aee6c99e93946d0aa88)), closes [#95](https://github.com/groupsky/ya-modbus/issues/95) [#94](https://github.com/groupsky/ya-modbus/issues/94) [#95](https://github.com/groupsky/ya-modbus/issues/95) [#101](https://github.com/groupsky/ya-modbus/issues/101)

# [0.11.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.6...@ya-modbus/mqtt-bridge@0.11.0) (2026-10-12)

- feat!: drop Node.js 20 support (#516) ([70002ab](https://github.com/groupsky/ya-modbus/commit/70002ab28155432e0984c67a70d1469fc5be7cb3)), closes [#516](https://github.com/groupsky/ya-modbus/issues/516)

### BREAKING CHANGES

- Node.js 20 is no longer supported. Use Node.js 22 or 24.

## [0.10.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.5...@ya-modbus/mqtt-bridge@0.10.6) (2026-10-12)

### Performance Improvements

- **mqtt-bridge:** compute data point ids once per device when polling ([#515](https://github.com/groupsky/ya-modbus/issues/515)) ([0484171](https://github.com/groupsky/ya-modbus/commit/0484171b89d336d6a2cf0bc5ee1f7e507ef04c03)), closes [#97](https://github.com/groupsky/ya-modbus/issues/97)

## [0.10.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.4...@ya-modbus/mqtt-bridge@0.10.5) (2026-10-12)

### Bug Fixes

- **mqtt-bridge:** harden the polling scheduler ([#514](https://github.com/groupsky/ya-modbus/issues/514)) ([58a009c](https://github.com/groupsky/ya-modbus/commit/58a009c607b1d65f971ea209d00317bfd0b13bf9)), closes [#99](https://github.com/groupsky/ya-modbus/issues/99)

## [0.10.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.3...@ya-modbus/mqtt-bridge@0.10.4) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.10.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.2...@ya-modbus/mqtt-bridge@0.10.3) (2026-10-12)

### Bug Fixes

- **mqtt-bridge:** exit cleanly on --help and --version ([#506](https://github.com/groupsky/ya-modbus/issues/506)) ([5d363f5](https://github.com/groupsky/ya-modbus/commit/5d363f5bccff05718639b2cfef36437db6907ce1)), closes [#362](https://github.com/groupsky/ya-modbus/issues/362)

## [0.10.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.1...@ya-modbus/mqtt-bridge@0.10.2) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.10.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.10.0...@ya-modbus/mqtt-bridge@0.10.1) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.10.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.9.0...@ya-modbus/mqtt-bridge@0.10.0) (2026-10-12)

### Features

- **mqtt-bridge:** add systemd service configuration for production deployments ([#157](https://github.com/groupsky/ya-modbus/issues/157)) ([a223425](https://github.com/groupsky/ya-modbus/commit/a223425290df22e195891d742b2bd32dc6264cbb))

# [0.9.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.8.3...@ya-modbus/mqtt-bridge@0.9.0) (2026-10-12)

### Features

- **mqtt-bridge:** add continuous polling mode ([#383](https://github.com/groupsky/ya-modbus/issues/383)) ([4b8f84c](https://github.com/groupsky/ya-modbus/commit/4b8f84cdfc8032b32b19b9227eb756c31ecb2be3))

## [0.8.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.8.2...@ya-modbus/mqtt-bridge@0.8.3) (2026-02-11)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

## [0.8.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.8.1...@ya-modbus/mqtt-bridge@0.8.2) (2026-02-11)

### Bug Fixes

- **build:** set executable permissions on CLI bin files ([#359](https://github.com/groupsky/ya-modbus/issues/359)) ([f8111af](https://github.com/groupsky/ya-modbus/commit/f8111af3a00a4ae5bd1fd01df2b89a9ac7c8c6a9)), closes [#37583](https://github.com/groupsky/ya-modbus/issues/37583) [#16257](https://github.com/groupsky/ya-modbus/issues/16257) [#26060](https://github.com/groupsky/ya-modbus/issues/26060) [#360](https://github.com/groupsky/ya-modbus/issues/360) [#361](https://github.com/groupsky/ya-modbus/issues/361)

## [0.8.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.8.0...@ya-modbus/mqtt-bridge@0.8.1) (2026-02-08)

### Bug Fixes

- **mqtt-bridge:** load devices from config and fix type safety ([#352](https://github.com/groupsky/ya-modbus/issues/352)) ([8e2b4a4](https://github.com/groupsky/ya-modbus/commit/8e2b4a4ad662ba0a723036c03060a33fa7946b57)), closes [#347](https://github.com/groupsky/ya-modbus/issues/347) [#348](https://github.com/groupsky/ya-modbus/issues/348)

# [0.8.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.7.1...@ya-modbus/mqtt-bridge@0.8.0) (2026-02-08)

### Features

- **mqtt-bridge:** add device loading from config ([#341](https://github.com/groupsky/ya-modbus/issues/341)) ([28e800e](https://github.com/groupsky/ya-modbus/commit/28e800e414232d0dc2a01970ec1e72213fed14e1)), closes [#337](https://github.com/groupsky/ya-modbus/issues/337)

## [0.7.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.7.0...@ya-modbus/mqtt-bridge@0.7.1) (2026-02-06)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# [0.7.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.6.0...@ya-modbus/mqtt-bridge@0.7.0) (2026-01-11)

### Features

- **build:** add dual CommonJS/ESM package support ([#187](https://github.com/groupsky/ya-modbus/issues/187)) ([3d78130](https://github.com/groupsky/ya-modbus/commit/3d781304d42edba335cdc320ba25275f3b4ea6c9))

# 0.6.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([e4ba4fd](https://github.com/groupsky/ya-modbus/commit/e4ba4fdc61c8695c3ab0b9504ef340d19861c599)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **mqtt-bridge:** resolve race conditions in device operations ([#116](https://github.com/groupsky/ya-modbus/issues/116)) ([cafbde4](https://github.com/groupsky/ya-modbus/commit/cafbde4d8412714c80db4e27b33f8e208ed2888c)), closes [#96](https://github.com/groupsky/ya-modbus/issues/96)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([aa2be6a](https://github.com/groupsky/ya-modbus/commit/aa2be6ae998f4443774b43507e7991601ec3068a))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([60ea209](https://github.com/groupsky/ya-modbus/commit/60ea2091cbb350b0f474dc45d3ab33177b050764))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([228ae2b](https://github.com/groupsky/ya-modbus/commit/228ae2b4da0c433e475825d068202efd3f0d3a5a)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Code Refactoring

- **mqtt-bridge:** remove duplicate consecutiveFailures tracking ([#127](https://github.com/groupsky/ya-modbus/issues/127)) ([c6288eb](https://github.com/groupsky/ya-modbus/commit/c6288eb1016aaa8d3cb9f0e4e19585167fbdbde4)), closes [#93](https://github.com/groupsky/ya-modbus/issues/93)

### Features

- **mqtt-bridge:** add MQTT bridge package with CLI ([#86](https://github.com/groupsky/ya-modbus/issues/86)) ([acc03a0](https://github.com/groupsky/ya-modbus/commit/acc03a09277b4a16c799234b6319a13d1db18d8e))
- **mqtt-bridge:** Phase 2 - Driver Integration ([#90](https://github.com/groupsky/ya-modbus/issues/90)) ([ae647b2](https://github.com/groupsky/ya-modbus/commit/ae647b2c3a3eb6f8278bbb2731465f9cece64d82)), closes [#87](https://github.com/groupsky/ya-modbus/issues/87)
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([3db7542](https://github.com/groupsky/ya-modbus/commit/3db7542ddbb7bb150b4deab50d5c96e5d668c852))
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([aea6946](https://github.com/groupsky/ya-modbus/commit/aea6946b40f502ff630c7a0ec599088899c30a90)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)
- **transport:** implement TransportManager with mutex serialization ([#125](https://github.com/groupsky/ya-modbus/issues/125)) ([012a9e0](https://github.com/groupsky/ya-modbus/commit/012a9e06ad37f7dc07ff2903948ec1454fe3392e)), closes [#126](https://github.com/groupsky/ya-modbus/issues/126)

### Reverts

- Revert "chore(release): publish packages" ([a6d080d](https://github.com/groupsky/ya-modbus/commit/a6d080deeacf306f4911b6d78eab05dac8bfa7a7))

### BREAKING CHANGES

- **mqtt-bridge:** - ErrorCallback signature changed from (deviceId, error) => number to
  (deviceId, error, failureCount) => void

Testing:

- Added TDD regression tests for both bugs
- All 272 tests passing with 97.77% coverage
- Defensive error handling for callback exceptions

## [0.5.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/mqtt-bridge@0.5.0...@ya-modbus/mqtt-bridge@0.5.1) (2026-01-04)

**Note:** Version bump only for package @ya-modbus/mqtt-bridge

# 0.5.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([d3e027b](https://github.com/groupsky/ya-modbus/commit/d3e027bc75822d970f63733c4d069508a020122a)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **mqtt-bridge:** resolve race conditions in device operations ([#116](https://github.com/groupsky/ya-modbus/issues/116)) ([d18aa74](https://github.com/groupsky/ya-modbus/commit/d18aa7443bd4634ef5027a025679f17dd850825a)), closes [#96](https://github.com/groupsky/ya-modbus/issues/96)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([98d6fd6](https://github.com/groupsky/ya-modbus/commit/98d6fd666322fb647390d851c43ba0cd8a02486d))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([8cbd4ba](https://github.com/groupsky/ya-modbus/commit/8cbd4baf9c140c8ef10080947ddd566014f32c77))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([ba85dd9](https://github.com/groupsky/ya-modbus/commit/ba85dd9518f85705bc3f87349b097f004a0e90a1)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Code Refactoring

- **mqtt-bridge:** remove duplicate consecutiveFailures tracking ([#127](https://github.com/groupsky/ya-modbus/issues/127)) ([394326b](https://github.com/groupsky/ya-modbus/commit/394326bf81db83327813f4fb2d026839092b9d79)), closes [#93](https://github.com/groupsky/ya-modbus/issues/93)

### Features

- **mqtt-bridge:** add MQTT bridge package with CLI ([#86](https://github.com/groupsky/ya-modbus/issues/86)) ([56908e7](https://github.com/groupsky/ya-modbus/commit/56908e70465e15a97e5c9a721331ffa1b1de86da))
- **mqtt-bridge:** Phase 2 - Driver Integration ([#90](https://github.com/groupsky/ya-modbus/issues/90)) ([17f8210](https://github.com/groupsky/ya-modbus/commit/17f82103255295a24b71027b286c42912bee5b85)), closes [#87](https://github.com/groupsky/ya-modbus/issues/87)
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([fcaf40a](https://github.com/groupsky/ya-modbus/commit/fcaf40a63452ecce09e82b397d448652354ecd16))
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([b3153bf](https://github.com/groupsky/ya-modbus/commit/b3153bf7a05fdfcab41d896cfdac64fd2defe107)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)
- **transport:** implement TransportManager with mutex serialization ([#125](https://github.com/groupsky/ya-modbus/issues/125)) ([2a243ac](https://github.com/groupsky/ya-modbus/commit/2a243ac5e0f7c4ea4942f0bdaba7d7a7d78bdd4f)), closes [#126](https://github.com/groupsky/ya-modbus/issues/126)

### Reverts

- Revert "chore(release): publish packages" ([b613837](https://github.com/groupsky/ya-modbus/commit/b6138375978fdebfd57e645367f3fc8011f0452f))

### BREAKING CHANGES

- **mqtt-bridge:** - ErrorCallback signature changed from (deviceId, error) => number to
  (deviceId, error, failureCount) => void

Testing:

- Added TDD regression tests for both bugs
- All 272 tests passing with 97.77% coverage
- Defensive error handling for callback exceptions
