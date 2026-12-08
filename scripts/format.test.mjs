import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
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

test('the pre-commit hook formats staged TypeScript after ESLint removes an unused import', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'ya-modbus-hook-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))

  const run = (command, ...args) =>
    execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  for (const config of ['.lintstagedrc.json', '.prettierrc.js']) {
    cpSync(config, join(cwd, config))
  }
  symlinkSync(resolve('node_modules'), join(cwd, 'node_modules'), 'junction')

  // Enable unused import removal for this fixture so ESLint leaves blank lines at the start.
  writeFileSync(
    join(cwd, 'eslint.config.mjs'),
    `import tseslint from 'typescript-eslint'
export default [{
  files: ['**/*.ts'],
  languageOptions: { parser: tseslint.parser },
  plugins: { '@typescript-eslint': tseslint.plugin },
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { enableAutofixRemoval: { imports: true } }],
  },
}]
`
  )
  const file = 'fixture.test.ts'
  writeFileSync(
    join(cwd, file),
    "import { strict } from 'node:assert'\n\nexport const value = true\n"
  )
  run('git', 'init', '--quiet')
  run('git', 'add', '--', file)
  run('sh', '-e', resolve('.husky/pre-commit'))

  assert.equal(run('git', 'show', `:${file}`), 'export const value = true\n')
  run(resolve('node_modules/.bin/eslint'), file)
  run(resolve('node_modules/.bin/prettier'), '--check', file)
})
