#!/usr/bin/env bash
set -euo pipefail

# Runs publint on all publishable packages in the monorepo, and checks that no
# package ships the build info files of tsc. Run after `npm run build`.
# Uses lerna to discover packages (automatically excludes private packages).
#
# See: https://publint.dev/

# Check for required dependencies
command -v jq >/dev/null 2>&1 || { echo "Error: jq is required but not installed"; exit 1; }

echo "Running publint on all packages..."
echo

# Get package list from lerna (--loglevel silent suppresses info messages)
pkg_list=$(npx lerna ls --json --loglevel silent) || { echo "Error: Failed to list packages with lerna"; exit 1; }

# Check for empty package list
if [ -z "$pkg_list" ] || [ "$pkg_list" = "[]" ]; then
  echo "Error: No packages found - is this a lerna monorepo?"
  exit 1
fi

pkg_count=$(echo "$pkg_list" | jq length)
echo "Found $pkg_count packages to validate"
echo

has_errors=0

while IFS= read -r pkg_dir; do
  pkg_name=$(jq -r '.name' "$pkg_dir/package.json")
  echo -e "\033[34m$pkg_name\033[0m"

  if ! (cd "$pkg_dir" && npx publint --strict); then
    has_errors=1
  fi
  echo
done < <(echo "$pkg_list" | jq -r '.[].location')

build_info=$(npm pack --workspaces --dry-run --json --ignore-scripts |
  jq -r '.[] | .name as $name | .files[].path | select(endswith(".tsbuildinfo")) | "  \($name): \(.)"')
if [ -n "$build_info" ]; then
  echo 'Build info in npm packages (add "!**/*.tsbuildinfo" to files in package.json):'
  echo "$build_info"
  has_errors=1
fi

if [ $has_errors -eq 1 ]; then
  echo -e "\033[31mPublint validation failed!\033[0m"
  echo "See output above for specific issues."
  echo "Documentation: https://publint.dev/"
  exit 1
else
  echo -e "\033[32mAll packages passed publint validation.\033[0m"
fi
