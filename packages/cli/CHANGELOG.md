# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.22.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.22.3...@ya-modbus/cli@0.22.4) (2026-12-28)

**Note:** Version bump only for package @ya-modbus/cli

## [0.22.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.22.2...@ya-modbus/cli@0.22.3) (2026-12-27)

**Note:** Version bump only for package @ya-modbus/cli

## [0.22.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.22.1...@ya-modbus/cli@0.22.2) (2026-12-26)

### Bug Fixes

* **cli:** accept a clock that ran on in write --verify ([#984](https://github.com/groupsky/ya-modbus/issues/984)) ([26a852f](https://github.com/groupsky/ya-modbus/commit/26a852f063311f08f95e01c885df39f46778bd23))
* **cli:** scan all values of repeated discover flags ([#983](https://github.com/groupsky/ya-modbus/issues/983)) ([71be414](https://github.com/groupsky/ya-modbus/commit/71be41432d040b2e6fad8f3cbd07965b97411b66))

## [0.22.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.22.0...@ya-modbus/cli@0.22.1) (2026-12-25)

**Note:** Version bump only for package @ya-modbus/cli

# [0.22.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.16...@ya-modbus/cli@0.22.0) (2026-12-25)

### Features

* **cli:** show the loaded driver with --verbose ([#965](https://github.com/groupsky/ya-modbus/issues/965)) ([3c2f0bf](https://github.com/groupsky/ya-modbus/commit/3c2f0bf2821e2192e9a3eb8e50bc8c9fa39e964b)), closes [#42](https://github.com/groupsky/ya-modbus/issues/42)

## [0.21.16](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.15...@ya-modbus/cli@0.21.16) (2026-12-25)

### Bug Fixes

* **cli:** treat empty parts in --id, --baud-rate and --parity the same way ([#960](https://github.com/groupsky/ya-modbus/issues/960)) ([7bb2b86](https://github.com/groupsky/ya-modbus/commit/7bb2b860c6ccbfd1e08761b918b3e9480e9bf848)), closes [#334](https://github.com/groupsky/ya-modbus/issues/334)

## [0.21.15](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.14...@ya-modbus/cli@0.21.15) (2026-12-25)

### Bug Fixes

* **cli:** reject an unknown --format instead of printing a table ([#959](https://github.com/groupsky/ya-modbus/issues/959)) ([e996c73](https://github.com/groupsky/ya-modbus/commit/e996c736d2098353c8a93e8fe4ffdf8ddaad7300)), closes [#948](https://github.com/groupsky/ya-modbus/issues/948)

## [0.21.14](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.13...@ya-modbus/cli@0.21.14) (2026-12-25)

### Bug Fixes

* **cli:** keep discover running when a follow-up identification read fails ([#954](https://github.com/groupsky/ya-modbus/issues/954)) ([5e7a3bd](https://github.com/groupsky/ya-modbus/commit/5e7a3bd926e10862194cc64ea0a58728a4c08fcd)), closes [#917](https://github.com/groupsky/ya-modbus/issues/917)

## [0.21.13](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.12...@ya-modbus/cli@0.21.13) (2026-12-25)

### Bug Fixes

* **cli:** report a serial port that discover cannot open ([#952](https://github.com/groupsky/ya-modbus/issues/952)) ([166a4a9](https://github.com/groupsky/ya-modbus/commit/166a4a9591cff7939940aff3d7e2a8d66a4eef6e)), closes [#319](https://github.com/groupsky/ya-modbus/issues/319)

## [0.21.12](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.11...@ya-modbus/cli@0.21.12) (2026-12-25)

### Bug Fixes

* **cli:** exit with 1 when write --verify does not confirm the value ([#950](https://github.com/groupsky/ya-modbus/issues/950)) ([f730e6e](https://github.com/groupsky/ya-modbus/commit/f730e6ee00928789060317ef4ee9dcbd329cc39c)), closes [#949](https://github.com/groupsky/ya-modbus/issues/949)

## [0.21.11](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.10...@ya-modbus/cli@0.21.11) (2026-12-24)

### Bug Fixes

* leave the build info of tsc out of the npm packages ([#935](https://github.com/groupsky/ya-modbus/issues/935)) ([960cb4a](https://github.com/groupsky/ya-modbus/commit/960cb4a5a114a31b5216955a7d7c31a8e3078f0d)), closes [#714](https://github.com/groupsky/ya-modbus/issues/714)

## [0.21.10](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.9...@ya-modbus/cli@0.21.10) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.9](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.8...@ya-modbus/cli@0.21.9) (2026-12-23)

### Bug Fixes

* **cli:** fill modelName in discover results ([#916](https://github.com/groupsky/ya-modbus/issues/916)) ([a1ba46e](https://github.com/groupsky/ya-modbus/commit/a1ba46e11c2125889d928b485c1eddbc5c311757)), closes [#563](https://github.com/groupsky/ya-modbus/issues/563)

## [0.21.8](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.7...@ya-modbus/cli@0.21.8) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.6...@ya-modbus/cli@0.21.7) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.5...@ya-modbus/cli@0.21.6) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.4...@ya-modbus/cli@0.21.5) (2026-12-23)

### Bug Fixes

* **cli:** reject write values that are not exactly of the data point's type ([#909](https://github.com/groupsky/ya-modbus/issues/909)) ([c26c4ae](https://github.com/groupsky/ya-modbus/commit/c26c4ae9adf783b759ade01ea509926ed04b517c)), closes [#892](https://github.com/groupsky/ya-modbus/issues/892)

## [0.21.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.3...@ya-modbus/cli@0.21.4) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.2...@ya-modbus/cli@0.21.3) (2026-12-23)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.1...@ya-modbus/cli@0.21.2) (2026-12-22)

**Note:** Version bump only for package @ya-modbus/cli

## [0.21.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.21.0...@ya-modbus/cli@0.21.1) (2026-12-22)

### Bug Fixes

* exclude vendored Bats from formatting ([#842](https://github.com/groupsky/ya-modbus/issues/842)) ([14054ea](https://github.com/groupsky/ya-modbus/commit/14054eae53fd047e68e48e95d7fe5ef037df7feb)), closes [#824](https://github.com/groupsky/ya-modbus/issues/824)
* **transport:** keep late RTU replies out of later reads ([#894](https://github.com/groupsky/ya-modbus/issues/894)) ([894770e](https://github.com/groupsky/ya-modbus/commit/894770efff7092218bcf2a490b674f2c80a99c7e)), closes [#883](https://github.com/groupsky/ya-modbus/issues/883)

# [0.21.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.20.0...@ya-modbus/cli@0.21.0) (2026-12-02)

### Features

- **cli:** show enum labels in read output ([#841](https://github.com/groupsky/ya-modbus/issues/841)) ([82d271c](https://github.com/groupsky/ya-modbus/commit/82d271cb2787eeefc061eb9745524c229d284e25)), closes [#792](https://github.com/groupsky/ya-modbus/issues/792) [#815](https://github.com/groupsky/ya-modbus/issues/815) [#792](https://github.com/groupsky/ya-modbus/issues/792)

# [0.20.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.19.0...@ya-modbus/cli@0.20.0) (2026-12-01)

### Bug Fixes

- **release:** link breaking changelog entries to commits ([#827](https://github.com/groupsky/ya-modbus/issues/827)) ([7b6b698](https://github.com/groupsky/ya-modbus/commit/7b6b69860ec25f4a9b0a1c66754ee01f1f0923b6)), closes [#761](https://github.com/groupsky/ya-modbus/issues/761)

### Features

- **cli:** show request details in verbose retry logs ([#838](https://github.com/groupsky/ya-modbus/issues/838)) ([26a49a9](https://github.com/groupsky/ya-modbus/commit/26a49a9362672630f95fa8edaaaf71e18a56ade3)), closes [#791](https://github.com/groupsky/ya-modbus/issues/791)

# [0.19.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.7...@ya-modbus/cli@0.19.0) (2026-11-30)

- fix(cli)!: remove deprecated performance.operations from read --format json (#823) ([edcd02f](https://github.com/groupsky/ya-modbus/commit/edcd02f3fef32fa96388801dc7061acbfb310808)), closes [#823](https://github.com/groupsky/ya-modbus/issues/823) [#815](https://github.com/groupsky/ya-modbus/issues/815) [#744](https://github.com/groupsky/ya-modbus/issues/744)

### BREAKING CHANGES

- JSON output from ya-modbus read --format json no longer includes performance.operations. Use performance.dataPoints instead.

## [0.18.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.6...@ya-modbus/cli@0.18.7) (2026-11-28)

**Note:** Version bump only for package @ya-modbus/cli

## [0.18.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.5...@ya-modbus/cli@0.18.6) (2026-11-16)

**Note:** Version bump only for package @ya-modbus/cli

## [0.18.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.4...@ya-modbus/cli@0.18.5) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/cli

## [0.18.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.3...@ya-modbus/cli@0.18.4) (2026-11-11)

**Note:** Version bump only for package @ya-modbus/cli

## [0.18.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.2...@ya-modbus/cli@0.18.3) (2026-11-10)

### Bug Fixes

- **cli:** reject number flags that are not whole numbers ([#764](https://github.com/groupsky/ya-modbus/issues/764)) ([395108d](https://github.com/groupsky/ya-modbus/commit/395108d4d47ba08f93c2ad03d17554cbee32ed34)), closes [#737](https://github.com/groupsky/ya-modbus/issues/737)

## [0.18.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.1...@ya-modbus/cli@0.18.2) (2026-11-10)

**Note:** Version bump only for package @ya-modbus/cli

## [0.18.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.18.0...@ya-modbus/cli@0.18.1) (2026-11-10)

**Note:** Version bump only for package @ya-modbus/cli

# [0.18.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.17.1...@ya-modbus/cli@0.18.0) (2026-11-09)

- fix(cli)!: -h shows help on read and write (#746) ([53246c6](https://github.com/groupsky/ya-modbus/commit/53246c6a5868da5a335a189dc1470cb1def92be7)), closes [#746](https://github.com/groupsky/ya-modbus/issues/746) [#615](https://github.com/groupsky/ya-modbus/issues/615)

### BREAKING CHANGES

- -h is no longer the short form of --host on read and write.
  Use --host instead.

## [0.17.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.17.0...@ya-modbus/cli@0.17.1) (2026-11-09)

**Note:** Version bump only for package @ya-modbus/cli

# [0.17.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.16.1...@ya-modbus/cli@0.17.0) (2026-11-08)

### Features

- **cli:** read prints the values it got and lists the failed data points ([#745](https://github.com/groupsky/ya-modbus/issues/745)) ([800cb2f](https://github.com/groupsky/ya-modbus/commit/800cb2f5dc16a325ad9b2f9af79a5c57cd1bbaa7)), closes [#606](https://github.com/groupsky/ya-modbus/issues/606)

## [0.16.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.16.0...@ya-modbus/cli@0.16.1) (2026-11-08)

### Bug Fixes

- **cli:** count Modbus requests, not data points, in the read performance output ([#743](https://github.com/groupsky/ya-modbus/issues/743)) ([3520048](https://github.com/groupsky/ya-modbus/commit/352004829cd972fde6553ae6489adc44d42d0cd7)), closes [#608](https://github.com/groupsky/ya-modbus/issues/608)

# [0.16.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.15.3...@ya-modbus/cli@0.16.0) (2026-11-04)

### Features

- set request attempts and retry delay from the CLI and the bridge config ([#736](https://github.com/groupsky/ya-modbus/issues/736)) ([42963d0](https://github.com/groupsky/ya-modbus/commit/42963d0ea295a073bb731f08ad0d436c6c3616bf)), closes [#624](https://github.com/groupsky/ya-modbus/issues/624)

## [0.15.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.15.2...@ya-modbus/cli@0.15.3) (2026-11-02)

**Note:** Version bump only for package @ya-modbus/cli

## [0.15.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.15.1...@ya-modbus/cli@0.15.2) (2026-10-20)

**Note:** Version bump only for package @ya-modbus/cli

## [0.15.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.15.0...@ya-modbus/cli@0.15.1) (2026-10-15)

**Note:** Version bump only for package @ya-modbus/cli

# [0.15.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.14.4...@ya-modbus/cli@0.15.0) (2026-10-15)

### Features

- **transport:** name port, slave, function and registers in request errors ([#648](https://github.com/groupsky/ya-modbus/issues/648)) ([48f185c](https://github.com/groupsky/ya-modbus/commit/48f185c0ab2a149f8611055882a101713f0be707)), closes [#605](https://github.com/groupsky/ya-modbus/issues/605)

## [0.14.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.14.3...@ya-modbus/cli@0.14.4) (2026-10-15)

### Bug Fixes

- **cli:** use the driver default slave ID when --slave-id is not given ([#644](https://github.com/groupsky/ya-modbus/issues/644)) ([513040d](https://github.com/groupsky/ya-modbus/commit/513040d1690b4530c6581bd7f06b825fccdc2cda)), closes [#632](https://github.com/groupsky/ya-modbus/issues/632)

## [0.14.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.14.2...@ya-modbus/cli@0.14.3) (2026-10-15)

### Bug Fixes

- **deps:** require Node.js 22.12.0, the first version that can require() ESM ([#643](https://github.com/groupsky/ya-modbus/issues/643)) ([d3b0e4e](https://github.com/groupsky/ya-modbus/commit/d3b0e4e5137dda244d2e7fce47033992a6ef24d3)), closes [#641](https://github.com/groupsky/ya-modbus/issues/641)

## [0.14.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.14.1...@ya-modbus/cli@0.14.2) (2026-10-14)

**Note:** Version bump only for package @ya-modbus/cli

## [0.14.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.14.0...@ya-modbus/cli@0.14.1) (2026-10-14)

### Bug Fixes

- exclude Node.js 26.4+ in engines and warn about it for serial devices ([#636](https://github.com/groupsky/ya-modbus/issues/636)) ([8c46664](https://github.com/groupsky/ya-modbus/commit/8c46664bdffd90181e6dad4fb6a7fc31ef9fdcc0)), closes [#622](https://github.com/groupsky/ya-modbus/issues/622)

# [0.14.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.7...@ya-modbus/cli@0.14.0) (2026-10-14)

### Bug Fixes

- **driver-xymd1:** read temperature as signed and default to 8N1 ([#635](https://github.com/groupsky/ya-modbus/issues/635)) ([b0c2641](https://github.com/groupsky/ya-modbus/commit/b0c2641edc1bcb38e572fb95abcd3faca3ba1da0)), closes [#609](https://github.com/groupsky/ya-modbus/issues/609) [#628](https://github.com/groupsky/ya-modbus/issues/628)
- **mqtt-bridge:** use the driver's default serial settings and reject unsupported ones ([#627](https://github.com/groupsky/ya-modbus/issues/627)) ([334a908](https://github.com/groupsky/ya-modbus/commit/334a9081cc4fbd85a0efced82d4e632eb2c7a524)), closes [#609](https://github.com/groupsky/ya-modbus/issues/609)

### Features

- add unscoped npx wrapper packages ([#536](https://github.com/groupsky/ya-modbus/issues/536)) ([ab299d0](https://github.com/groupsky/ya-modbus/commit/ab299d0f36d9288c1c124f1cf8993d4e27101494)), closes [#153](https://github.com/groupsky/ya-modbus/issues/153)

### BREAKING CHANGES

- **mqtt-bridge:** in mqtt-bridge, a device config without parity used to get "none" and now gets the driver default. Set "parity": "none" to keep the old behavior. A serial setting the driver does not support now stops startup.
- **driver-xymd1:** DEFAULT_CONFIG.parity of @ya-modbus/driver-xymd1 is now 'none' (9600 8N1) instead of 'even'. If you relied on the old even default, set parity even yourself.

## [0.13.7](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.6...@ya-modbus/cli@0.13.7) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.13.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.5...@ya-modbus/cli@0.13.6) (2026-10-12)

### Bug Fixes

- declare tslib for packages whose builds import it ([#595](https://github.com/groupsky/ya-modbus/issues/595)) ([3de61d4](https://github.com/groupsky/ya-modbus/commit/3de61d4059f3263f20cf443cfa418f7d6998012d)), closes [#564](https://github.com/groupsky/ya-modbus/issues/564)

## [0.13.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.4...@ya-modbus/cli@0.13.5) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.13.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.3...@ya-modbus/cli@0.13.4) (2026-10-12)

### Bug Fixes

- **cli:** do not count gateway exceptions as devices in discover ([#591](https://github.com/groupsky/ya-modbus/issues/591)) ([af1a97a](https://github.com/groupsky/ya-modbus/commit/af1a97a58dc08807d2a68a015e3916841112931f)), closes [#583](https://github.com/groupsky/ya-modbus/issues/583)

## [0.13.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.2...@ya-modbus/cli@0.13.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.13.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.1...@ya-modbus/cli@0.13.2) (2026-10-12)

### Bug Fixes

- **transport:** time out TCP connects that get no answer ([#588](https://github.com/groupsky/ya-modbus/issues/588)) ([2eeaf08](https://github.com/groupsky/ya-modbus/commit/2eeaf08e1c04c17953591bb3000a63339823bffc)), closes [#569](https://github.com/groupsky/ya-modbus/issues/569)

## [0.13.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.13.0...@ya-modbus/cli@0.13.1) (2026-10-12)

### Bug Fixes

- **cli:** use current @ya-modbus/driver-* names in help and docs ([#577](https://github.com/groupsky/ya-modbus/issues/577)) ([6367875](https://github.com/groupsky/ya-modbus/commit/6367875ee3a19540624bd3130d18c1787c1b7921)), closes [#566](https://github.com/groupsky/ya-modbus/issues/566)

# [0.13.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.12.0...@ya-modbus/cli@0.13.0) (2026-10-12)

### Features

- **driver-loader:** load local drivers from their package.json entry point ([#581](https://github.com/groupsky/ya-modbus/issues/581)) ([177bb89](https://github.com/groupsky/ya-modbus/commit/177bb89eab449a4ed55fe7ce37695e314cfdd358)), closes [#24](https://github.com/groupsky/ya-modbus/issues/24)

# [0.12.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.11.2...@ya-modbus/cli@0.12.0) (2026-10-12)

### Features

- **driver-loader:** resolve short driver names ([#580](https://github.com/groupsky/ya-modbus/issues/580)) ([1050ab8](https://github.com/groupsky/ya-modbus/commit/1050ab8cb51d73826bf72eb2a10a31bffc98d8a7)), closes [#151](https://github.com/groupsky/ya-modbus/issues/151)

## [0.11.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.11.1...@ya-modbus/cli@0.11.2) (2026-10-12)

### Bug Fixes

- **cli:** declare modbus-serial as a dependency ([#576](https://github.com/groupsky/ya-modbus/issues/576)) ([cebd262](https://github.com/groupsky/ya-modbus/commit/cebd262fd219fab0ef91885e6fbf425e2fdf8e45)), closes [#564](https://github.com/groupsky/ya-modbus/issues/564)

## [0.11.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.11.0...@ya-modbus/cli@0.11.1) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

# [0.11.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.10.3...@ya-modbus/cli@0.11.0) (2026-10-12)

### Features

- **transport:** survive a lost serial port and reopen it after a backoff ([#549](https://github.com/groupsky/ya-modbus/issues/549)) ([b5b3e34](https://github.com/groupsky/ya-modbus/commit/b5b3e34e3f219b6600cd975f98680adebafe3093)), closes [#517](https://github.com/groupsky/ya-modbus/issues/517)

## [0.10.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.10.2...@ya-modbus/cli@0.10.3) (2026-10-12)

### Bug Fixes

- **cli:** reject --port together with --host ([#543](https://github.com/groupsky/ya-modbus/issues/543)) ([7ff8419](https://github.com/groupsky/ya-modbus/commit/7ff841950104a27eb19c58e8fdd484cb92e84e6d)), closes [#288](https://github.com/groupsky/ya-modbus/issues/288) [#291](https://github.com/groupsky/ya-modbus/issues/291)

## [0.10.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.10.1...@ya-modbus/cli@0.10.2) (2026-10-12)

### Bug Fixes

- **transport:** make Modbus TCP work from the CLI and profiler ([#542](https://github.com/groupsky/ya-modbus/issues/542)) ([2aa24ac](https://github.com/groupsky/ya-modbus/commit/2aa24ac1753416c261d05bb8b8b12fccbc10e3e4))

## [0.10.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.10.0...@ya-modbus/cli@0.10.1) (2026-10-12)

### Bug Fixes

- **cli:** read CLI versions from package.json in ESM and CJS builds ([#539](https://github.com/groupsky/ya-modbus/issues/539)) ([f3275f3](https://github.com/groupsky/ya-modbus/commit/f3275f3ab3c0f4019304ca7abb0f0fdecc6faf11)), closes [#256](https://github.com/groupsky/ya-modbus/issues/256)

# [0.10.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.6...@ya-modbus/cli@0.10.0) (2026-10-12)

- feat!: drop Node.js 20 support (#516) ([70002ab](https://github.com/groupsky/ya-modbus/commit/70002ab28155432e0984c67a70d1469fc5be7cb3)), closes [#516](https://github.com/groupsky/ya-modbus/issues/516)

### BREAKING CHANGES

- Node.js 20 is no longer supported. Use Node.js 22 or 24.

## [0.9.6](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.5...@ya-modbus/cli@0.9.6) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.9.5](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.4...@ya-modbus/cli@0.9.5) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.9.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.3...@ya-modbus/cli@0.9.4) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.9.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.2...@ya-modbus/cli@0.9.3) (2026-10-12)

**Note:** Version bump only for package @ya-modbus/cli

## [0.9.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.1...@ya-modbus/cli@0.9.2) (2026-02-11)

**Note:** Version bump only for package @ya-modbus/cli

## [0.9.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.9.0...@ya-modbus/cli@0.9.1) (2026-02-11)

### Bug Fixes

- **build:** set executable permissions on CLI bin files ([#359](https://github.com/groupsky/ya-modbus/issues/359)) ([f8111af](https://github.com/groupsky/ya-modbus/commit/f8111af3a00a4ae5bd1fd01df2b89a9ac7c8c6a9)), closes [#37583](https://github.com/groupsky/ya-modbus/issues/37583) [#16257](https://github.com/groupsky/ya-modbus/issues/16257) [#26060](https://github.com/groupsky/ya-modbus/issues/26060) [#360](https://github.com/groupsky/ya-modbus/issues/360) [#361](https://github.com/groupsky/ya-modbus/issues/361)

# [0.9.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.8.0...@ya-modbus/cli@0.9.0) (2026-02-08)

### Features

- **cli:** add --parity and --baud-rate filters to discover command ([#332](https://github.com/groupsky/ya-modbus/issues/332)) ([85beba8](https://github.com/groupsky/ya-modbus/commit/85beba8de2db2eb65e10905c2d8e8e3efe44150d))

# [0.8.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.7.1...@ya-modbus/cli@0.8.0) (2026-02-08)

### Features

- **cli:** add --id option to discover command for slave ID filtering ([#321](https://github.com/groupsky/ya-modbus/issues/321)) ([735a9cb](https://github.com/groupsky/ya-modbus/commit/735a9cb5e440741e2a339fe3ab3ff97faa4cc537)), closes [#326](https://github.com/groupsky/ya-modbus/issues/326) [#328](https://github.com/groupsky/ya-modbus/issues/328) [#329](https://github.com/groupsky/ya-modbus/issues/329) [#330](https://github.com/groupsky/ya-modbus/issues/330) [#331](https://github.com/groupsky/ya-modbus/issues/331)

## [0.7.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.7.0...@ya-modbus/cli@0.7.1) (2026-02-06)

**Note:** Version bump only for package @ya-modbus/cli

# [0.7.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.6.0...@ya-modbus/cli@0.7.0) (2026-01-11)

### Features

- **build:** add dual CommonJS/ESM package support ([#187](https://github.com/groupsky/ya-modbus/issues/187)) ([3d78130](https://github.com/groupsky/ya-modbus/commit/3d781304d42edba335cdc320ba25275f3b4ea6c9))

# 0.6.0 (2026-01-04)

### Bug Fixes

- **cli:** address review feedback for implicit driver detection ([46f1c66](https://github.com/groupsky/ya-modbus/commit/46f1c6675cb66d6af5c4ec891f8b75f99cc5af43))
- **driver-xymd1:** update valid baud rates to 9600, 14400, and 19200 ([#47](https://github.com/groupsky/ya-modbus/issues/47)) ([b1bcfae](https://github.com/groupsky/ya-modbus/commit/b1bcfae012b23f361c9833d87ab4abbcdef33fc5))
- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([e4ba4fd](https://github.com/groupsky/ya-modbus/commit/e4ba4fdc61c8695c3ab0b9504ef340d19861c599)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([aa2be6a](https://github.com/groupsky/ya-modbus/commit/aa2be6ae998f4443774b43507e7991601ec3068a))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([60ea209](https://github.com/groupsky/ya-modbus/commit/60ea2091cbb350b0f474dc45d3ab33177b050764))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([228ae2b](https://github.com/groupsky/ya-modbus/commit/228ae2b4da0c433e475825d068202efd3f0d3a5a)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Features

- **cli:** add cross-validation for driver DEFAULT_CONFIG vs SUPPORTED_CONFIG ([#77](https://github.com/groupsky/ya-modbus/issues/77)) ([392ca3f](https://github.com/groupsky/ya-modbus/commit/392ca3fbc3d3a6e057eac6b2e8529da0573d1ac2)), closes [#56](https://github.com/groupsky/ya-modbus/issues/56)
- **cli:** add driver DEFAULT_CONFIG and SUPPORTED_CONFIG support ([#54](https://github.com/groupsky/ya-modbus/issues/54)) ([a41ddf0](https://github.com/groupsky/ya-modbus/commit/a41ddf0ee439b9ecd5a2e069af9055deb9fc074f)), closes [#51](https://github.com/groupsky/ya-modbus/issues/51) [56-#60](https://github.com/56-/issues/60) [#51](https://github.com/groupsky/ya-modbus/issues/51)
- **cli:** Add interactive CLI tool for testing Modbus device drivers ([#17](https://github.com/groupsky/ya-modbus/issues/17)) ([41a5083](https://github.com/groupsky/ya-modbus/commit/41a5083d813fa2e75ed14ce7d1b042e56f55e33a))
- **cli:** add Modbus RTU device discovery command ([#67](https://github.com/groupsky/ya-modbus/issues/67)) ([9b3fe7d](https://github.com/groupsky/ya-modbus/commit/9b3fe7d10a6e58435f27e3ffeed884e8256532a8))
- **cli:** improve help organization with option and command groups ([#70](https://github.com/groupsky/ya-modbus/issues/70)) ([6c2b9a3](https://github.com/groupsky/ya-modbus/commit/6c2b9a3d90e63669ad06b52ddaa1a2c6cc67feda))
- **cli:** unify driver loading with implicit local detection ([b53a4a0](https://github.com/groupsky/ya-modbus/commit/b53a4a06b3a7a999844a88536d2ce9a7972f0149)), closes [#76](https://github.com/groupsky/ya-modbus/issues/76)
- **drivers:** add multi-device driver support ([#75](https://github.com/groupsky/ya-modbus/issues/75)) ([d52173b](https://github.com/groupsky/ya-modbus/commit/d52173bdeb02ce54b7048978e404245fecba5efb))
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([3db7542](https://github.com/groupsky/ya-modbus/commit/3db7542ddbb7bb150b4deab50d5c96e5d668c852))
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([aea6946](https://github.com/groupsky/ya-modbus/commit/aea6946b40f502ff630c7a0ec599088899c30a90)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)

### Reverts

- Revert "chore(release): publish packages" ([a6d080d](https://github.com/groupsky/ya-modbus/commit/a6d080deeacf306f4911b6d78eab05dac8bfa7a7))

## [0.5.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/cli@0.5.0...@ya-modbus/cli@0.5.1) (2026-01-04)

**Note:** Version bump only for package @ya-modbus/cli

# 0.5.0 (2026-01-04)

### Bug Fixes

- **cli:** address review feedback for implicit driver detection ([d8eb571](https://github.com/groupsky/ya-modbus/commit/d8eb5716972ef3fea3fda1c92d37d69c6b0c263a))
- **driver-xymd1:** update valid baud rates to 9600, 14400, and 19200 ([#47](https://github.com/groupsky/ya-modbus/issues/47)) ([d4460ed](https://github.com/groupsky/ya-modbus/commit/d4460ed8dfbf8312cc87fee994a94e7b5a94bdbb))
- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([d3e027b](https://github.com/groupsky/ya-modbus/commit/d3e027bc75822d970f63733c4d069508a020122a)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([98d6fd6](https://github.com/groupsky/ya-modbus/commit/98d6fd666322fb647390d851c43ba0cd8a02486d))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([8cbd4ba](https://github.com/groupsky/ya-modbus/commit/8cbd4baf9c140c8ef10080947ddd566014f32c77))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([ba85dd9](https://github.com/groupsky/ya-modbus/commit/ba85dd9518f85705bc3f87349b097f004a0e90a1)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)

### Features

- **cli:** add cross-validation for driver DEFAULT_CONFIG vs SUPPORTED_CONFIG ([#77](https://github.com/groupsky/ya-modbus/issues/77)) ([b904299](https://github.com/groupsky/ya-modbus/commit/b90429994fdd7a4a81605f74069773e84372ebb9)), closes [#56](https://github.com/groupsky/ya-modbus/issues/56)
- **cli:** add driver DEFAULT_CONFIG and SUPPORTED_CONFIG support ([#54](https://github.com/groupsky/ya-modbus/issues/54)) ([e6b4314](https://github.com/groupsky/ya-modbus/commit/e6b4314bf2b9339aeed9c94adedd8b2bcdfe89ea)), closes [#51](https://github.com/groupsky/ya-modbus/issues/51) [56-#60](https://github.com/56-/issues/60) [#51](https://github.com/groupsky/ya-modbus/issues/51)
- **cli:** Add interactive CLI tool for testing Modbus device drivers ([#17](https://github.com/groupsky/ya-modbus/issues/17)) ([0d86dd3](https://github.com/groupsky/ya-modbus/commit/0d86dd3da8ab391bf3246d3b01dc1457846b6301))
- **cli:** add Modbus RTU device discovery command ([#67](https://github.com/groupsky/ya-modbus/issues/67)) ([6ce339d](https://github.com/groupsky/ya-modbus/commit/6ce339d3d4d42a5af3502d4bb9754cae0b672940))
- **cli:** improve help organization with option and command groups ([#70](https://github.com/groupsky/ya-modbus/issues/70)) ([63b0dc0](https://github.com/groupsky/ya-modbus/commit/63b0dc0eebcc4cb6ee6cf5d79fc0f8d64d138eda))
- **cli:** unify driver loading with implicit local detection ([b3544d4](https://github.com/groupsky/ya-modbus/commit/b3544d4a83c58edba78a5e7440bdda410a72f52f)), closes [#76](https://github.com/groupsky/ya-modbus/issues/76)
- **drivers:** add multi-device driver support ([#75](https://github.com/groupsky/ya-modbus/issues/75)) ([eed4ed9](https://github.com/groupsky/ya-modbus/commit/eed4ed9f226453c9a5e1a782d0b89a52f324b85b))
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([fcaf40a](https://github.com/groupsky/ya-modbus/commit/fcaf40a63452ecce09e82b397d448652354ecd16))
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([b3153bf](https://github.com/groupsky/ya-modbus/commit/b3153bf7a05fdfcab41d896cfdac64fd2defe107)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)

### Reverts

- Revert "chore(release): publish packages" ([b613837](https://github.com/groupsky/ya-modbus/commit/b6138375978fdebfd57e645367f3fc8011f0452f))
