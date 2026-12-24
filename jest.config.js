const path = require('node:path')

// Every package with tests. The folder name in packages/
const packages = [
  'cli',
  'device-profiler',
  'driver-loader',
  'driver-types',
  'driver-sdk',
  'emulator',
  'mqtt-bridge',
  'transport',
  'driver-ex9em',
  'driver-xymd1',
  'driver-or-we-516',
  'driver-bac002',
  'driver-spm01r',
  'driver-dds024mr',
  'driver-or-we-514',
  'driver-dds519mr',
  'driver-microsyst-sr04',
  'driver-sdm630',
  'driver-autonics-tf3',
  'driver-or-we-526',
  'driver-aspar-mod-16ro',
  'driver-mbsl32di',
  'driver-sun2000',
]

// Jest checks one coverage threshold per run and warns about a threshold in a project.
// The threshold of a package counts when Jest runs in the package folder.
const project = (name) => {
  const rootDir = path.join(__dirname, 'packages', name)
  const { coverageThreshold: _, ...config } = require(path.join(rootDir, 'jest.config.cjs'))
  return { ...config, rootDir }
}

module.exports = {
  projects: packages.map(project),
  coverageReporters: ['text', 'lcov', 'html'],
  coverageThreshold: {
    global: {
      branches: 95,
      functions: 95,
      lines: 95,
      statements: 95,
    },
  },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testTimeout: 10000,
  maxWorkers: '50%',
}
