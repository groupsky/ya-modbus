import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'

// Reads the built files: run `npm run build` first.
test('the npm packages ship the build without the build info of tsc', () => {
  const output = execFileSync(
    'npm',
    ['pack', '--workspaces', '--dry-run', '--json', '--ignore-scripts'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
  )
  const packages = JSON.parse(output).map(({ name, files }) => ({
    name,
    paths: files.map(({ path }) => path),
  }))

  const buildInfo = packages.flatMap(({ name, paths }) =>
    paths.filter((path) => path.endsWith('.tsbuildinfo')).map((path) => `${name}: ${path}`)
  )
  assert.deepEqual(buildInfo, [])

  // Without a build there is no build info to find, and the check above says nothing
  const withoutBuild = packages.filter(({ paths }) => !paths.some((path) => path.endsWith('.js')))
  assert.deepEqual(
    withoutBuild.map(({ name }) => name),
    [],
    'run `npm run build` first'
  )
})
