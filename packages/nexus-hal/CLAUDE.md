<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->
# developerz-ai/nexus-engine — packages/nexus-hal

> Workspace brain — established by the developerz.ai maintainer agent for the maintainers of this repository from this workspace, then owned by
> its maintainers. Correct it in place; setup never overwrites a brain that exists.

Hardware abstraction system crate plus a private Bun adapter; its tests/smoke.rs is the repo's smoke test.

The gate is the repo root’s: `bin/check` (see the root `CLAUDE.md`).

## Structure

src/ implementation and tests/smoke.rs, Cargo member from the root workspace and a Bun workspace member via its own package.json.

## Conventions

SPDX MIT header; no unsafe without a SAFETY paragraph; structured errors only; keep the private Bun adapter in step with the Rust surface; ./bin/check gates both lanes.
