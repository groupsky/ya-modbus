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
- Example: `feat(cli): add discover command (#123)\n\nCloses #100, #101`
- REPLACE auto-generated PR description with single cohesive summary before merging

The **PRs up to date** ruleset requires the three Node.js `Test` jobs and
`Package Compatibility` to pass with the current `main`.
The `Test` job names come from `engines.node` in `package.json` and from
`.nvmrc`. If you change either, update the required checks in the ruleset too,
or every PR waits for a check that never runs.

When GitHub reports that a PR branch is behind, use **Update branch** on the
PR or run `gh pr update-branch PR_NUMBER`. If GitHub cannot update the branch
because of conflicts, merge `origin/main` into the PR branch locally, resolve
the conflicts, and push the PR branch. Wait for the new CI run before merging.
If `main` advances again, repeat the update.

## Commit Messages

- Use conventional commits format
- Focus on "why" not "what"
- Reference issues being closed in description

## Stateless Documentation

- Docs/comments describe current state only
- No "will be implemented" or "was removed" references
- Breaking changes, new features, bugs → commit messages only
