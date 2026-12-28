# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.10.4](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.10.3...@ya-modbus/driver-types@0.10.4) (2026-12-28)

### Bug Fixes

* **driver-autonics-tf3:** read the settings once and again after a write ([#1025](https://github.com/groupsky/ya-modbus/issues/1025)) ([283ee76](https://github.com/groupsky/ya-modbus/commit/283ee7687be1ffad16cf213047ab1efe3da9bb96)), closes [#1024](https://github.com/groupsky/ya-modbus/issues/1024)

## [0.10.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.10.2...@ya-modbus/driver-types@0.10.3) (2026-12-24)

### Bug Fixes

* leave the build info of tsc out of the npm packages ([#935](https://github.com/groupsky/ya-modbus/issues/935)) ([960cb4a](https://github.com/groupsky/ya-modbus/commit/960cb4a5a114a31b5216955a7d7c31a8e3078f0d)), closes [#714](https://github.com/groupsky/ya-modbus/issues/714)

## [0.10.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.10.1...@ya-modbus/driver-types@0.10.2) (2026-12-23)

### Bug Fixes

* **transport:** reject NaN in writeSingleRegister before the request ([#910](https://github.com/groupsky/ya-modbus/issues/910)) ([5e01798](https://github.com/groupsky/ya-modbus/commit/5e01798598fad9b1cb1e2fa322cd2629bae3f18c)), closes [#899](https://github.com/groupsky/ya-modbus/issues/899)

## [0.10.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.10.0...@ya-modbus/driver-types@0.10.1) (2026-11-28)

**Note:** Version bump only for package @ya-modbus/driver-types

# [0.10.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.9.0...@ya-modbus/driver-types@0.10.0) (2026-11-11)

### Features

- **driver-types:** add 'MΩ' to Unit ([#775](https://github.com/groupsky/ya-modbus/issues/775)) ([9cb603c](https://github.com/groupsky/ya-modbus/commit/9cb603c86c66d5069ccaa9aae2d5805c1dd3634b)), closes [#719](https://github.com/groupsky/ya-modbus/issues/719)

# [0.9.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.8.3...@ya-modbus/driver-types@0.9.0) (2026-11-11)

### Features

- **driver-types:** add 'ms' to Unit ([#773](https://github.com/groupsky/ya-modbus/issues/773)) ([573b8ac](https://github.com/groupsky/ya-modbus/commit/573b8ac525e3a1181f16a774393f0bb3b4aa76a2)), closes [#713](https://github.com/groupsky/ya-modbus/issues/713)

## [0.8.3](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.8.2...@ya-modbus/driver-types@0.8.3) (2026-10-15)

### Bug Fixes

- **deps:** require Node.js 22.12.0, the first version that can require() ESM ([#643](https://github.com/groupsky/ya-modbus/issues/643)) ([d3b0e4e](https://github.com/groupsky/ya-modbus/commit/d3b0e4e5137dda244d2e7fce47033992a6ef24d3)), closes [#641](https://github.com/groupsky/ya-modbus/issues/641)

## [0.8.2](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.8.1...@ya-modbus/driver-types@0.8.2) (2026-10-14)

### Bug Fixes

- exclude Node.js 26.4+ in engines and warn about it for serial devices ([#636](https://github.com/groupsky/ya-modbus/issues/636)) ([8c46664](https://github.com/groupsky/ya-modbus/commit/8c46664bdffd90181e6dad4fb6a7fc31ef9fdcc0)), closes [#622](https://github.com/groupsky/ya-modbus/issues/622)

## [0.8.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.8.0...@ya-modbus/driver-types@0.8.1) (2026-10-12)

### Bug Fixes

- declare tslib for packages whose builds import it ([#595](https://github.com/groupsky/ya-modbus/issues/595)) ([3de61d4](https://github.com/groupsky/ya-modbus/commit/3de61d4059f3263f20cf443cfa418f7d6998012d)), closes [#564](https://github.com/groupsky/ya-modbus/issues/564)

# [0.8.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.7.1...@ya-modbus/driver-types@0.8.0) (2026-10-12)

- feat!: drop Node.js 20 support (#516) ([70002ab](https://github.com/groupsky/ya-modbus/commit/70002ab28155432e0984c67a70d1469fc5be7cb3)), closes [#516](https://github.com/groupsky/ya-modbus/issues/516)

### BREAKING CHANGES

- Node.js 20 is no longer supported. Use Node.js 22 or 24.

## [0.7.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.7.0...@ya-modbus/driver-types@0.7.1) (2026-02-06)

**Note:** Version bump only for package @ya-modbus/driver-types

# [0.7.0](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.6.0...@ya-modbus/driver-types@0.7.0) (2026-01-11)

### Features

- **build:** add dual CommonJS/ESM package support ([#187](https://github.com/groupsky/ya-modbus/issues/187)) ([3d78130](https://github.com/groupsky/ya-modbus/commit/3d781304d42edba335cdc320ba25275f3b4ea6c9))

# 0.6.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([e4ba4fd](https://github.com/groupsky/ya-modbus/commit/e4ba4fdc61c8695c3ab0b9504ef340d19861c599)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([aa2be6a](https://github.com/groupsky/ya-modbus/commit/aa2be6ae998f4443774b43507e7991601ec3068a))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([60ea209](https://github.com/groupsky/ya-modbus/commit/60ea2091cbb350b0f474dc45d3ab33177b050764))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([228ae2b](https://github.com/groupsky/ya-modbus/commit/228ae2b4da0c433e475825d068202efd3f0d3a5a)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)
- resolve ESLint configuration and linting errors ([5f98109](https://github.com/groupsky/ya-modbus/commit/5f98109e91e6d2045298404e27dc78c3d6792928))
- use tsc --build and add composite to all packages ([6001bfa](https://github.com/groupsky/ya-modbus/commit/6001bfa77c6dd87930604b0e7eb6c342991b3988))

### Features

- add Dependabot with auto-merge and optimize dependencies ([790b31a](https://github.com/groupsky/ya-modbus/commit/790b31aa3282df56517d6d07052204b65c061cdc))
- add XYMD1 temperature/humidity sensor driver ([b657fc9](https://github.com/groupsky/ya-modbus/commit/b657fc9d142a1b7dcf0f0d82b53b415b5ed7f51a))
- **cli:** add driver DEFAULT_CONFIG and SUPPORTED_CONFIG support ([#54](https://github.com/groupsky/ya-modbus/issues/54)) ([a41ddf0](https://github.com/groupsky/ya-modbus/commit/a41ddf0ee439b9ecd5a2e069af9055deb9fc074f)), closes [#51](https://github.com/groupsky/ya-modbus/issues/51) [56-#60](https://github.com/56-/issues/60) [#51](https://github.com/groupsky/ya-modbus/issues/51)
- **cli:** Add interactive CLI tool for testing Modbus device drivers ([#17](https://github.com/groupsky/ya-modbus/issues/17)) ([41a5083](https://github.com/groupsky/ya-modbus/commit/41a5083d813fa2e75ed14ce7d1b042e56f55e33a))
- **driver-types:** add standard types for driver DEFAULT_CONFIG and SUPPORTED_CONFIG ([#52](https://github.com/groupsky/ya-modbus/issues/52)) ([c87b809](https://github.com/groupsky/ya-modbus/commit/c87b809dd07a28d645cb073c32f2954a7398a935)), closes [#51](https://github.com/groupsky/ya-modbus/issues/51) [#48](https://github.com/groupsky/ya-modbus/issues/48) [#49](https://github.com/groupsky/ya-modbus/issues/49) [#50](https://github.com/groupsky/ya-modbus/issues/50) [#51](https://github.com/groupsky/ya-modbus/issues/51)
- **drivers:** add multi-device driver support ([#75](https://github.com/groupsky/ya-modbus/issues/75)) ([d52173b](https://github.com/groupsky/ya-modbus/commit/d52173bdeb02ce54b7048978e404245fecba5efb))
- **drivers:** add NOARK Ex9EM energy meter driver ([#79](https://github.com/groupsky/ya-modbus/issues/79)) ([c022d43](https://github.com/groupsky/ya-modbus/commit/c022d43096e1e3c067cf0285d706aac46cec1740))
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([3db7542](https://github.com/groupsky/ya-modbus/commit/3db7542ddbb7bb150b4deab50d5c96e5d668c852))
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([aea6946](https://github.com/groupsky/ya-modbus/commit/aea6946b40f502ff630c7a0ec599088899c30a90)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)

### Reverts

- Revert "chore(release): publish packages" ([a6d080d](https://github.com/groupsky/ya-modbus/commit/a6d080deeacf306f4911b6d78eab05dac8bfa7a7))

## [0.5.1](https://github.com/groupsky/ya-modbus/compare/@ya-modbus/driver-types@0.5.0...@ya-modbus/driver-types@0.5.1) (2026-01-04)

**Note:** Version bump only for package @ya-modbus/driver-types

# 0.5.0 (2026-01-04)

### Bug Fixes

- enable linting without build and fix monorepo build order ([#129](https://github.com/groupsky/ya-modbus/issues/129)) ([d3e027b](https://github.com/groupsky/ya-modbus/commit/d3e027bc75822d970f63733c4d069508a020122a)), closes [#130](https://github.com/groupsky/ya-modbus/issues/130)
- **release:** bump versions to 0.2.0 to bypass npm 24h block ([#148](https://github.com/groupsky/ya-modbus/issues/148)) ([98d6fd6](https://github.com/groupsky/ya-modbus/commit/98d6fd666322fb647390d851c43ba0cd8a02486d))
- **release:** revert failed release and add missing publishConfig ([#147](https://github.com/groupsky/ya-modbus/issues/147)) ([8cbd4ba](https://github.com/groupsky/ya-modbus/commit/8cbd4baf9c140c8ef10080947ddd566014f32c77))
- **release:** revert failed release and cleanup tags ([#145](https://github.com/groupsky/ya-modbus/issues/145)) ([ba85dd9](https://github.com/groupsky/ya-modbus/commit/ba85dd9518f85705bc3f87349b097f004a0e90a1)), closes [#143](https://github.com/groupsky/ya-modbus/issues/143) [#144](https://github.com/groupsky/ya-modbus/issues/144)
- resolve ESLint configuration and linting errors ([1b782db](https://github.com/groupsky/ya-modbus/commit/1b782dbc9f2b4393987d34e49360db9a33633ddc))
- use tsc --build and add composite to all packages ([03b9752](https://github.com/groupsky/ya-modbus/commit/03b9752a8dae38ef40878f68c8f7d085a562c830))

### Features

- add Dependabot with auto-merge and optimize dependencies ([5386e2d](https://github.com/groupsky/ya-modbus/commit/5386e2deda665ee5491f45b092d7d1eecf7be0ed))
- add XYMD1 temperature/humidity sensor driver ([64404e9](https://github.com/groupsky/ya-modbus/commit/64404e9dd838aa6f6c4589c0997bfbd7bdd52ce1))
- **cli:** add driver DEFAULT_CONFIG and SUPPORTED_CONFIG support ([#54](https://github.com/groupsky/ya-modbus/issues/54)) ([e6b4314](https://github.com/groupsky/ya-modbus/commit/e6b4314bf2b9339aeed9c94adedd8b2bcdfe89ea)), closes [#51](https://github.com/groupsky/ya-modbus/issues/51) [56-#60](https://github.com/56-/issues/60) [#51](https://github.com/groupsky/ya-modbus/issues/51)
- **cli:** Add interactive CLI tool for testing Modbus device drivers ([#17](https://github.com/groupsky/ya-modbus/issues/17)) ([0d86dd3](https://github.com/groupsky/ya-modbus/commit/0d86dd3da8ab391bf3246d3b01dc1457846b6301))
- **driver-types:** add standard types for driver DEFAULT_CONFIG and SUPPORTED_CONFIG ([#52](https://github.com/groupsky/ya-modbus/issues/52)) ([6517c23](https://github.com/groupsky/ya-modbus/commit/6517c2311005b3bb82e21393599c8ec4fe477cda)), closes [#51](https://github.com/groupsky/ya-modbus/issues/51) [#48](https://github.com/groupsky/ya-modbus/issues/48) [#49](https://github.com/groupsky/ya-modbus/issues/49) [#50](https://github.com/groupsky/ya-modbus/issues/50) [#51](https://github.com/groupsky/ya-modbus/issues/51)
- **drivers:** add multi-device driver support ([#75](https://github.com/groupsky/ya-modbus/issues/75)) ([eed4ed9](https://github.com/groupsky/ya-modbus/commit/eed4ed9f226453c9a5e1a782d0b89a52f324b85b))
- **drivers:** add NOARK Ex9EM energy meter driver ([#79](https://github.com/groupsky/ya-modbus/issues/79)) ([4f8133a](https://github.com/groupsky/ya-modbus/commit/4f8133a9352a8a0ce89ee7d0c2247fc4484eb0f0))
- **release:** add Lerna-Lite publishing with pre-release support ([#135](https://github.com/groupsky/ya-modbus/issues/135)) ([fcaf40a](https://github.com/groupsky/ya-modbus/commit/fcaf40a63452ecce09e82b397d448652354ecd16))
- **transport:** extract transport package for code reusability ([#102](https://github.com/groupsky/ya-modbus/issues/102)) ([b3153bf](https://github.com/groupsky/ya-modbus/commit/b3153bf7a05fdfcab41d896cfdac64fd2defe107)), closes [#107](https://github.com/groupsky/ya-modbus/issues/107) [#108](https://github.com/groupsky/ya-modbus/issues/108) [#109](https://github.com/groupsky/ya-modbus/issues/109) [#91](https://github.com/groupsky/ya-modbus/issues/91)

### Reverts

- Revert "chore(release): publish packages" ([b613837](https://github.com/groupsky/ya-modbus/commit/b6138375978fdebfd57e645367f3fc8011f0452f))
