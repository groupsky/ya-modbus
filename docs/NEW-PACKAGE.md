# Creating a New Package

This guide covers the requirements and steps for creating a new package in the monorepo.

## Required Files and Configuration

When creating a new package in `packages/`, you MUST include:

### 1. package.json

Required scripts:

```json
{
  "scripts": {
    "build": "npm run build:esm && npm run build:cjs && npm run build:package-json",
    "build:esm": "../../node_modules/.bin/tsc -p tsconfig.esm.json",
    "build:cjs": "../../node_modules/.bin/tsc -p tsconfig.cjs.json",
    "build:package-json": "echo '{\"type\":\"module\"}' > dist/esm/package.json && echo '{\"type\":\"commonjs\"}' > dist/cjs/package.json",
    "typecheck": "../../node_modules/.bin/tsc --noEmit",
    "clean": "rm -rf dist",
    "test": "jest",
    "lint": "eslint ."
  }
}
```

See `packages/driver-xymd1` for the tsconfig files that these scripts use.

### 2. jest.config.cjs

Create a Jest configuration following the pattern in existing packages:

```javascript
module.exports = {
  displayName: 'your-package-name',
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/../../tsconfig.base.json',
      },
    ],
  },
  moduleNameMapper: {
    '^@ya-modbus/(.*)$': '<rootDir>/../$1/src',
  },
  collectCoverageFrom: [
    '<rootDir>/src/**/*.ts',
    '!<rootDir>/src/**/*.test.ts',
    '!<rootDir>/src/**/*.d.ts',
  ],
  coverageThreshold: {
    global: {
      branches: 95,
      functions: 95,
      lines: 95,
      statements: 95,
    },
  },
}
```

**REQUIRED**: All new packages must set minimum coverage thresholds of **95%** for branches, functions, lines, and statements. This ensures high test quality and prevents regressions.

See `packages/cli/jest.config.cjs` or `packages/driver-xymd1/jest.config.cjs` for reference.

### 3. AGENTS.md

Create an AGENTS.md file with package-specific guidance for AI agents.

**Template structure**:

```markdown
# Package Name - Development Guide

Brief description of the package's purpose.

## Purpose

What this package does and when to use it.

## Key Concepts

Package-specific concepts, patterns, or architecture.

## Common Tasks

Typical development workflows for this package.

## Testing

Package-specific testing patterns or requirements.
```

### 4. README.md

Create a README.md with:

- Package description
- Installation instructions
- Usage examples
- API documentation (if applicable)

## Root Configuration Updates

### Add to Root Jest Configuration

Add the folder name of your package to the `packages` array in `/jest.config.js`:

```javascript
const packages = [
  // ... other packages
  'your-package-name',
]
```

**CRITICAL**: This is required for tests to run when executing `npm test` from the root.

### Add to the Lint Configuration

Add your package to `paths` in `/tsconfig.lint-base.json`. ESLint and the typecheck without a build find the package there.

There is no root `tsconfig.json` to update: `npm run build` and `npm run typecheck` use the tsconfig files of each package.

## Typecheck

In a fresh checkout, after `npm ci`, one command typechecks a package and its tests. It needs no build:

```bash
npx tsc -p packages/your-package-name/tsconfig.lint.json
```

`npm run typecheck` in a package reads the built types of the packages it depends on. Run `npm run build` at the root first. Without it, the typecheck fails with `Cannot find module '@ya-modbus/driver-types'`.

## Verification Checklist

After creating the package:

- [ ] `npm install` completes successfully
- [ ] `npm run build` builds the package
- [ ] `npm run test` from package directory runs tests
- [ ] `npm test` from root discovers and runs package tests
- [ ] Coverage thresholds are set to 95% in jest.config.cjs
- [ ] Tests achieve at least 95% coverage across all metrics
- [ ] `npm run lint` from package directory lints successfully
- [ ] `npm run lint` from root includes the package
- [ ] README.md contains essential usage information
- [ ] `npm run validate:packages` passes (validates exports and types)
- [ ] `npm run validate:dist-imports` passes (built files import only declared packages, including `tslib`)

