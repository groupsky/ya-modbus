import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

/** A copy of the runner with fake packages, setup scripts and tools, in a temporary directory */
function createRunner(t) {
  const root = mkdtempSync(join(tmpdir(), 'ya-modbus-e2e-runner-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const runner = join(root, 'tests/e2e/run-tests.sh')
  mkdirSync(join(root, 'tests/e2e'), { recursive: true })
  copyFileSync(new URL('../tests/e2e/run-tests.sh', import.meta.url), runner)

  function fixture(path, content, mode) {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content, { mode })
  }

  for (const entry of [
    'emulator/dist/esm/bin/ya-modbus-emulator.js',
    'mqtt-bridge/dist/esm/bin/ya-modbus-bridge.js',
    'cli/dist/esm/bin/ya-modbus.js',
    'device-profiler/dist/esm/bin/profile.js',
  ]) {
    fixture(`packages/${entry}`, '', 0o644)
  }

  for (const path of [
    'bin/socat',
    'tests/e2e/setup/create-virtual-ports.sh',
    'tests/e2e/setup/cleanup.sh',
  ]) {
    fixture(path, '#!/usr/bin/env bash\nexit 0\n', 0o755)
  }

  return { root, runner, fixture }
}

test('the local E2E runner rejects overlapping setup and cleanup, and runs from any directory', (t) => {
  const { root, runner, fixture } = createRunner(t)

  // The fixture paths in the tests are relative to tests/e2e
  fixture(
    'tests/e2e/vendor/bats-core/bin/bats',
    '#!/usr/bin/env bash\necho "bats runs in $(pwd -P)"\n',
    0o755
  )

  fixture(
    'bin/docker',
    `#!/usr/bin/env bash
set -eu
case "\${4:-}" in
  up|down)
    if [[ "\${PROBE:-}" == nested ]]; then
      echo "Overlapping run changed test state" >&2
      exit 1
    fi
    if [[ "$PROBE" == enabled ]]; then
      if output=$(PROBE=nested bash "$RUNNER" 2>&1); then
        echo "Overlapping run succeeded during $4" >&2
        exit 1
      fi
      if [[ "$output" != *"Another local E2E run is still active"* ||
            "$output" == *"Overlapping run changed test state"* ]]; then
        printf '%s\\n' "$output" >&2
        exit 1
      fi
      echo "Overlapping run rejected during $4"
    fi
    ;;
  ps) echo healthy ;;
esac
`,
    0o755
  )

  function run(probe) {
    return spawnSync('bash', [runner], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        PROBE: probe,
        RUNNER: runner,
        // Shared by the nested runs only, so a real E2E run does not fail this test
        YA_MODBUS_E2E_LOCK_FILE: join(root, 'e2e.lock'),
      },
      timeout: 5000,
    })
  }

  const first = run('enabled')
  assert.ifError(first.error)
  assert.equal(first.status, 0, first.stdout + first.stderr)
  assert.match(first.stdout, /Overlapping run rejected during up/)
  assert.match(first.stdout, /Overlapping run rejected during down/)

  const next = run('disabled')
  assert.ifError(next.error)
  assert.equal(next.status, 0, next.stdout + next.stderr)
  assert.ok(next.stdout.includes(`bats runs in ${realpathSync(join(root, 'tests/e2e'))}\n`))
})

test('the local E2E runner ends and leaves no process when node is a shim', (t) => {
  const { root, runner, fixture } = createRunner(t)
  const pidFile = join(root, 'service.pid')

  // Like the shim of a version manager: the real node is a child, so a signal to the shim does not reach it
  fixture('bin/node', '#!/usr/bin/env bash\n"$REAL_NODE" "$@"\nexit $?\n', 0o755)
  fixture('bin/docker', '#!/usr/bin/env bash\n[[ "${4:-}" != ps ]] || echo healthy\n', 0o755)

  // Stands for an emulator or a bridge. It ends by itself, so a failed test leaves nothing for long.
  fixture(
    'service.js',
    `require('node:fs').writeFileSync(process.argv[2], String(process.pid))
setTimeout(() => {}, 30_000)
`,
    0o644
  )

  // Starts and stops the service like the E2E helpers do: with the process ID of the started command
  fixture(
    'tests/e2e/vendor/bats-core/bin/bats',
    `#!/usr/bin/env bash
node "$ROOT/service.js" "$ROOT/service.pid" &
pid=$!
until [[ -s "$ROOT/service.pid" ]]; do sleep 0.05; done
kill "$pid"
wait "$pid"
echo "service stopped"
`,
    0o755
  )

  const result = spawnSync('bash', [runner], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${join(root, 'bin')}:${process.env.PATH}`,
      REAL_NODE: process.execPath,
      ROOT: root,
      YA_MODBUS_E2E_LOCK_FILE: join(root, 'e2e.lock'),
    },
    timeout: 10_000,
  })
  const servicePid = Number(readFileSync(pidFile, 'utf8'))
  t.after(() => {
    try {
      process.kill(servicePid)
    } catch {
      // Already stopped, as expected
    }
  })

  // A process that is left keeps the output open, so the run ends only with the timeout
  assert.ifError(result.error)
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.match(result.stdout, /service stopped/)
  assert.throws(() => process.kill(servicePid, 0), { code: 'ESRCH' })
})
