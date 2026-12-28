import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../examples/verify-coverage.js', import.meta.url))
const require = createRequire(import.meta.url)
const { checkImportTypes, extractImports } = require(SCRIPT)

const TEST_FILES = {
  'cjs-consumer': 'test.js',
  'esm-consumer': 'test.mjs',
  'typescript-cjs-consumer': 'src/test.ts',
  'typescript-esm-consumer': 'src/test.ts',
}

const PACKAGES = {
  alpha: { name: '@ya-modbus/alpha', main: 'index.js' },
  beta: { name: '@ya-modbus/beta', bin: 'cli.js', exports: './index.js' },
  hidden: { name: '@ya-modbus/hidden', main: 'index.js', private: true },
  'only-bin': { name: 'only-bin', bin: 'cli.js' },
}

/**
 * A copy of the script in a temporary repo with the packages above. The script finds the packages
 * and the examples from its own location. Each example uses alpha and beta.
 */
function createRepo(t) {
  const root = mkdtempSync(join(tmpdir(), 'ya-modbus-verify-coverage-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  const writeExample = (consumer, packages, imports = packages) => {
    const dependencies = Object.fromEntries(packages.map((name) => [name, 'file:']))
    write(`examples/${consumer}/package.json`, JSON.stringify({ dependencies }))
    const lines = imports.map((name) => `import { a } from '${name}'\n`)
    write(`examples/${consumer}/${TEST_FILES[consumer]}`, lines.join(''))
  }

  for (const [dir, pkg] of Object.entries(PACKAGES)) {
    write(`packages/${dir}/package.json`, JSON.stringify({ version: '1.0.0', ...pkg }))
  }
  for (const consumer of Object.keys(TEST_FILES)) {
    writeExample(consumer, ['@ya-modbus/alpha', '@ya-modbus/beta'])
  }

  const script = join(root, 'examples/verify-coverage.js')
  copyFileSync(SCRIPT, script)

  const run = () => {
    const { status, stdout } = spawnSync(process.execPath, [script], { encoding: 'utf8' })
    // eslint-disable-next-line no-control-regex
    return { status, stdout: stdout.replace(/\x1b\[\d+m/g, '') }
  }
  return { script, run, writeExample }
}

describe('extractImports', () => {
  const cases = {
    named: `import { a } from '@ya-modbus/alpha'`,
    'several lines': `import {\n  a,\n  b as c,\n} from "@ya-modbus/alpha"`,
    'import type': `import type { A } from '@ya-modbus/alpha'`,
    'import * as': `import * as alpha from '@ya-modbus/alpha'`,
    'require of the module': `const alpha = require('@ya-modbus/alpha')`,
    'require of named exports': `const { a } = require('@ya-modbus/alpha')`,
    'require in an object': `const all = {\n  alpha: require('@ya-modbus/alpha'),\n}`,
    'the same package twice': `import { a } from '@ya-modbus/alpha'\nimport type { A } from '@ya-modbus/alpha'`,
  }

  for (const [name, content] of Object.entries(cases)) {
    test(`finds the package: ${name}`, () => {
      assert.deepEqual(extractImports(content), ['@ya-modbus/alpha'])
    })
  }

  test('finds each of several packages', () => {
    const content = `import { a } from '@ya-modbus/alpha'\nimport * as beta from '@ya-modbus/beta'\n`
    assert.deepEqual(extractImports(content).sort(), ['@ya-modbus/alpha', '@ya-modbus/beta'])
  })

  test('ignores other packages and names in text', () => {
    const content = `import fs from 'node:fs'\nconst path = require('path')\nconsole.log('@ya-modbus/alpha')\n`
    assert.deepEqual(extractImports(content), [])
  })
})

describe('checkImportTypes', () => {
  const cases = [
    [`import { a } from '@ya-modbus/alpha'`, { named: true, namespace: false }],
    [`import type { A } from '@ya-modbus/alpha'`, { named: true, namespace: false }],
    [`const { a } = require('@ya-modbus/alpha')`, { named: true, namespace: false }],
    [`import * as alpha from '@ya-modbus/alpha'`, { named: false, namespace: true }],
    [`const alpha = require('@ya-modbus/alpha')`, { named: false, namespace: true }],
    [
      `import { a } from '@ya-modbus/alpha'\nimport * as alpha from '@ya-modbus/alpha'`,
      { named: true, namespace: true },
    ],
  ]

  for (const [content, expected] of cases) {
    test(JSON.stringify(content), () => {
      assert.deepEqual(checkImportTypes(content), { '@ya-modbus/alpha': expected })
    })
  }
})

test('discoverPublishablePackages leaves out private packages and lists bin-only packages apart', (t) => {
  const { script } = createRepo(t)
  const { packages, binOnly } = require(script).discoverPublishablePackages()

  assert.deepEqual(
    packages.map(({ name, dir }) => [name, dir]),
    [
      ['@ya-modbus/alpha', 'alpha'],
      ['@ya-modbus/beta', 'beta'],
    ]
  )
  assert.deepEqual(
    binOnly.map(({ name }) => name),
    ['only-bin']
  )
})

describe('verify-coverage.js', () => {
  test('passes and gives no advice when every example has every package', (t) => {
    const { status, stdout } = createRepo(t).run()

    assert.equal(status, 0, stdout)
    assert.match(stdout, /✓ All checks passed!/)
    assert.doesNotMatch(stdout, /✗|Add to|Import it in/)
  })

  test('reports a missing dependency and a missing import, with the file to change', (t) => {
    const { run, writeExample } = createRepo(t)
    writeExample('cjs-consumer', ['@ya-modbus/alpha'], ['@ya-modbus/alpha', '@ya-modbus/beta'])
    writeExample('typescript-esm-consumer', ['@ya-modbus/alpha', '@ya-modbus/beta'], [])

    const { status, stdout } = run()

    assert.equal(status, 1, stdout)
    assert.ok(
      stdout.includes(`✗ Missing dependencies in package.json:
  - @ya-modbus/beta
  Add to "dependencies" in examples/cjs-consumer/package.json:
    "@ya-modbus/beta": "file:../../packages/beta"
`),
      stdout
    )
    assert.ok(
      stdout.includes(`✗ Packages not imported in test file:
  - @ya-modbus/alpha
  - @ya-modbus/beta
  Import it in examples/typescript-esm-consumer/src/test.ts, see docs/agents/examples.md
`),
      stdout
    )
  })

  test('prints lines that are valid JSON when several dependencies are missing', (t) => {
    const { run, writeExample } = createRepo(t)
    writeExample('esm-consumer', [])

    const { status, stdout } = run()
    const [, lines] = stdout.match(/examples\/esm-consumer\/package\.json:\n((?: {4}".*\n)+)/)

    assert.equal(status, 1, stdout)
    assert.deepEqual(JSON.parse(`{${lines}}`), {
      '@ya-modbus/alpha': 'file:../../packages/alpha',
      '@ya-modbus/beta': 'file:../../packages/beta',
    })
  })
})
