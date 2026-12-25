#!/usr/bin/env node

/**
 * ES Module Consumer Test
 *
 * Verifies that ya-modbus packages can be consumed in ESM projects
 * with native import statements.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { program } from '@ya-modbus/cli'
import { scanRegisters } from '@ya-modbus/device-profiler'
import {
  createDriver as createEx9emDriver,
  DEFAULT_CONFIG as EX9EM_CONFIG,
} from '@ya-modbus/driver-ex9em'
import { clearDriverCache, DriverNotBuiltError, loadDriver } from '@ya-modbus/driver-loader'
import { createDriver as createBac002Driver } from '@ya-modbus/driver-bac002'
import { createDriver as createDds024mrDriver } from '@ya-modbus/driver-dds024mr'
import { createDriver as createOrWe514Driver } from '@ya-modbus/driver-or-we-514'
import { createDriver as createAutonicsTf3Driver } from '@ya-modbus/driver-autonics-tf3'
import { createDriver as createDds519mrDriver } from '@ya-modbus/driver-dds519mr'
import { createDriver as createMicrosystSr04Driver } from '@ya-modbus/driver-microsyst-sr04'
import { createDriver as createOrWe516Driver } from '@ya-modbus/driver-or-we-516'
import { createDriver as createOrWe526Driver } from '@ya-modbus/driver-or-we-526'
import { createDriver as createAsparMod16roDriver } from '@ya-modbus/driver-aspar-mod-16ro'
import { createDriver as createMbsl32diDriver } from '@ya-modbus/driver-mbsl32di'
import { createDriver as createSpm01rDriver } from '@ya-modbus/driver-spm01r'
import { readScaledUInt16BE, createEnumValidator } from '@ya-modbus/driver-sdk'
import { createDriver as createSdm630Driver } from '@ya-modbus/driver-sdm630'
import { createDriver as createSun2000Driver } from '@ya-modbus/driver-sun2000'
import { createDriver as createXYMD1Driver, DEFAULT_CONFIG } from '@ya-modbus/driver-xymd1'
import { ModbusEmulator } from '@ya-modbus/emulator'
import { createBridge } from '@ya-modbus/mqtt-bridge'
import { createTransport, createRTUTransport } from '@ya-modbus/transport'

// The whole module objects, to check that no package has a default export
import * as cli from '@ya-modbus/cli'
import * as deviceProfiler from '@ya-modbus/device-profiler'
import * as driverBac002 from '@ya-modbus/driver-bac002'
import * as driverEx9em from '@ya-modbus/driver-ex9em'
import * as driverLoader from '@ya-modbus/driver-loader'
import * as driverDds024mr from '@ya-modbus/driver-dds024mr'
import * as driverOrWe514 from '@ya-modbus/driver-or-we-514'
import * as driverAutonicsTf3 from '@ya-modbus/driver-autonics-tf3'
import * as driverDds519mr from '@ya-modbus/driver-dds519mr'
import * as driverMicrosystSr04 from '@ya-modbus/driver-microsyst-sr04'
import * as driverOrWe516 from '@ya-modbus/driver-or-we-516'
import * as driverOrWe526 from '@ya-modbus/driver-or-we-526'
import * as driverAsparMod16ro from '@ya-modbus/driver-aspar-mod-16ro'
import * as driverMbsl32di from '@ya-modbus/driver-mbsl32di'
import * as driverSpm01r from '@ya-modbus/driver-spm01r'
import * as driverSdk from '@ya-modbus/driver-sdk'
import * as driverSdm630 from '@ya-modbus/driver-sdm630'
import * as driverSun2000 from '@ya-modbus/driver-sun2000'
import * as driverXymd1 from '@ya-modbus/driver-xymd1'
import * as emulator from '@ya-modbus/emulator'
import * as mqttBridge from '@ya-modbus/mqtt-bridge'
import * as transport from '@ya-modbus/transport'

async function main() {
  console.log('Testing ES Module imports...\n')

  // Test all packages loaded
  const imports = {
    program,
    scanRegisters,
    createEx9emDriver,
    createBac002Driver,
    loadDriver,
    createDds024mrDriver,
    createDds519mrDriver,
    createMicrosystSr04Driver,
    createSdm630Driver,
    createSun2000Driver,
    createOrWe514Driver,
    createAutonicsTf3Driver,
    createOrWe516Driver,
    createOrWe526Driver,
    createAsparMod16roDriver,
    createMbsl32diDriver,
    createSpm01rDriver,
    readScaledUInt16BE,
    createXYMD1Driver,
    ModbusEmulator,
    createBridge,
    createTransport,
  }

  for (const [name, value] of Object.entries(imports)) {
    if (value === undefined) {
      console.error(`❌ Failed: ${name} is undefined`)
      process.exit(1)
    }
  }
  console.log('✓ All packages imported successfully')

  const modules = {
    cli,
    deviceProfiler,
    driverBac002,
    driverEx9em,
    driverLoader,
    driverDds024mr,
    driverOrWe514,
    driverAutonicsTf3,
    driverDds519mr,
    driverMicrosystSr04,
    driverOrWe516,
    driverOrWe526,
    driverAsparMod16ro,
    driverMbsl32di,
    driverSpm01r,
    driverSdk,
    driverSdm630,
    driverSun2000,
    driverXymd1,
    emulator,
    mqttBridge,
    transport,
  }
  for (const [name, module] of Object.entries(modules)) {
    if ('default' in module) {
      console.error(`❌ Failed: ${name} package has a default export`)
      process.exit(1)
    }
  }
  console.log('✓ No package has a default export')

  // Test named exports from driver-sdk (actual runtime functions)
  if (typeof readScaledUInt16BE !== 'function') {
    console.error('❌ Failed: readScaledUInt16BE is not a function')
    process.exit(1)
  }
  console.log('✓ Named exports from @ya-modbus/driver-sdk work')

  // Test named exports from transport
  if (typeof createTransport !== 'function') {
    console.error('❌ Failed: createTransport is not a function')
    process.exit(1)
  }
  console.log('✓ Named exports from @ya-modbus/transport work')

  // Test driver package exports
  if (typeof createXYMD1Driver !== 'function') {
    console.error('❌ Failed: createDriver is not a function')
    process.exit(1)
  }

  if (!DEFAULT_CONFIG) {
    console.error('❌ Failed: DEFAULT_CONFIG not found')
    process.exit(1)
  }

  // Test other driver (ex9em) exports
  if (typeof createEx9emDriver !== 'function') {
    console.error('❌ Failed: createEx9emDriver is not a function')
    process.exit(1)
  }

  console.log('✓ Driver package exports work')

  // Test driver-loader exports
  if (typeof loadDriver !== 'function') {
    console.error('❌ Failed: loadDriver is not a function')
    process.exit(1)
  }
  console.log('✓ Driver loader exports work')

  // A short name stands for the installed @ya-modbus/driver-<name> package
  const byShortName = await loadDriver({ driverPackage: 'xymd1' })
  if (typeof byShortName.createDriver !== 'function') {
    console.error('❌ Failed: driver loaded by short name has no createDriver')
    process.exit(1)
  }
  console.log('✓ Driver loader finds a driver by its short name')

  // Test emulator exports
  if (typeof ModbusEmulator !== 'function') {
    console.error('❌ Failed: ModbusEmulator is not a function')
    process.exit(1)
  }
  console.log('✓ Emulator exports work')

  // Test device-profiler exports
  if (typeof scanRegisters !== 'function') {
    console.error('❌ Failed: scanRegisters is not a function')
    process.exit(1)
  }
  console.log('✓ Device profiler exports work')

  // Test CLI exports
  if (typeof program !== 'object') {
    console.error('❌ Failed: program is not an object')
    process.exit(1)
  }
  console.log('✓ CLI exports work')

  // Test MQTT bridge exports
  if (typeof createBridge !== 'function') {
    console.error('❌ Failed: createBridge is not a function')
    process.exit(1)
  }
  console.log('✓ MQTT bridge exports work')

  // Verify driver can be created
  const driver = await createXYMD1Driver({
    transport: {
      type: 'tcp',
      host: 'localhost',
      port: 502,
      timeout: 1000,
    },
  })

  if (!driver || typeof driver.readDataPoint !== 'function') {
    console.error('❌ Failed: driver.readDataPoint is not a function')
    process.exit(1)
  }
  console.log('✓ Driver factory function works correctly')

  // Load a driver from the current directory: the loader imports the file that package.json names
  const localDir = mkdtempSync(join(tmpdir(), 'ya-modbus-local-driver-'))
  const originalCwd = process.cwd()
  const writePackageJson = (main) =>
    writeFileSync(
      join(localDir, 'package.json'),
      JSON.stringify({ name: 'local-driver', keywords: ['ya-modbus-driver'], main })
    )

  try {
    mkdirSync(join(localDir, 'built'))
    writeFileSync(join(localDir, 'built', 'driver.mjs'), 'export const createDriver = () => ({})\n')
    process.chdir(localDir)

    writePackageJson('built/driver.mjs')
    const localDriver = await loadDriver({})
    if (typeof localDriver.createDriver !== 'function') {
      console.error('❌ Failed: local driver createDriver is not a function')
      process.exit(1)
    }
    console.log('✓ Driver loader loads the driver from the current directory')

    clearDriverCache()
    writePackageJson('dist/index.js')
    const notBuilt = await loadDriver({}).catch((error) => error)
    if (!(notBuilt instanceof DriverNotBuiltError)) {
      console.error('❌ Failed: a driver without its entry file is not reported as not built')
      process.exit(1)
    }
    console.log('✓ Driver loader reports a driver that is not built')
  } finally {
    process.chdir(originalCwd)
    rmSync(localDir, { recursive: true, force: true })
  }

  // Test function values
  console.log('\nPackage exports summary:')
  console.log('  @ya-modbus/cli: program')
  console.log('  @ya-modbus/device-profiler: scanRegisters, ...')
  console.log('  @ya-modbus/driver-ex9em: createDriver, DEFAULT_CONFIG')
  console.log('  @ya-modbus/driver-loader: loadDriver, ...')
  console.log('  @ya-modbus/driver-sdk: readScaledUInt16BE, createEnumValidator, ...')
  console.log('  @ya-modbus/driver-xymd1: createDriver, DEFAULT_CONFIG')
  console.log('  @ya-modbus/emulator: ModbusEmulator, ...')
  console.log('  @ya-modbus/mqtt-bridge: createBridge, ...')
  console.log('  @ya-modbus/transport: createTransport, createRTUTransport, ...')
  console.log('  Created driver.name:', driver.name)

  console.log('\n✅ All ES Module imports successful!')
  console.log('✅ All packages loaded and verified!')
}

main().catch((error) => {
  console.error('❌ Test failed:', error.message)
  process.exit(1)
})
