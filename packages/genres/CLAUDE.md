<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->
# developerz-ai/nexus-engine — packages/genres

> Workspace brain — established by the developerz.ai maintainer agent for the maintainers of this repository from this workspace, then owned by
> its maintainers. Correct it in place; setup never overwrites a brain that exists.

Bun workspace plus 16 Cargo genre crates; each owns a docs/specs/genres/<g>.md and a tests/smoke.rs crate_links test.

The gate is the repo root’s: `bin/check` (see the root `CLAUDE.md`).

## Structure

One Cargo crate and one tests/smoke.rs per genre, joined by the root Cargo.toml glob packages/genres/* and the root package.json Bun workspace.

## Conventions

SPDX MIT header first two lines; crate_links smoke test must compile; cargo fmt and clippy clean; spec before impl; ./bin/check is the gate.
