import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'

test('the local E2E runner rejects overlapping setup and cleanup, and runs from any directory', (t) => {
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
