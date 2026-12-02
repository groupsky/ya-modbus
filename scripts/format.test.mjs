import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { test } from 'node:test'

test('formatting covers project files under tests/e2e and skips vendored Bats', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ya-modbus-format-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))

  // Use fixtures so the test works without initializing or writing to the submodule.
  const projectFile = 'tests/e2e/example.json'
  const vendorFile = 'tests/e2e/vendor/bats-core/example.json'
  const unformatted = '{"example":true}\n'
  cpSync('.prettierignore', join(cwd, '.prettierignore'))
  for (const file of [projectFile, vendorFile]) {
    const path = join(cwd, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, unformatted)
  }

  const prettier = (flag) =>
    spawnSync(resolve('node_modules/.bin/prettier'), [flag, '**/*.json'], {
      cwd,
      encoding: 'utf8',
    })

  const check = prettier('--check')
  assert.equal(check.status, 1, check.stderr)
  assert.ok(check.stderr.includes(projectFile), check.stderr)
  assert.ok(!check.stderr.includes(vendorFile), check.stderr)

  const write = prettier('--write')
  assert.equal(write.status, 0, write.stderr)
  assert.notEqual(readFileSync(join(cwd, projectFile), 'utf8'), unformatted)
  assert.equal(readFileSync(join(cwd, vendorFile), 'utf8'), unformatted)
  assert.equal(prettier('--check').status, 0)
})
