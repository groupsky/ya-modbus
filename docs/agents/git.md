---
paths: /**/*
---

# Git Guidelines

## Branching

- ALWAYS use feature branches
- Branch from main, NEVER from other feature branches
- Feature branches are ALWAYS squashed when merged

## Commits

- One commit = one logical change
- Commit each completed task immediately
- `git diff --cached` before committing to verify scope
- Stage only files relevant to the task
- NEVER stage all untracked files

## Push Policy

- NEVER push without explicit user request
- Wait for user approval before pushing

## Pull Requests

- PRs are ALWAYS squash-merged
- Squash commit message MUST reference the PR number
- Squash commit description MUST reference closed issues
- Example: `feat(cli): add discover command (#123)\n\nCloses #100, closes #101`
- `Closes`, `Fixes` or `Resolves` right before an issue closes it and lists it under "closes" in the CHANGELOG. Each issue needs its own keyword. Issues that stay open go on their own line without these words: `Refs #102`
- REPLACE auto-generated PR description with single cohesive summary before merging
- `main` REQUIRES the `Test` jobs and `Package Compatibility` to pass on the current `main`
- Branch behind `main` → update it (merge `origin/main`, fix conflicts), wait for new CI, then merge
- `Test` job names come from `engines.node` and `.nvmrc` → when they change, UPDATE the required checks in the ruleset

## Commit Messages

- Use conventional commits format
- Focus on "why" not "what"
- Reference issues being closed in description

## Stateless Documentation

- Docs/comments describe current state only
- No "will be implemented" or "was removed" references
- Breaking changes, new features, bugs → commit messages only