## First-Time NPM Publishing

When publishing a new package to npm for the first time, you MUST publish manually before automated releases will work. This is due to a "chicken and egg" problem with npm trusted publishers:

- Trusted publishers require the package to already exist on npm
- The package doesn't exist until you publish it
- **Solution**: Manual first publish → configure trusted publisher → automation works

### Quick Steps

1. **Manual first publish** from package directory:

   ```bash
   npm login
   npm run build  # skip for bin-only wrappers, they have no build script
   npm publish --access public
   ```

2. **Configure trusted publisher** on npm:
   - Go to package settings on npm.com
   - Add trusted publisher with: owner=`<github-owner>`, repo=`<repo-name>`, workflow=`release.yml`, environment=`npm`
   - Allow direct publishing (`npm publish`), see [PUBLISHING-SETUP.md](PUBLISHING-SETUP.md#step-2-configure-trusted-publisher)

3. **Verify** by opening a PR to trigger preview packages via pkg.pr.new, then merging. The next daily run releases the package, or start one by hand (see [Release Process](RELEASE-PROCESS.md#release-now))

See [PUBLISHING-SETUP.md](PUBLISHING-SETUP.md#first-time-package-publishing) for detailed instructions.

## Common Patterns

### TypeScript Configuration

Packages typically extend the base tsconfig:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "."
  },
  "include": ["src"]
}
```

**IMPORTANT:** Always use `rootDir: "."` (not `"src"`). This ensures consistent output structure across all packages and prevents configuration errors when adding bin executables later.

### Engine Requirements

All packages MUST specify the Node.js engine requirement:

```json
{
  "engines": {
    "node": ">=22.12.0 <26.4.0"
  }
}
```

The upper bound excludes Node.js 26.4 and newer, on which serial (RTU) requests time out ([#507](https://github.com/groupsky/ya-modbus/issues/507)).

### Module Resolution

For ESM packages, set in package.json:

```json
{
  "type": "module"
}
```

### Internal Dependencies

Reference other workspace packages:

```json
{
  "dependencies": {
    "@ya-modbus/driver-types": "^0.8.0"
  },
  "devDependencies": {
    "@ya-modbus/cli": "*",
    "@ya-modbus/emulator": "*"
  }
}
```

- `dependencies`: a caret range of the current version. The release updates it, and a new version of the dependency also releases your package.
- `devDependencies`: always `*`. The release does not update these ranges, and a new version of a development dependency does not release your package.

`npm run test:ci` fails when a workspace package in `devDependencies` has another range. See [Dependent Packages](RELEASE-PROCESS.md#dependent-packages) for the reasons.

## Package Types

### Driver Package

Device driver packages use scoped naming: `@ya-modbus/driver-<device>`

The package folder should be named `driver-<device>` (e.g., `packages/driver-xymd1`).

**Required exports**:

1. **createDriver function**: Main driver factory function

**Recommended exports**:

1. **DEFAULT_CONFIG constant**: Factory-default device configuration

   ```typescript
   import type { DefaultSerialConfig } from '@ya-modbus/driver-types'

   export const DEFAULT_CONFIG = {
     baudRate: 9600,
     parity: 'even',
     dataBits: 8,
     stopBits: 1,
     defaultAddress: 1,
   } as const satisfies DefaultSerialConfig
   ```

   For Modbus TCP devices, use `DefaultTCPConfig`:

   ```typescript
   import type { DefaultTCPConfig } from '@ya-modbus/driver-types'

   export const DEFAULT_CONFIG = {
     defaultAddress: 1,
     defaultPort: 502,
   } as const satisfies DefaultTCPConfig
   ```

2. **Supported configuration values**: Export device-specific supported configuration values

   ```typescript
   import type { SupportedSerialConfig } from '@ya-modbus/driver-types'

   export const SUPPORTED_CONFIG = {
     validBaudRates: [9600, 14400, 19200],
     validParity: ['even', 'none'],
     validDataBits: [8],
     validStopBits: [1],
     validAddressRange: [1, 247],
   } as const satisfies SupportedSerialConfig
   ```

   Only include the properties that are device-specific. Omit properties if your device supports standard values (e.g., omit `validParity` if supporting all standard parity settings).

   For Modbus TCP devices, use `SupportedTCPConfig`:

   ```typescript
   import type { SupportedTCPConfig } from '@ya-modbus/driver-types'

   export const SUPPORTED_CONFIG = {
     validPorts: [502],
     validAddressRange: [1, 247],
   } as const satisfies SupportedTCPConfig
   ```

**Benefits**:

- Makes device specifications discoverable via code completion
- Reduces configuration errors
- Provides single source of truth for defaults
- Enables DRY compliance in tests
- Type-safe with TypeScript `as const`

**Documentation recommendations** (if implementing DEFAULT_CONFIG):

- File header comment should reference DEFAULT_CONFIG instead of duplicating values
- README should include example using DEFAULT_CONFIG
- Add JSDoc with usage example on DEFAULT_CONFIG constant

**Testing recommendations** (if implementing both DEFAULT_CONFIG and SUPPORTED_CONFIG):

Add cross-validation tests to ensure DEFAULT_CONFIG values are within SUPPORTED_CONFIG constraints:

```typescript
describe('Configuration consistency', () => {
  it('should include DEFAULT_CONFIG baud rate in valid baud rates', () => {
    expect(SUPPORTED_CONFIG.validBaudRates).toContain(DEFAULT_CONFIG.baudRate)
  })

  it('should include DEFAULT_CONFIG parity in valid parity options', () => {
    expect(SUPPORTED_CONFIG.validParity).toContain(DEFAULT_CONFIG.parity)
  })

  it('should include DEFAULT_CONFIG address in valid address range', () => {
    const [min, max] = SUPPORTED_CONFIG.validAddressRange
    expect(DEFAULT_CONFIG.defaultAddress).toBeGreaterThanOrEqual(min)
    expect(DEFAULT_CONFIG.defaultAddress).toBeLessThanOrEqual(max)
  })
})
```

This pattern ensures the factory defaults are always valid according to the device's supported values.

See `packages/driver-xymd1` for reference implementation.

### CLI Package

CLI packages expose executable commands via the npm `bin` field.

**Required configuration**:

```json
{
  "bin": {
    "command-name": "./dist/esm/bin/command.js"
  }
}
```

**Required structure**:

- `bin/` directory with executable TypeScript source files
- Each bin file MUST start with shebang: `#!/usr/bin/env node`
- TypeScript config MUST use `"rootDir": "."` to include both `src` and `bin`
- Build script MUST set executable permissions after compilation

**Example build script**:

```json
{
  "scripts": {
    "build": "npm run build:esm && npm run build:cjs && npm run build:package-json && chmod +x dist/esm/bin/*.js dist/cjs/bin/*.js"
  }
}
```

**Why chmod is required**: TypeScript's `tsc` compiler does not preserve executable permissions on output files. The build script must explicitly set permissions after compilation.

**Reference implementations**:

- `packages/cli` - Main CLI tool
- `packages/device-profiler` - Profiling CLI
- `packages/mqtt-bridge` - Bridge CLI

See `docs/agents/package-creation.md` for technical details on CLI package structure.

### npx Wrapper Package

Unscoped packages that contain only a launcher, so `npx ya-modbus` works for a scoped CLI package. They need no tsconfig, jest config or build step.

See `docs/agents/package-creation.md` (Bin-only Wrapper Packages) and `packages/ya-modbus` for the structure.

### Utility Package

Utility packages should use scoped naming: `@ya-modbus/<name>`

Examples: `@ya-modbus/driver-types`, `@ya-modbus/transport`

## Getting Help

- See existing packages for reference implementations
