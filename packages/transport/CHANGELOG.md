# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.19.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.19.1...@ya-modbus/transport@0.19.2) (2026-12-28)

**Note:** Version bump only for package @ya-modbus/transport

## [0.19.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.19.0...@ya-modbus/transport@0.19.1) (2026-12-27)

### Bug Fixes

* **transport:** keep the USB adapter of a connection when another connection searches ([#1007](https://github.com/groupsky/ya-modbus/issues/1007)) ([119bbea](https://github.com/groupsky/ya-modbus/commit/119bbea05859193fc9d9673f44564a480d8804e6))
* **transport:** report the errors of a serial port that does not close ([#1004](https://github.com/groupsky/ya-modbus/issues/1004)) ([79161e7](https://github.com/groupsky/ya-modbus/commit/79161e71e7f91fca430c6adae6ca7563e766eefe)), closes [#999](https://github.com/groupsky/ya-modbus/issues/999)

# [0.19.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.18.3...@ya-modbus/transport@0.19.0) (2026-12-26)

### Features

* **mqtt-bridge:** find the serial adapter of a device by its USB identity ([#1001](https://github.com/groupsky/ya-modbus/issues/1001)) ([b64ceb7](https://github.com/groupsky/ya-modbus/commit/b64ceb7228b109d11902f51d0e69c3f5261636e5))
* **mqtt-bridge:** select the adapter of a device and keep it after a restart ([#1002](https://github.com/groupsky/ya-modbus/issues/1002)) ([a5949b3](https://github.com/groupsky/ya-modbus/commit/a5949b36819a9338acc17ab4bd43cdcd56e52746))
* **transport:** let the caller log errors of closing a connection ([#997](https://github.com/groupsky/ya-modbus/issues/997)) ([7aaa5fe](https://github.com/groupsky/ya-modbus/commit/7aaa5fea4b1bca7cc0183aa56eeac46a46816791)), closes [#941](https://github.com/groupsky/ya-modbus/issues/941)
* **transport:** open a serial port by its USB identity ([#1000](https://github.com/groupsky/ya-modbus/issues/1000)) ([72da44e](https://github.com/groupsky/ya-modbus/commit/72da44eea2fdef94110b4432a71d2fbb45457517))

## [0.18.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.18.2...@ya-modbus/transport@0.18.3) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/transport

## [0.18.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.18.1...@ya-modbus/transport@0.18.2) (2026-12-25)

### Bug Fixes

* **cli:** report a serial port that discover cannot open ([#952](https://github.com/groupsky/ya-modbus/issues/952)) ([166a4a9](https://github.com/groupsky/ya-modbus/commit/166a4a9591cff7939940aff3d7e2a8d66a4eef6e)), closes [#319](https://github.com/groupsky/ya-modbus/issues/319)

## [0.18.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.18.0...@ya-modbus/transport@0.18.1) (2026-12-24)

### Bug Fixes

* leave the build info of tsc out of the npm packages ([#935](https://github.com/groupsky/ya-modbus/issues/935)) ([960cb4a](https://github.com/groupsky/ya-modbus/commit/960cb4a5a114a31b5216955a7d7c31a8e3078f0d)), closes [#714](https://github.com/groupsky/ya-modbus/issues/714)

# [0.18.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.6...@ya-modbus/transport@0.18.0) (2026-12-23)

### Features

* **transport:** name the request in the retry logs of the bridge ([#927](https://github.com/groupsky/ya-modbus/issues/927)) ([1ca163b](https://github.com/groupsky/ya-modbus/commit/1ca163b7663cbbdc693a7c893b053f924df1872a)), closes [#839](https://github.com/groupsky/ya-modbus/issues/839)

## [0.17.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.5...@ya-modbus/transport@0.17.6) (2026-12-23)

### Bug Fixes

* **device-profiler:** leave the wait for late replies out of the read time ([#913](https://github.com/groupsky/ya-modbus/issues/913)) ([6df8ad2](https://github.com/groupsky/ya-modbus/commit/6df8ad201bfae5e323ddaa60096c50be62036938)), closes [#896](https://github.com/groupsky/ya-modbus/issues/896) [#882](https://github.com/groupsky/ya-modbus/issues/882)

## [0.17.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.4...@ya-modbus/transport@0.17.5) (2026-12-23)

### Bug Fixes

* **transport:** reject requests in flight when their connection is closed ([#911](https://github.com/groupsky/ya-modbus/issues/911)) ([ba4edb5](https://github.com/groupsky/ya-modbus/commit/ba4edb55091651e132a05309c9b3dc54aa6eb0a6)), closes [#903](https://github.com/groupsky/ya-modbus/issues/903)

## [0.17.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.3...@ya-modbus/transport@0.17.4) (2026-12-23)

### Bug Fixes

* **transport:** reject NaN in writeSingleRegister before the request ([#910](https://github.com/groupsky/ya-modbus/issues/910)) ([5e01798](https://github.com/groupsky/ya-modbus/commit/5e01798598fad9b1cb1e2fa322cd2629bae3f18c)), closes [#899](https://github.com/groupsky/ya-modbus/issues/899)

## [0.17.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.2...@ya-modbus/transport@0.17.3) (2026-12-23)

### Bug Fixes

* **transport:** reopen silent TCP connections after ten timeouts ([#904](https://github.com/groupsky/ya-modbus/issues/904)) ([486687d](https://github.com/groupsky/ya-modbus/commit/486687de4fd2572f3781194a7aeb933ca80d904d)), closes [#887](https://github.com/groupsky/ya-modbus/issues/887)

## [0.17.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.1...@ya-modbus/transport@0.17.2) (2026-12-23)

### Bug Fixes

* **transport:** finish TCP close without waiting for the peer ([#902](https://github.com/groupsky/ya-modbus/issues/902)) ([eb5b329](https://github.com/groupsky/ya-modbus/commit/eb5b32998b74dc9b299d6f2327a3eafdc4435771)), closes [#886](https://github.com/groupsky/ya-modbus/issues/886)

## [0.17.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.17.0...@ya-modbus/transport@0.17.1) (2026-12-22)

### Bug Fixes

* **transport:** reject write replies that do not match the request ([#898](https://github.com/groupsky/ya-modbus/issues/898)) ([7f1717a](https://github.com/groupsky/ya-modbus/commit/7f1717a45406a39b89c19890a161ce02d8ab956d)), closes [#884](https://github.com/groupsky/ya-modbus/issues/884)

# [0.17.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.16.0...@ya-modbus/transport@0.17.0) (2026-12-22)

### Bug Fixes

* **transport:** keep late RTU replies out of later reads ([#894](https://github.com/groupsky/ya-modbus/issues/894)) ([894770e](https://github.com/groupsky/ya-modbus/commit/894770efff7092218bcf2a490b674f2c80a99c7e)), closes [#883](https://github.com/groupsky/ya-modbus/issues/883)

### Features

* **cli:** show enum labels in read output ([#841](https://github.com/groupsky/ya-modbus/issues/841)) ([82d271c](https://github.com/groupsky/ya-modbus/commit/82d271cb2787eeefc061eb9745524c229d284e25)), closes [#792](https://github.com/groupsky/ya-modbus/issues/792) [#815](https://github.com/groupsky/ya-modbus/issues/815) [#792](https://github.com/groupsky/ya-modbus/issues/792)

# [0.16.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.15.4...@ya-modbus/transport@0.16.0) (2026-12-01)

### Features

- **cli:** show request details in verbose retry logs ([#838](https://github.com/groupsky/ya-modbus/issues/838)) ([26a49a9](https://github.com/groupsky/ya-modbus/commit/26a49a9362672630f95fa8edaaaf71e18a56ade3)), closes [#791](https://github.com/groupsky/ya-modbus/issues/791)

## [0.15.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.15.3...@ya-modbus/transport@0.15.4) (2026-11-28)

**Note:** Version bump only for package @ya-modbus/transport

## [0.15.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.15.2...@ya-modbus/transport@0.15.3) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/transport

## [0.15.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.15.1...@ya-modbus/transport@0.15.2) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/transport

## [0.15.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.15.0...@ya-modbus/transport@0.15.1) (2026-11-10)

### Bug Fixes

- **transport:** a port that cannot be opened prints 'Error:' once ([#763](https://github.com/groupsky/ya-modbus/issues/763)) ([c9468c9](https://github.com/groupsky/ya-modbus/commit/c9468c955a7fac62d3751b759f592b0682ffa11c)), closes [#748](https://github.com/groupsky/ya-modbus/issues/748)

# [0.15.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.14.1...@ya-modbus/transport@0.15.0) (2026-11-04)

### Features

- set request attempts and retry delay from the CLI and the bridge config ([#736](https://github.com/groupsky/ya-modbus/issues/736)) ([42963d0](https://github.com/groupsky/ya-modbus/commit/42963d0ea295a073bb731f08ad0d436c6c3616bf)), closes [#624](https://github.com/groupsky/ya-modbus/issues/624)

## [0.14.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.14.0...@ya-modbus/transport@0.14.1) (2026-10-20)

### Bug Fixes

- **transport:** retry a read whose answer has the wrong length ([#674](https://github.com/groupsky/ya-modbus/issues/674)) ([01f71bf](https://github.com/groupsky/ya-modbus/commit/01f71bf9e594d25ce228ed442ecd2c23c4f0eaca)), closes [#673](https://github.com/groupsky/ya-modbus/issues/673)

# [0.14.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.13.0...@ya-modbus/transport@0.14.0) (2026-10-15)

### Features

- **mqtt-bridge:** pause between devices on one serial port and poll them in turn ([#657](https://github.com/groupsky/ya-modbus/issues/657)) ([52725e6](https://github.com/groupsky/ya-modbus/commit/52725e61a9860bf118162c3b1faba0ef9a9c8db6)), closes [#655](https://github.com/groupsky/ya-modbus/issues/655)

# [0.13.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.12.2...@ya-modbus/transport@0.13.0) (2026-10-15)

### Features

- **transport:** name port, slave, function and registers in request errors ([#648](https://github.com/groupsky/ya-modbus/issues/648)) ([48f185c](https://github.com/groupsky/ya-modbus/commit/48f185c0ab2a149f8611055882a101713f0be707)), closes [#605](https://github.com/groupsky/ya-modbus/issues/605)

## [0.12.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.12.1...@ya-modbus/transport@0.12.2) (2026-10-15)

### Bug Fixes

- **deps:** require Node.js 22.12.0, the first version that can require() ESM ([#643](https://github.com/groupsky/ya-modbus/issues/643)) ([d3b0e4e](https://github.com/groupsky/ya-modbus/commit/d3b0e4e5137dda244d2e7fce47033992a6ef24d3)), closes [#641](https://github.com/groupsky/ya-modbus/issues/641)

## [0.12.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.12.0...@ya-modbus/transport@0.12.1) (2026-10-14)

### Bug Fixes

- exclude Node.js 26.4+ in engines and warn about it for serial devices ([#636](https://github.com/groupsky/ya-modbus/issues/636)) ([8c46664](https://github.com/groupsky/ya-modbus/commit/8c46664bdffd90181e6dad4fb6a7fc31ef9fdcc0)), closes [#622](https://github.com/groupsky/ya-modbus/issues/622)

# [0.12.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.11.2...@ya-modbus/transport@0.12.0) (2026-10-12)

### Features

- **transport:** list serial ports with their USB ids and locations ([#596](https://github.com/groupsky/ya-modbus/issues/596)) ([0ad4a5a](https://github.com/groupsky/ya-modbus/commit/0ad4a5ae8577154f2b198eec3c019e24ca4b5ca3)), closes [#534](https://github.com/groupsky/ya-modbus/issues/534)

## [0.11.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.11.1...@ya-modbus/transport@0.11.2) (2026-10-12)

### Bug Fixes

- declare tslib for packages whose builds import it ([#595](https://github.com/groupsky/ya-modbus/issues/595)) ([3de61d4](https://github.com/groupsky/ya-modbus/commit/3de61d4059f3263f20cf443cfa418f7d6998012d)), closes [#564](https://github.com/groupsky/ya-modbus/issues/564)

## [0.11.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.11.0...@ya-modbus/transport@0.11.1) (2026-10-12)

### Bug Fixes

- **transport:** close a pooled connection when its last device is removed ([#593](https://github.com/groupsky/ya-modbus/issues/593)) ([cd58d95](https://github.com/groupsky/ya-modbus/commit/cd58d95450cebaf2c2958d5d8585fee81190a7cf)), closes [#534](https://github.com/groupsky/ya-modbus/issues/534) [#534](https://github.com/groupsky/ya-modbus/issues/534)

# [0.11.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.10.1...@ya-modbus/transport@0.11.0) (2026-10-12)

### Features

- **transport:** let the mqtt-bridge start when a serial adapter is missing ([#587](https://github.com/groupsky/ya-modbus/issues/587)) ([38a2c9b](https://github.com/groupsky/ya-modbus/commit/38a2c9b4dc07b987c474afec995f6bc0a67ed20f)), closes [#549](https://github.com/groupsky/ya-modbus/issues/549) [#568](https://github.com/groupsky/ya-modbus/issues/568)

## [0.10.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.10.0...@ya-modbus/transport@0.10.1) (2026-10-12)

### Bug Fixes

- **transport:** time out TCP connects that get no answer ([#588](https://github.com/groupsky/ya-modbus/issues/588)) ([2eeaf08](https://github.com/groupsky/ya-modbus/commit/2eeaf08e1c04c17953591bb3000a63339823bffc)), closes [#569](https://github.com/groupsky/ya-modbus/issues/569)

# [0.10.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.9.1...@ya-modbus/transport@0.10.0) (2026-10-12)

### Features

- **transport:** survive a lost serial port and reopen it after a backoff ([#549](https://github.com/groupsky/ya-modbus/issues/549)) ([b5b3e34](https://github.com/groupsky/ya-modbus/commit/b5b3e34e3f219b6600cd975f98680adebafe3093)), closes [#517](https://github.com/groupsky/ya-modbus/issues/517)

## [0.9.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.9.0...@ya-modbus/transport@0.9.1) (2026-10-12)

### Bug Fixes

- **transport:** make Modbus TCP work from the CLI and profiler ([#542](https://github.com/groupsky/ya-modbus/issues/542)) ([2aa24ac](https://github.com/groupsky/ya-modbus/commit/2aa24ac1753416c261d05bb8b8b12fccbc10e3e4))

# [0.9.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.8.1...@ya-modbus/transport@0.9.0) (2026-10-12)

- feat!: drop Node.js 20 support (#516) ([70002ab](https://github.com/groupsky/ya-modbus/commit/70002ab28155432e0984c67a70d1469fc5be7cb3)), closes [#516](https://github.com/groupsky/ya-modbus/issues/516)

### BREAKING CHANGES

- Node.js 20 is no longer supported. Use Node.js 22 or 24.

## [0.8.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.8.0...@ya-modbus/transport@0.8.1) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/transport

# [0.8.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.7.3...@ya-modbus/transport@0.8.0) (2026-10-12)

### Features

- **transport:** keep details of modbus-serial errors instead of "[object Object]" ([#512](https://github.com/groupsky/ya-modbus/issues/512)) ([343dd50](https://github.com/groupsky/ya-modbus/commit/343dd50d011c7e06e86e31701e25a8d5b9e861dc)), closes [#177](https://github.com/groupsky/ya-modbus/issues/177)

## [0.7.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.7.2...@ya-modbus/transport@0.7.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/transport

## [0.7.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.7.1...@ya-modbus/transport@0.7.2) (2026-02-11)

### Bug Fixes

- **transport:** multiple devices on same bus use correct slave ID ([#235](https://github.com/groupsky/ya-modbus/issues/235)) ([7259914](https://github.com/groupsky/ya-modbus/commit/7259914ca2583c5222c99f3306de87961975d2c4)), closes [#171](https://github.com/groupsky/ya-modbus/issues/171)

## [0.7.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.7.0...@ya-modbus/transport@0.7.1) (2026-02-06)

**Note:** Version bump only for package @ya-modbus/transport

# [0.7.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.6.0...@ya-modbus/transport@0.7.0) (2026-01-11)

### Features

- **build:** add dual CommonJS/ESM package support ([#187](https://github.com/groupsky/ya-modbus/issues/187)) ([3d78130](https://github.com/groupsky/ya-modbus/commit/3d781304d42edba335cdc320ba25275f3b4ea6c9))

# 0.6.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([e4ba4fd](https://github.com/groupsky/ya-modbus/commit/e4ba4fdc61c8695c3ab0b9504ef340d19861c599)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([aa2be6a](https://github.com/groupsky/ya-modbus/commit/aa2be6ae998f4443774b43507e7991601ec3068a))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([60ea209](https://github.com/groupsky/ya-modbus/commit/60ea2091cbb350b0f474dc45d3ab33177b050764))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([228ae2b](https://github.com/groupsky/ya-modbus/commit/228ae2b4da0c433e475825d068202efd3f0d3a5a)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Features

- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([3db7542](https://github.com/groupsky/ya-modbus/commit/3db7542ddbb7bb150b4deab50d5c96e5d668c852))
- **transport:** add debug logging for retry attempts ([#115](https://github.com/groupsky/ya-modbus/issues/115)) ([e63de85](https://github.com/groupsky/ya-modbus/commit/e63de85bcca5caea05008065b38ae517009a583d)), closes [#109](https://github.com/groupsky/ya-modbus/issues/109)
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([aea6946](https://github.com/groupsky/ya-modbus/commit/aea6946b40f502ff630c7a0ec599088899c30a90)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)
- **transport:** implement TransportManager with mutex serialization ([#125](https://github.com/groupsky/ya-modbus/issues/125)) ([012a9e0](https://github.com/groupsky/ya-modbus/commit/012a9e06ad37f7dc07ff2903948ec1454fe3392e)), closes [#126](https://github.com/groupsky/ya-modbus/issues/126)

### Reverts

- Revert "chore(release): publish packages" ([a6d080d](https://github.com/groupsky/ya-modbus/commit/a6d080deeacf306f4911b6d78eab05dac8bfa7a7))

## [0.5.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/transport@0.5.0...@ya-modbus/transport@0.5.1) (2026-01-04)

**Note:** Version bump only for package @ya-modbus/transport

# 0.5.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([d3e027b](https://github.com/groupsky/ya-modbus/commit/d3e027bc75822d970f63733c4d069508a020122a)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([98d6fd6](https://github.com/groupsky/ya-modbus/commit/98d6fd666322fb647390d851c43ba0cd8a02486d))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([8cbd4ba](https://github.com/groupsky/ya-modbus/commit/8cbd4baf9c140c8ef10080947ddd566014f32c77))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([ba85dd9](https://github.com/groupsky/ya-modbus/commit/ba85dd9518f85705bc3f87349b097f004a0e90a1)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Features

- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([fcaf40a](https://github.com/groupsky/ya-modbus/commit/fcaf40a63452ecce09e82b397d448652354ecd16))
- **transport:** add debug logging for retry attempts ([#115](https://github.com/groupsky/ya-modbus/issues/115)) ([49584c3](https://github.com/groupsky/ya-modbus/commit/49584c30f43d8a1f8870aa965ef76eba3976a3b3)), closes [#109](https://github.com/groupsky/ya-modbus/issues/109)
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([b3153bf](https://github.com/groupsky/ya-modbus/commit/b3153bf7a05fdfcab41d896cfdac64fd2defe107)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)
- **transport:** implement TransportManager with mutex serialization ([#125](https://github.com/groupsky/ya-modbus/issues/125)) ([2a243ac](https://github.com/groupsky/ya-modbus/commit/2a243ac5e0f7c4ea4942f0bdaba7d7a7d78bdd4f)), closes [#126](https://github.com/groupsky/ya-modbus/issues/126)

### Reverts

- Revert "chore(release): publish packages" ([b613837](https://github.com/groupsky/ya-modbus/commit/b6138375978fdebfd57e645367f3fc8011f0452f))
