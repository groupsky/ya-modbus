#!/usr/bin/env bats
#
# Environment and setup tests
# These tests verify that the test environment is properly configured
#

load helpers

@test "socat is installed" {
  run which socat
  assert_success
}

@test "docker compose is installed" {
  run docker compose --version
  assert_success
}

@test "node is installed" {
  run node --version
  assert_success
}

@test "node version matches package.json engines" {
  local project_root
  project_root=$(get_project_root)

  # Read engines.node from package.json and check if current version matches
  run node -e "
    const pkg = require('$project_root/package.json');
    const [major, minor] = process.versions.node.split('.').map(Number);
    const engines = pkg.engines.node;

    // Parse engines.node (e.g., '>=22.12.0 <26.4.0')
    const [min, max] = engines.match(/\\d+\\.\\d+\\.\\d+/g).map(v => v.split('.').map(Number));
    const atLeast = (v) => major > v[0] || (major === v[0] && minor >= v[1]);

    if (!atLeast(min) || atLeast(max)) {
      console.error(\`Node.js v\${process.versions.node} does not match engines requirement: \${engines}\`);
      process.exit(1);
    }
    console.log(\`✓ Node.js v\${process.versions.node} matches engines: \${engines}\`);
  "
  assert_success
}

@test "mosquitto_sub client is available" {
  run which mosquitto_sub
  assert_success
}

@test "MQTT broker is running" {
  run docker compose -f docker-compose.yml ps mqtt
  assert_success
  assert_output_contains "ya-modbus-test-mqtt"
}

@test "MQTT broker is healthy" {
  run is_docker_service_healthy mqtt
  assert_success
}

@test "MQTT broker is listening on port 1883" {
  run wait_for_port localhost 1883 10
  assert_success
}

@test "can connect and subscribe to MQTT broker" {
  # Subscribe and capture one message, with timeout
  local output_file="/tmp/mqtt-sub-test-$$.txt"

  # Use a specific client ID so we can verify connection in logs
  local client_id="bats-test-$$"
  mosquitto_sub -h localhost -p 1883 -t "test/topic" -i "$client_id" -C 1 > "$output_file" 2>&1 &
  local sub_pid=$!

  # Wait for subscription to be established by checking mosquitto logs
  local timeout=300
  local elapsed=0
  while [ $elapsed -lt $timeout ]; do
    if docker compose -f docker-compose.yml logs mqtt 2>/dev/null | grep "New client connected" | grep -q "$client_id"; then
      break
    fi
    sleep 0.1
    elapsed=$((elapsed + 1))
  done

  # Verify subscriber is still running
  if ! kill -0 "$sub_pid" 2>/dev/null; then
    echo "Subscriber process died unexpectedly" >&2
    return 1
  fi

  # Publish test message
  run mosquitto_pub -h localhost -p 1883 -t "test/topic" -m "test message"
  assert_success

  # Wait for subscriber to receive message (or timeout)
  timeout=50
  elapsed=0
  while [ $elapsed -lt $timeout ]; do
    if ! kill -0 "$sub_pid" 2>/dev/null; then
      break
    fi
    sleep 0.1
    elapsed=$((elapsed + 1))
  done

  # Kill subscriber if still running
  kill "$sub_pid" 2>/dev/null || true
  wait "$sub_pid" 2>/dev/null || true

  # Verify message was received
  run cat "$output_file"
  assert_output_contains "test message"

  rm -f "$output_file"
}

@test "virtual serial port pair 1 exists" {
  [ -L "/tmp/ttyV0" ]
  [ -L "/tmp/ttyV1" ]
}

@test "virtual serial port pair 2 exists" {
  [ -L "/tmp/ttyV2" ]
  [ -L "/tmp/ttyV3" ]
}

@test "virtual serial ports are connected" {
  # Create temporary file for reading
  local read_output="/tmp/port-test-$$"

  # Start reader first
  timeout 3 cat /tmp/ttyV1 > "$read_output" &
  local read_pid=$!

  # Loop: write data and check if received
  local max_attempts=30
  local attempt=0
  local data_received=0

  while [ $attempt -lt $max_attempts ]; do
    # Write test data to paired port
    echo "test" > /tmp/ttyV0 2>/dev/null || true

    # Check if data was received
    if [ -s "$read_output" ]; then
      data_received=1
      break
    fi

    # Wait a bit before next attempt
    sleep 0.1
    attempt=$((attempt + 1))
  done

  # Kill the reader
  kill "$read_pid" 2>/dev/null || true
  wait "$read_pid" 2>/dev/null || true

  # Verify data was received
  if [ $data_received -eq 0 ]; then
    echo "Timeout: No data received after $max_attempts attempts" >&2
    rm -f "$read_output"
    return 1
  fi

  run cat "$read_output"
  assert_output_contains "test"

  # Cleanup
  rm -f "$read_output"
}

@test "project packages are built" {
  local project_root
  project_root=$(get_project_root)

  [ -d "$project_root/packages/emulator/dist" ]
  [ -d "$project_root/packages/mqtt-bridge/dist" ]
  [ -d "$project_root/packages/cli/dist" ]
}

@test "emulator can be imported" {
  run node -e "import('@ya-modbus/emulator').then(() => console.log('ok'))"
  assert_success
  assert_output_contains "ok"
}

@test "runner reports a missing build before environment setup" {
  local runner_dir="$BATS_TEST_TMPDIR/tests/e2e"
  mkdir -p "$runner_dir/vendor" "$BATS_TEST_TMPDIR/bin"
  cp "$(get_project_root)/tests/e2e/run-tests.sh" "$runner_dir/"
  ln -s "$(get_project_root)/tests/e2e/vendor/bats-core" "$runner_dir/vendor/bats-core"

  cat > "$BATS_TEST_TMPDIR/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
if [[ "$*" != "compose version" ]]; then
  echo "Unexpected Docker call: $*" >&2
  exit 1
fi
DOCKER
  chmod +x "$BATS_TEST_TMPDIR/bin/docker"

  run env PATH="$BATS_TEST_TMPDIR/bin:$PATH" "$runner_dir/run-tests.sh"
  assert_failure
  assert_output_contains 'Run npm run build from the repository root'
  assert_output_not_contains 'Unexpected Docker call|Setting up test environment|Cleaning up test environment'
  [ "$(printf '%s\n' "$output" | grep -c '\[ERROR\]')" -eq 1 ]
}
