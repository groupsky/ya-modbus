import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, resolve } from 'node:path'
import { test } from 'node:test'

const require = createRequire(import.meta.url)

test('the root Jest config runs every package and gives no warning', () => {
  const packages = readdirSync('packages').filter((name) =>
    existsSync(`packages/${name}/jest.config.cjs`)
  )
  const { projects } = require(resolve('jest.config.js'))
  assert.deepEqual(projects.map(({ rootDir }) => basename(rootDir)).sort(), packages.sort())

  const { status, stdout, stderr } = spawnSync(
    resolve('node_modules/.bin/jest'),
    ['--showConfig'],
    {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }
  )
  assert.equal(status, 0, stderr)
  assert.equal(stderr, '')
  assert.equal(JSON.parse(stdout).configs.length, packages.length)
})
