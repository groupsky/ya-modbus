# Device Profiler Package

Modbus device register scanner for discovering register maps.

## Required Reading by Task

BEFORE making ANY changes:
→ READ ../../docs/agents/git.md
→ READ ../../docs/agents/code-quality.md
→ READ ../../docs/agents/testing.md

## Purpose

Automated register discovery through systematic scanning with batch optimization.

## Architecture

See: src/index.ts for exported API
See: bin/profile.ts for CLI entry point
See: README.md for usage examples

## Key Components

- read-tester.ts - FC01-FC04 read operations with timing. The profiler NEVER sends a write request
- register-value.ts - Values of registers, coils and discrete inputs
- register-scanner.ts - Batch reads with fallback
- console-formatter.ts - Progress display
- emulator-config.ts - Config file for the emulator from a scan

## Testing

Mock Transport interface only, test error handling and batch fallback.
Whole scans run against the emulator over TCP (emulator.integration.test.ts).
