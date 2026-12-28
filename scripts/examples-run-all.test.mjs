import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

const CONSUMERS = [
  'cjs-consumer',
  'esm-consumer',
  'typescript-cjs-consumer',
  'typescript-esm-consumer',
]

/**
 * A copy of run-all.sh in a temporary repo with two built packages, a private package and a package
 * without a build, and a fake npm that writes its calls to npm-calls. Its install fails in the
 * example FAIL_INSTALL_IN and its test in the example FAIL_TEST_IN
 */
function createRepo(t) {
  const root = mkdtempSync(join(tmpdir(), 'ya-modbus-examples-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const write = (path, content, mode) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content, { mode })
  }
  const writePackage = (dir, pkg) => write(`packages/${dir}/package.json`, JSON.stringify(pkg))

  const scripts = { build: 'tsc' }
  const exports = { '.': { import: { types: './dist/a.d.ts', default: './dist/a.js' } } }
  writePackage('alpha', { name: '@ya-modbus/alpha', main: './dist/a.js', exports, scripts })
  writePackage('beta', { name: '@ya-modbus/beta', bin: { beta: './dist/a.js' }, scripts })
  writePackage('hidden', { name: 'hidden', main: './dist/a.js', private: true, scripts })
  writePackage('plain', { name: 'plain', bin: './missing.js' })
  for (const file of ['alpha/dist/a.js', 'alpha/dist/a.d.ts', 'beta/dist/a.js']) {
    write(`packages/${file}`, '')
  }

  for (const script of ['run-all.sh', 'verify-build.js']) {
    write(`examples/${script}`, '')
    copyFileSync(new URL(`../examples/${script}`, import.meta.url), join(root, 'examples', script))
  }
  write('examples/verify-coverage.js', '')
  for (const consumer of CONSUMERS) {
    mkdirSync(join(root, 'examples', consumer))
  }
  mkdirSync(join(root, 'tmp'))
  write(
    'bin/npm',
    `#!/usr/bin/env bash
echo "$1 $(basename "$PWD")" >> "$ROOT/npm-calls"
example=$(basename "$PWD")
if [[ "$1" == install ]]; then
  echo "added 1 package"
  [[ "$example" != "\${FAIL_INSTALL_IN:-}" ]] || { echo "npm error 404 Not Found" >&2; exit 1; }
else
  [[ "$example" != "\${FAIL_TEST_IN:-}" ]]
fi
`,
    0o755
  )

  const run = (env = {}) => {
    const { status, stdout, stderr } = spawnSync('bash', [join(root, 'examples/run-all.sh')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        ROOT: root,
        TMPDIR: join(root, 'tmp'),
        ...env,
      },
    })
    return { status, output: stdout + stderr }
  }
  return { root, run }
}

test('run-all.sh runs all examples and shows nothing from npm install when all is well', (t) => {
  const { status, output } = createRepo(t).run()

  assert.equal(status, 0, output)
  assert.match(output, /✓ All examples passed!/)
  assert.doesNotMatch(output, /added 1 package|✗/)
})

test('run-all.sh shows the npm error and the name of the example when an install fails', (t) => {
  const { root, run } = createRepo(t)
  const { status, output } = run({ FAIL_INSTALL_IN: 'esm-consumer' })

  assert.equal(status, 1, output)
  assert.match(output, /npm error 404 Not Found\n.*✗ Failed to install dependencies: ESM Consumer/)
  assert.deepEqual(readdirSync(join(root, 'tmp')), [])
})

test('run-all.sh runs the other examples and names the failed ones in the summary', (t) => {
  const { root, run } = createRepo(t)
  const { status, output } = run({
    FAIL_INSTALL_IN: 'cjs-consumer',
    FAIL_TEST_IN: 'typescript-esm-consumer',
  })

  assert.equal(status, 1, output)
  assert.deepEqual(readFileSync(join(root, 'npm-calls'), 'utf8').trim().split('\n'), [
    'install cjs-consumer',
    'install esm-consumer',
    'test esm-consumer',
    'install typescript-esm-consumer',
    'test typescript-esm-consumer',
    'install typescript-cjs-consumer',
    'test typescript-cjs-consumer',
  ])
  assert.match(
    output,
    /✗ Some examples failed:.*\n.*- CommonJS Consumer \(install\).*\n.*- TypeScript ESM Consumer \(test\).*\n=+\n$/
  )
  assert.doesNotMatch(output, /All examples passed/)
})

test('run-all.sh stops before any install and names only the package that is not built', (t) => {
  const { root, run } = createRepo(t)
  rmSync(join(root, 'packages/alpha/dist/a.d.ts'))
  const { status, output } = run()

  assert.equal(status, 1, output)
  assert.ok(
    output.includes(`✗ These packages are not built:
  - @ya-modbus/alpha
Run: npm run build
`),
    output
  )
  assert.equal(existsSync(join(root, 'npm-calls')), false)
})

test('run-all.sh names all packages with a build script when nothing is built', (t) => {
  const { root, run } = createRepo(t)
  rmSync(join(root, 'packages/alpha/dist'), { recursive: true })
  rmSync(join(root, 'packages/beta/dist'), { recursive: true })
  const { status, output } = run()

  assert.equal(status, 1, output)
  assert.match(output, / {2}- @ya-modbus\/alpha\n {2}- @ya-modbus\/beta\nRun: npm run build/)
})
