#!/usr/bin/env bash

# Opens an issue about a failed Release run, or comments on the open one.
# Needs gh with GH_TOKEN and GH_REPO, RUN_URL, and RESULTS (the job results).

set -euo pipefail

TITLE="Release run failed"

# Only issues that a workflow opened: anyone can open one with the same title.
# Not "gh issue list --app": it does not find the issues of github-actions
number=$(gh api --method GET "repos/$GH_REPO/issues" \
  -f creator='github-actions[bot]' -f state=open -f per_page=100 \
  --jq "map(select(.title == \"$TITLE\"))[0].number // empty")

if [ -n "$number" ]; then
  gh issue comment "$number" --body "Another release run did not finish: $RUN_URL

Results: $RESULTS"
else
  gh issue create --title "$TITLE" --body "A release run did not finish: $RUN_URL

Results: $RESULTS

Some versions may be missing on npm. \`docs/PUBLISHING-SETUP.md\` (Troubleshooting) says how to repair a release. While this issue is open, each new failure is added here as a comment. Close it when a release run is green again."
fi
