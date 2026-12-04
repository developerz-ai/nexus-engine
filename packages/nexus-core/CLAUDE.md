<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->
# developerz-ai/nexus-engine — packages/nexus-core

> Workspace brain — established by the developerz.ai maintainer agent for the maintainers of this repository from this workspace, then owned by
> its maintainers. Correct it in place; setup never overwrites a brain that exists.

Foundation system crate that the other system crates depend on; Phase 0 scaffold with a crate_links smoke test.

The gate is the repo root’s: `bin/check` (see the root `CLAUDE.md`).

## Structure

src/lib.rs and tests/smoke.rs under a Cargo workspace member; no Bun workspace.

## Conventions

Engine-core src is not patched without an ADR (Law 15); extend via crate, plugin, mod, script or RPC; SPDX MIT header; ./bin/check is the gate.
