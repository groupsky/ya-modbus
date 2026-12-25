#!/usr/bin/env bash
#
# Main test runner for E2E tests
#
# Usage: ./run-tests.sh [OPTIONS] [test-pattern]
#
# Options:
#   --timing, -t        Show timing information for each test
#   --verbose, -v       Verbose output (show all test output)
#   --tap              Use TAP format output
#   --help, -h         Show this help message
#
# Examples:
#   ./run-tests.sh                    # Run all tests
#   ./run-tests.sh --timing           # Run all tests with timing
#   ./run-tests.sh -t -v 02-emulator  # Run emulator tests with timing and verbose output
#   ./run-tests.sh --tap              # Run all tests in TAP format
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BATS_BIN="$SCRIPT_DIR/vendor/bats-core/bin/bats"

# Parse flags
BATS_FLAGS=()
TEST_PATTERN=""

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --timing|-t)
      BATS_FLAGS+=(--timing)
      shift
      ;;
    --verbose|-v)
      BATS_FLAGS+=(--show-output-of-passing-tests)
      shift
      ;;
    --tap)
      BATS_FLAGS+=(--tap)
      shift
      ;;
    --help|-h)
      sed -n '2,/^$/p' "$0" | sed 's/^# \?//'
      exit 0
      ;;
    -*)
      echo "Unknown option: $1" >&2
      echo "Use --help for usage information" >&2
      exit 1
      ;;
    *)
      TEST_PATTERN="$1"
      shift
      ;;
  esac
done

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

log_info() {
  echo -e "${GREEN}[INFO]${NC} $*"
}

log_warn() {
  echo -e "${YELLOW}[WARN]${NC} $*"
}

log_error() {
  echo -e "${RED}[ERROR]${NC} $*"
}

log_step() {
  echo -e "${BLUE}[STEP]${NC} $*"
}

# Check the compiled entry points invoked by the E2E tests.
check_build() {
  local packages_dir="$SCRIPT_DIR/../../packages"
  if [[ ! -f "$packages_dir/emulator/dist/esm/bin/ya-modbus-emulator.js" ||
        ! -f "$packages_dir/mqtt-bridge/dist/esm/bin/ya-modbus-bridge.js" ||
        ! -f "$packages_dir/cli/dist/esm/bin/ya-modbus.js" ||
        ! -f "$packages_dir/device-profiler/dist/esm/bin/profile.js" ]]; then
    log_error "E2E package build files are missing. Run npm run build from the repository root."
    exit 1
  fi
}

# Use one lock across checkouts because the test resources are shared.
# Keep the lock file in place so every run locks the same file.
# Only the test of this runner sets YA_MODBUS_E2E_LOCK_FILE: it uses no shared resources.
lock_run() {
  if ! command -v flock &> /dev/null; then
    log_error "flock is required for local E2E runs. Install flock and try again."
    exit 1
  fi

  exec 9>>"${YA_MODBUS_E2E_LOCK_FILE:-/tmp/ya-modbus-e2e.lock}"
  if ! flock -n 9; then
    log_error "Another local E2E run is still active. Wait for it to finish and try again."
    exit 1
  fi
}

# Check dependencies
check_dependencies() {
  local missing=0

  if ! command -v socat &> /dev/null; then
    log_error "socat is not installed"
    missing=1
  fi

  # Check for bats - either from submodule or system installation
  if [ ! -x "$BATS_BIN" ]; then
    log_warn "bats submodule not found, initializing..."
    if ! git submodule update --init --recursive "$SCRIPT_DIR/vendor/bats-core" &> /dev/null; then
      log_error "Failed to initialize bats submodule"
      missing=1
    fi
  fi

  if ! command -v docker &> /dev/null; then
    log_error "docker is not installed"
    missing=1
  elif ! docker compose version &> /dev/null; then
    log_error "docker compose is not available"
    missing=1
  fi

  if ! command -v node &> /dev/null; then
    log_error "node is not installed"
    missing=1
  fi

  if [ $missing -eq 1 ]; then
    log_error "Missing dependencies. Please install them first."
    log_info "  socat: brew install socat (macOS) or apt-get install socat (Linux)"
    log_info "  docker: Follow official Docker installation guide"
    log_info "  node: Use nvm or official installer"
    exit 1
  fi

  log_info "All dependencies are installed"
}

# Setup test environment
setup() {
  log_step "Setting up test environment..."

  # Start Docker services
  log_info "Starting MQTT broker..."
  docker compose -f "$SCRIPT_DIR/docker-compose.yml" up -d

  # Wait for MQTT broker to be healthy
  log_info "Waiting for MQTT broker to be ready..."
  local timeout=300
  local elapsed=0
  while [ $elapsed -lt $timeout ]; do
    if docker compose -f "$SCRIPT_DIR/docker-compose.yml" ps | grep -q "healthy"; then
      log_info "MQTT broker is ready"
      break
    fi
    sleep 0.1
    elapsed=$((elapsed + 1))
  done

  if [ $elapsed -ge $timeout ]; then
    log_error "Timeout waiting for MQTT broker"
    docker compose -f "$SCRIPT_DIR/docker-compose.yml" logs
    return 1
  fi

  # Create virtual serial ports
  log_info "Creating virtual serial ports..."
  "$SCRIPT_DIR/setup/create-virtual-ports.sh"

  log_info "Test environment ready"
}

# Cleanup test environment
cleanup() {
  log_step "Cleaning up test environment..."

  # Cleanup resources
  "$SCRIPT_DIR/setup/cleanup.sh"

  # Stop Docker services
  log_info "Stopping Docker services..."
  docker compose -f "$SCRIPT_DIR/docker-compose.yml" down -v

  log_info "Cleanup complete"
}

# Run tests
run_tests() {
  log_step "Running E2E tests..."

  # The tests stop a node process by the ID of the process they started. A node that is a version
  # manager shim starts the real node as a child, which would keep running. So the real node goes
  # first in PATH, for the tests only.
  local node_path
  node_path="$(node -p process.execPath)"
  local -x PATH="${node_path%/*}:$PATH"

  # Build BATS command with flags
  local bats_cmd=("$BATS_BIN" "${BATS_FLAGS[@]}")

  if [ -n "$TEST_PATTERN" ]; then
    log_info "Running tests matching pattern: $TEST_PATTERN"
    if [ ${#BATS_FLAGS[@]} -gt 0 ]; then
      log_info "BATS flags: ${BATS_FLAGS[*]}"
    fi
    "${bats_cmd[@]}" "$SCRIPT_DIR/tests/"*"$TEST_PATTERN"*.bats
  else
    log_info "Running all tests..."
    if [ ${#BATS_FLAGS[@]} -gt 0 ]; then
      log_info "BATS flags: ${BATS_FLAGS[*]}"
    fi
    "${bats_cmd[@]}" "$SCRIPT_DIR/tests/"*.bats
  fi
}

# Main execution
main() {
  log_info "Ya-Modbus E2E Test Runner"
  log_info "=========================="
  echo

  # The tests use paths relative to this directory
  cd "$SCRIPT_DIR"

  check_build
  lock_run

  # Check dependencies
  check_dependencies 9>&-
  echo

  # Keep the lock in the runner while setup, tests and cleanup run.
  # Close it in child processes so background services cannot retain it.
  trap 'cleanup 9>&-' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  # Setup environment
  setup 9>&-
  echo

  # Run tests
  run_tests 9>&-
  local exit_code=$?

  echo
  if [ $exit_code -eq 0 ]; then
    log_info "All tests passed! ✓"
  else
    log_error "Some tests failed! ✗"
  fi

  return $exit_code
}

main "$@"
