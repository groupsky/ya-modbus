#!/usr/bin/env bash

# Opens an issue about a failed Release run, or comments on the open one.
# Needs gh with GH_TOKEN and GH_REPO, RUN_URL, and RESULTS (the job results).

set -euo pipefail

TITLE="Release run failed"

# Only issues that this workflow opened: anyone can open one with the same title
number=$(gh issue list --state open --app github-actions --limit 100 --json number,title \
  --jq "map(select(.title == \"$TITLE\"))[0].number // empty")

if [ -n "$number" ]; then
  gh issue comment "$number" --body "Another release run did not finish: $RUN_URL

Results: $RESULTS"
else
  gh issue create --title "$TITLE" --body "A release run did not finish: $RUN_URL

Results: $RESULTS

Some versions may be missing on npm. \`docs/PUBLISHING-SETUP.md\` (Troubleshooting) says how to repair a release. While this issue is open, each new failure is added here as a comment. Close it when a release run is green again."
fi
