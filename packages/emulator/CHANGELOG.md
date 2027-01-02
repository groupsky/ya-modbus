# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.21.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.21.0...@ya-modbus/emulator@0.21.1) (2026-12-28)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.21.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.20.1...@ya-modbus/emulator@0.21.0) (2026-12-27)

### Features

* **emulator:** refuse registers that are not in the config ([#1008](https://github.com/groupsky/ya-modbus/issues/1008)) ([b251db4](https://github.com/groupsky/ya-modbus/commit/b251db4584aefcaf50fa82cbb32c5cd5cbccf0db)), closes [#992](https://github.com/groupsky/ya-modbus/issues/992)

## [0.20.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.20.0...@ya-modbus/emulator@0.20.1) (2026-12-26)

### Bug Fixes

* **emulator:** apply data bits and stop bits of the RTU transport ([#985](https://github.com/groupsky/ya-modbus/issues/985)) ([3d863b7](https://github.com/groupsky/ya-modbus/commit/3d863b7ea71d87d49218f3e6184aa1f9cb9f6699))
* **mqtt-bridge:** support mqtt 5.18.1 for bridge status subscriptions ([#998](https://github.com/groupsky/ya-modbus/issues/998)) ([312c5d8](https://github.com/groupsky/ya-modbus/commit/312c5d88a5b49666bf55e703d3ff8239ed9c5b92))

# [0.20.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.19.0...@ya-modbus/emulator@0.20.0) (2026-12-25)

### Features

* **emulator:** show exception responses in verbose mode ([#978](https://github.com/groupsky/ya-modbus/issues/978)) ([dc931df](https://github.com/groupsky/ya-modbus/commit/dc931dff4f5a876c49e4ede3014f98eb73db7df6)), closes [#310](https://github.com/groupsky/ya-modbus/issues/310)

# [0.19.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.18.1...@ya-modbus/emulator@0.19.0) (2026-12-25)

### Features

* **emulator:** answer Read Device Identification (function 43) ([#977](https://github.com/groupsky/ya-modbus/issues/977)) ([352fc4f](https://github.com/groupsky/ya-modbus/commit/352fc4fa32c9511aae6fb0fafa379e1c1f06b102)), closes [#324](https://github.com/groupsky/ya-modbus/issues/324)

## [0.18.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.18.0...@ya-modbus/emulator@0.18.1) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.18.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.12...@ya-modbus/emulator@0.18.0) (2026-12-25)

### Features

* **emulator:** make the maxConnections option work ([#976](https://github.com/groupsky/ya-modbus/issues/976)) ([912dc21](https://github.com/groupsky/ya-modbus/commit/912dc2102d65fc0cef855d00ef4ba2f60ecc41ba)), closes [#258](https://github.com/groupsky/ya-modbus/issues/258)

## [0.17.12](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.11...@ya-modbus/emulator@0.17.12) (2026-12-25)

### Bug Fixes

* **emulator:** name the host and port in the TCP errors ([#961](https://github.com/groupsky/ya-modbus/issues/961)) ([4156910](https://github.com/groupsky/ya-modbus/commit/4156910dc852a026152da054d22bb2a606a6f8e5)), closes [#276](https://github.com/groupsky/ya-modbus/issues/276)

## [0.17.11](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.10...@ya-modbus/emulator@0.17.11) (2026-12-25)

### Bug Fixes

* **emulator:** reject a slave ID or serial setting that is not valid ([#956](https://github.com/groupsky/ya-modbus/issues/956)) ([3e8adcf](https://github.com/groupsky/ya-modbus/commit/3e8adcf9c3a7825924857c34caddf741b2ca21e2)), closes [#247](https://github.com/groupsky/ya-modbus/issues/247)

## [0.17.10](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.9...@ya-modbus/emulator@0.17.10) (2026-12-25)

### Bug Fixes

* **emulator:** make overlapping start() and stop() calls safe ([#953](https://github.com/groupsky/ya-modbus/issues/953)) ([ad2d78c](https://github.com/groupsky/ya-modbus/commit/ad2d78cce701b679895b574a8ade4172d6067654)), closes [#272](https://github.com/groupsky/ya-modbus/issues/272)

## [0.17.9](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.8...@ya-modbus/emulator@0.17.9) (2026-12-24)

### Bug Fixes

* leave the build info of tsc out of the npm packages ([#935](https://github.com/groupsky/ya-modbus/issues/935)) ([960cb4a](https://github.com/groupsky/ya-modbus/commit/960cb4a5a114a31b5216955a7d7c31a8e3078f0d)), closes [#714](https://github.com/groupsky/ya-modbus/issues/714)

## [0.17.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.7...@ya-modbus/emulator@0.17.8) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.17.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.6...@ya-modbus/emulator@0.17.7) (2026-12-14)

### Bug Fixes

- **dev:** keep staged TypeScript formatted after ESLint fixes ([#848](https://github.com/groupsky/ya-modbus/issues/848)) ([cf4f95e](https://github.com/groupsky/ya-modbus/commit/cf4f95ecb8a6e6704fab90f39ce9f8e86fb721e6)), closes [#835](https://github.com/groupsky/ya-modbus/issues/835)

## [0.17.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.5...@ya-modbus/emulator@0.17.6) (2026-12-02)

### Bug Fixes

- **emulator:** explain the required TCP bind host ([#846](https://github.com/groupsky/ya-modbus/issues/846)) ([0756b4d](https://github.com/groupsky/ya-modbus/commit/0756b4d2cd6db1997680ce18edaa3f62cdf112cd)), closes [#833](https://github.com/groupsky/ya-modbus/issues/833)

## [0.17.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.4...@ya-modbus/emulator@0.17.5) (2026-12-01)

### Bug Fixes

- **emulator:** accept TCP port numbers from the CLI ([#832](https://github.com/groupsky/ya-modbus/issues/832)) ([b694d34](https://github.com/groupsky/ya-modbus/commit/b694d34a37fa536fae65d6f150b6b6c0fb97e30c)), closes [#772](https://github.com/groupsky/ya-modbus/issues/772)

## [0.17.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.3...@ya-modbus/emulator@0.17.4) (2026-11-28)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.17.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.2...@ya-modbus/emulator@0.17.3) (2026-11-16)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.17.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.1...@ya-modbus/emulator@0.17.2) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.17.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.17.0...@ya-modbus/emulator@0.17.1) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.17.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.16.5...@ya-modbus/emulator@0.17.0) (2026-11-11)

### Features

- **emulator:** let TCP port 0 pick a free port ([#771](https://github.com/groupsky/ya-modbus/issues/771)) ([d36e5ac](https://github.com/groupsky/ya-modbus/commit/d36e5acb85e80539b6293e94a4635969bf9c44b1)), closes [#705](https://github.com/groupsky/ya-modbus/issues/705)

## [0.16.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.16.4...@ya-modbus/emulator@0.16.5) (2026-11-10)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.16.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.16.3...@ya-modbus/emulator@0.16.4) (2026-11-09)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.16.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.16.2...@ya-modbus/emulator@0.16.3) (2026-11-08)

### Bug Fixes

- **emulator:** say clearly when a config file is empty ([#741](https://github.com/groupsky/ya-modbus/issues/741)) ([1241b25](https://github.com/groupsky/ya-modbus/commit/1241b251b4b963abe4c29bc3727d1d9c0e409dd0)), closes [#642](https://github.com/groupsky/ya-modbus/issues/642)

## [0.16.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.16.1...@ya-modbus/emulator@0.16.2) (2026-11-02)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.16.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.16.0...@ya-modbus/emulator@0.16.1) (2026-10-27)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.16.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.15.3...@ya-modbus/emulator@0.16.0) (2026-10-15)

### Features

- **mqtt-bridge:** pause between devices on one serial port and poll them in turn ([#657](https://github.com/groupsky/ya-modbus/issues/657)) ([52725e6](https://github.com/groupsky/ya-modbus/commit/52725e61a9860bf118162c3b1faba0ef9a9c8db6)), closes [#655](https://github.com/groupsky/ya-modbus/issues/655)

## [0.15.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.15.2...@ya-modbus/emulator@0.15.3) (2026-10-15)

### Bug Fixes

- **deps:** require Node.js 22.12.0, the first version that can require() ESM ([#643](https://github.com/groupsky/ya-modbus/issues/643)) ([d3b0e4e](https://github.com/groupsky/ya-modbus/commit/d3b0e4e5137dda244d2e7fce47033992a6ef24d3)), closes [#641](https://github.com/groupsky/ya-modbus/issues/641)

## [0.15.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.15.1...@ya-modbus/emulator@0.15.2) (2026-10-14)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.15.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.15.0...@ya-modbus/emulator@0.15.1) (2026-10-14)

### Bug Fixes

- exclude Node.js 26.4+ in engines and warn about it for serial devices ([#636](https://github.com/groupsky/ya-modbus/issues/636)) ([8c46664](https://github.com/groupsky/ya-modbus/commit/8c46664bdffd90181e6dad4fb6a7fc31ef9fdcc0)), closes [#622](https://github.com/groupsky/ya-modbus/issues/622)

# [0.15.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.14.2...@ya-modbus/emulator@0.15.0) (2026-10-14)

### Features

- add unscoped npx wrapper packages ([#536](https://github.com/groupsky/ya-modbus/issues/536)) ([ab299d0](https://github.com/groupsky/ya-modbus/commit/ab299d0f36d9288c1c124f1cf8993d4e27101494)), closes [#153](https://github.com/groupsky/ya-modbus/issues/153)

## [0.14.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.14.1...@ya-modbus/emulator@0.14.2) (2026-10-12)

### Bug Fixes

- declare tslib for packages whose builds import it ([#595](https://github.com/groupsky/ya-modbus/issues/595)) ([3de61d4](https://github.com/groupsky/ya-modbus/commit/3de61d4059f3263f20cf443cfa418f7d6998012d)), closes [#564](https://github.com/groupsky/ya-modbus/issues/564)

## [0.14.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.14.0...@ya-modbus/emulator@0.14.1) (2026-10-12)

### Bug Fixes

- **emulator:** report TCP server errors and fail fast when the port is in use ([#592](https://github.com/groupsky/ya-modbus/issues/592)) ([baa0f54](https://github.com/groupsky/ya-modbus/commit/baa0f54627497356858c3e7b1346e981fa68356c)), closes [#582](https://github.com/groupsky/ya-modbus/issues/582)

# [0.14.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.12...@ya-modbus/emulator@0.14.0) (2026-10-12)

### Features

- **emulator:** serve coils and discrete inputs (FC 0x01, 0x02, 0x05, 0x0F) ([#589](https://github.com/groupsky/ya-modbus/issues/589)) ([bd4ce5d](https://github.com/groupsky/ya-modbus/commit/bd4ce5d2861e70aaea889e865ffd39e490b39067)), closes [#560](https://github.com/groupsky/ya-modbus/issues/560)

## [0.13.12](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.11...@ya-modbus/emulator@0.13.12) (2026-10-12)

### Bug Fixes

- **emulator:** answer write errors and requests to unknown slave IDs ([#586](https://github.com/groupsky/ya-modbus/issues/586)) ([b90c9b1](https://github.com/groupsky/ya-modbus/commit/b90c9b1d3f4c1512d7d5a9175f2defa87045b94d)), closes [#561](https://github.com/groupsky/ya-modbus/issues/561)

## [0.13.11](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.10...@ya-modbus/emulator@0.13.11) (2026-10-12)

### Bug Fixes

- **emulator:** close the TCP server when stop() interrupts start() ([#585](https://github.com/groupsky/ya-modbus/issues/585)) ([f5944dd](https://github.com/groupsky/ya-modbus/commit/f5944dd9bf1298e1148bb13e8ea3a32a8415d933)), closes [#545](https://github.com/groupsky/ya-modbus/issues/545) [#278](https://github.com/groupsky/ya-modbus/issues/278)

## [0.13.10](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.9...@ya-modbus/emulator@0.13.10) (2026-10-12)

### Bug Fixes

- **emulator:** keep the TCP error listener on a running server ([#584](https://github.com/groupsky/ya-modbus/issues/584)) ([87a74a1](https://github.com/groupsky/ya-modbus/commit/87a74a1a8bad9471ac39bc1183d5a922da126b15)), closes [#544](https://github.com/groupsky/ya-modbus/issues/544)

## [0.13.9](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.8...@ya-modbus/emulator@0.13.9) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.7...@ya-modbus/emulator@0.13.8) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.6...@ya-modbus/emulator@0.13.7) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.5...@ya-modbus/emulator@0.13.6) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.4...@ya-modbus/emulator@0.13.5) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.3...@ya-modbus/emulator@0.13.4) (2026-10-12)

### Bug Fixes

- **emulator:** keep RTU transport stopped when stop() is called during start() ([#548](https://github.com/groupsky/ya-modbus/issues/548)) ([57f078f](https://github.com/groupsky/ya-modbus/commit/57f078f9c1cb269d47b17e2f9337f8e057683f1c)), closes [#297](https://github.com/groupsky/ya-modbus/issues/297)

## [0.13.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.2...@ya-modbus/emulator@0.13.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.1...@ya-modbus/emulator@0.13.2) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.13.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.13.0...@ya-modbus/emulator@0.13.1) (2026-10-12)

### Bug Fixes

- **cli:** read CLI versions from package.json in ESM and CJS builds ([#539](https://github.com/groupsky/ya-modbus/issues/539)) ([f3275f3](https://github.com/groupsky/ya-modbus/commit/f3275f3ab3c0f4019304ca7abb0f0fdecc6faf11)), closes [#256](https://github.com/groupsky/ya-modbus/issues/256)

# [0.13.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.12.3...@ya-modbus/emulator@0.13.0) (2026-10-12)

- feat!: drop Node.js 20 support (#516) ([70002ab](https://github.com/groupsky/ya-modbus/commit/70002ab28155432e0984c67a70d1469fc5be7cb3)), closes [#516](https://github.com/groupsky/ya-modbus/issues/516)

### BREAKING CHANGES

- Node.js 20 is no longer supported. Use Node.js 22 or 24.

## [0.12.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.12.2...@ya-modbus/emulator@0.12.3) (2026-10-12)

### Bug Fixes

- **emulator:** start the emulator once, not on import and again from the bin ([#511](https://github.com/groupsky/ya-modbus/issues/511)) ([9475ad1](https://github.com/groupsky/ya-modbus/commit/9475ad172e8fc008898a85d4f2c0f67df827f535))

## [0.12.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.12.1...@ya-modbus/emulator@0.12.2) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.12.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.12.0...@ya-modbus/emulator@0.12.1) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.12.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.11.1...@ya-modbus/emulator@0.12.0) (2026-02-11)

### Features

- **emulator:** standardize bin build process for consistency ([#365](https://github.com/groupsky/ya-modbus/issues/365)) ([45c0f6b](https://github.com/groupsky/ya-modbus/commit/45c0f6b4a626424d0f6af63e92556f321b91a203)), closes [#361](https://github.com/groupsky/ya-modbus/issues/361)

## [0.11.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.11.0...@ya-modbus/emulator@0.11.1) (2026-02-08)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.11.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.8...@ya-modbus/emulator@0.11.0) (2026-02-07)

### Features

- **emulator:** add verbose logging for Modbus operations ([#316](https://github.com/groupsky/ya-modbus/issues/316)) ([2bd14aa](https://github.com/groupsky/ya-modbus/commit/2bd14aadf4c6cd8da5275824a371adb5835cc502)), closes [#309](https://github.com/groupsky/ya-modbus/issues/309) [#311](https://github.com/groupsky/ya-modbus/issues/311) [#312](https://github.com/groupsky/ya-modbus/issues/312) [#313](https://github.com/groupsky/ya-modbus/issues/313) [#310](https://github.com/groupsky/ya-modbus/issues/310) [#314](https://github.com/groupsky/ya-modbus/issues/314)

## [0.10.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.7...@ya-modbus/emulator@0.10.8) (2026-02-07)

### Bug Fixes

- **emulator:** convert service vector callbacks to callback-style for modbus-serial compatibility ([#303](https://github.com/groupsky/ya-modbus/issues/303)) ([#304](https://github.com/groupsky/ya-modbus/issues/304)) ([3e30034](https://github.com/groupsky/ya-modbus/commit/3e3003429ec7e2f50fb98f639f4138b03caf714e)), closes [yaacov/node-modbus-serial#548](https://github.com/yaacov/node-modbus-serial/issues/548) [#305](https://github.com/groupsky/ya-modbus/issues/305) [#306](https://github.com/groupsky/ya-modbus/issues/306) [#307](https://github.com/groupsky/ya-modbus/issues/307) [#308](https://github.com/groupsky/ya-modbus/issues/308) [yaacov/node-modbus-serial#548](https://github.com/yaacov/node-modbus-serial/issues/548)

## [0.10.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.6...@ya-modbus/emulator@0.10.7) (2026-02-07)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.10.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.5...@ya-modbus/emulator@0.10.6) (2026-02-07)

### Bug Fixes

- **emulator:** prevent race condition when stop() called during TCP initialization ([#292](https://github.com/groupsky/ya-modbus/issues/292)) ([b6b3af9](https://github.com/groupsky/ya-modbus/commit/b6b3af9a6ef9d6d64e8ce14b607970cf3c65a6ad)), closes [#275](https://github.com/groupsky/ya-modbus/issues/275) [#275](https://github.com/groupsky/ya-modbus/issues/275) [#293](https://github.com/groupsky/ya-modbus/issues/293) [#294](https://github.com/groupsky/ya-modbus/issues/294) [#295](https://github.com/groupsky/ya-modbus/issues/295) [#296](https://github.com/groupsky/ya-modbus/issues/296) [#297](https://github.com/groupsky/ya-modbus/issues/297) [#298](https://github.com/groupsky/ya-modbus/issues/298) [#299](https://github.com/groupsky/ya-modbus/issues/299)

## [0.10.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.4...@ya-modbus/emulator@0.10.5) (2026-02-07)

### Bug Fixes

- **emulator:** clean up RTU transport event listener on initialization failure ([#283](https://github.com/groupsky/ya-modbus/issues/283)) ([4588194](https://github.com/groupsky/ya-modbus/commit/4588194adffc417317316850c515afdbf2d7f00a)), closes [#280](https://github.com/groupsky/ya-modbus/issues/280) [#274](https://github.com/groupsky/ya-modbus/issues/274) [#253](https://github.com/groupsky/ya-modbus/issues/253) [#274](https://github.com/groupsky/ya-modbus/issues/274) [#280](https://github.com/groupsky/ya-modbus/issues/280) [#274](https://github.com/groupsky/ya-modbus/issues/274) [#253](https://github.com/groupsky/ya-modbus/issues/253)
- **emulator:** clean up TCP transport event listeners on initialization failure ([#284](https://github.com/groupsky/ya-modbus/issues/284)) ([bd6fad7](https://github.com/groupsky/ya-modbus/commit/bd6fad737fe851b0f12ce22a3f3ee667d3fe6949)), closes [#274](https://github.com/groupsky/ya-modbus/issues/274) [#253](https://github.com/groupsky/ya-modbus/issues/253) [#274](https://github.com/groupsky/ya-modbus/issues/274) [#253](https://github.com/groupsky/ya-modbus/issues/253) [#280](https://github.com/groupsky/ya-modbus/issues/280)

## [0.10.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.3...@ya-modbus/emulator@0.10.4) (2026-02-07)

### Bug Fixes

- **emulator:** reject TCP start() Promise on port binding errors ([#277](https://github.com/groupsky/ya-modbus/issues/277)) ([8bdfff2](https://github.com/groupsky/ya-modbus/commit/8bdfff24a93926ba9157cbedfd23b4c59b5acbbf)), closes [#274](https://github.com/groupsky/ya-modbus/issues/274) [#275](https://github.com/groupsky/ya-modbus/issues/275) [#276](https://github.com/groupsky/ya-modbus/issues/276) [#254](https://github.com/groupsky/ya-modbus/issues/254)

## [0.10.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.2...@ya-modbus/emulator@0.10.3) (2026-02-07)

### Bug Fixes

- **emulator:** remove event listeners in TCP/RTU transport stop() ([#270](https://github.com/groupsky/ya-modbus/issues/270)) ([8ce11a0](https://github.com/groupsky/ya-modbus/commit/8ce11a0a5ce5532be2a63bc1808e4ca83bbe19e8)), closes [#253](https://github.com/groupsky/ya-modbus/issues/253)

## [0.10.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.1...@ya-modbus/emulator@0.10.2) (2026-02-07)

**Note:** Version bump only for package @ya-modbus/emulator

## [0.10.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.10.0...@ya-modbus/emulator@0.10.1) (2026-02-07)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.10.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.9.0...@ya-modbus/emulator@0.10.0) (2026-02-07)

### Features

- **emulator:** add configurable lock option for RTU transport ([#263](https://github.com/groupsky/ya-modbus/issues/263)) ([3e2a2f1](https://github.com/groupsky/ya-modbus/commit/3e2a2f195d6f7c14bb574aea1bb08f0ce38c23e7)), closes [#251](https://github.com/groupsky/ya-modbus/issues/251) [#264](https://github.com/groupsky/ya-modbus/issues/264) [#265](https://github.com/groupsky/ya-modbus/issues/265)

# [0.9.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.8.0...@ya-modbus/emulator@0.9.0) (2026-02-07)

### Features

- **emulator:** implement TCP transport ([#252](https://github.com/groupsky/ya-modbus/issues/252)) ([3df8fda](https://github.com/groupsky/ya-modbus/commit/3df8fdac2c279ca13fb314867daa2ffc32194481)), closes [#244](https://github.com/groupsky/ya-modbus/issues/244)

# [0.8.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.7.1...@ya-modbus/emulator@0.8.0) (2026-02-07)

### Features

- **emulator:** implement RTU transport using modbus-serial ([#243](https://github.com/groupsky/ya-modbus/issues/243)) ([71d0757](https://github.com/groupsky/ya-modbus/commit/71d0757bbbab9ae4e611c7e58baea85f2ca09501)), closes [#244](https://github.com/groupsky/ya-modbus/issues/244) [#245](https://github.com/groupsky/ya-modbus/issues/245) [#246](https://github.com/groupsky/ya-modbus/issues/246) [#247](https://github.com/groupsky/ya-modbus/issues/247) [#248](https://github.com/groupsky/ya-modbus/issues/248) [#249](https://github.com/groupsky/ya-modbus/issues/249) [#250](https://github.com/groupsky/ya-modbus/issues/250)

## [0.7.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.7.0...@ya-modbus/emulator@0.7.1) (2026-02-06)

**Note:** Version bump only for package @ya-modbus/emulator

# [0.7.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.6.0...@ya-modbus/emulator@0.7.0) (2026-01-11)

### Features

- **build:** add dual CommonJS/ESM package support ([#187](https://github.com/groupsky/ya-modbus/issues/187)) ([3d78130](https://github.com/groupsky/ya-modbus/commit/3d781304d42edba335cdc320ba25275f3b4ea6c9))

# 0.6.0 (2026-01-04)

### Bug Fixes

- **emulator:** use fake timers in timing tests to fix CI flakiness ([#156](https://github.com/groupsky/ya-modbus/issues/156)) ([67b7d8d](https://github.com/groupsky/ya-modbus/commit/67b7d8d5e889be50f504a0c764c26966be3ae711)), closes [#139](https://github.com/groupsky/ya-modbus/issues/139)
- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([e4ba4fd](https://github.com/groupsky/ya-modbus/commit/e4ba4fdc61c8695c3ab0b9504ef340d19861c599)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([aa2be6a](https://github.com/groupsky/ya-modbus/commit/aa2be6ae998f4443774b43507e7991601ec3068a))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([60ea209](https://github.com/groupsky/ya-modbus/commit/60ea2091cbb350b0f474dc45d3ab33177b050764))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([228ae2b](https://github.com/groupsky/ya-modbus/commit/228ae2b4da0c433e475825d068202efd3f0d3a5a)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Features

- **emulator:** implement v0.1.0 with CLI, RTU transport, and timing behaviors ([#106](https://github.com/groupsky/ya-modbus/issues/106)) ([62c5edb](https://github.com/groupsky/ya-modbus/commit/62c5edb41b220a0ae012baaedee7f36ad4b2b8e7)), closes [#112](https://github.com/groupsky/ya-modbus/issues/112)
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([3db7542](https://github.com/groupsky/ya-modbus/commit/3db7542ddbb7bb150b4deab50d5c96e5d668c852))

### Reverts

- Revert "chore(release): publish packages" ([a6d080d](https://github.com/groupsky/ya-modbus/commit/a6d080deeacf306f4911b6d78eab05dac8bfa7a7))

## [0.5.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/emulator@0.5.0...@ya-modbus/emulator@0.5.1) (2026-01-04)

**Note:** Version bump only for package @ya-modbus/emulator

# 0.5.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([d3e027b](https://github.com/groupsky/ya-modbus/commit/d3e027bc75822d970f63733c4d069508a020122a)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([98d6fd6](https://github.com/groupsky/ya-modbus/commit/98d6fd666322fb647390d851c43ba0cd8a02486d))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([8cbd4ba](https://github.com/groupsky/ya-modbus/commit/8cbd4baf9c140c8ef10080947ddd566014f32c77))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([ba85dd9](https://github.com/groupsky/ya-modbus/commit/ba85dd9518f85705bc3f87349b097f004a0e90a1)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Features

- **emulator:** implement v0.1.0 with CLI, RTU transport, and timing behaviors ([#106](https://github.com/groupsky/ya-modbus/issues/106)) ([894b180](https://github.com/groupsky/ya-modbus/commit/894b180546b270499a32e8ae916ca8ece91ece64)), closes [#112](https://github.com/groupsky/ya-modbus/issues/112)
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([fcaf40a](https://github.com/groupsky/ya-modbus/commit/fcaf40a63452ecce09e82b397d448652354ecd16))

### Reverts

- Revert "chore(release): publish packages" ([b613837](https://github.com/groupsky/ya-modbus/commit/b6138375978fdebfd57e645367f3fc8011f0452f))
