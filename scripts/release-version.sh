#!/usr/bin/env bash

# Makes the new versions with lerna and pushes the release commit and the tags
# to main. Used by the Release workflow, on a checkout of main.
#
# When another commit reached main during the run, lerna stops, or GitHub rejects
# the push. Then nothing is released, and the workflow must start again from the
# newest main. ATTEMPT (default 1) counts these starts. The last one fails.
#
# Writes to GITHUB_OUTPUT:
#   restart=true    main moved on, start again
#   versioned=true  new versions are on main

set -euo pipefail

MAX_ATTEMPTS=3
attempt=${ATTEMPT:-1}
if ! [[ $attempt =~ ^[1-9][0-9]?$ ]]; then
  echo "::error::ATTEMPT must be a number from 1 to 99"
  exit 1
fi

output() {
  echo "$1" >> "${GITHUB_OUTPUT:-/dev/null}"
}

lerna="$(dirname "${BASH_SOURCE[0]}")/../node_modules/.bin/lerna"
start=$(git rev-parse HEAD)

status=0
"$lerna" version --yes --no-private --no-commit-hooks --sync-workspace-lock || status=$?

git fetch --quiet origin main
head=$(git rev-parse HEAD)
main=$(git rev-parse origin/main)

if [ "$head" != "$start" ] && git merge-base --is-ancestor "$head" "$main"; then
  # The release commit is on main. A newer commit after it does not matter.
  if [ "$status" -ne 0 ]; then
    echo "::error::lerna failed after it pushed the release commit"
    exit "$status"
  fi
  echo "✅ New versions are on main"
  output "versioned=true"
  exit 0
fi

if [ "$main" = "$start" ]; then
  if [ "$status" -ne 0 ] || [ "$head" != "$start" ]; then
    echo "::error::lerna could not release, and main did not change"
    exit 1
  fi
  echo "ℹ️ No new versions"
  exit 0
fi

if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then
  echo "::error::main moved on during the run, in $attempt runs one after the other"
  exit 1
fi
echo "ℹ️ main moved on during the run (attempt $attempt of $MAX_ATTEMPTS), starting again from the newest main"
output "restart=true"
