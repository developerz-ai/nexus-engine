<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# Stack

> established by the developerz.ai maintainer agent for the maintainers of this repository from what onboarding read and ran in this repo, then owned by
> its maintainers. Correct it in place; setup never overwrites a page that exists.

Rust 1.95 (`rust-toolchain.toml`, edition 2021, MSRV 1.95 in `Cargo.toml:33,38`) and Bun 1.4.4 (`scripts/.bun-version`). Cargo workspace members live under `packages/`, `games/`, `tools/` (`Cargo.toml:10-30`). Bun workspaces are declared in the root `package.json` for `scripts`, `packages/nexus-hal`, `packages/genres`, `packages/nexus-agent`, `packages/styles/*`. Gate tools: cargo-nextest 0.9.85, cargo-deny 0.19.0 required by the repaired `bin/setup`, shellcheck, ruff opt-in (`scripts/lib/versions.toml` still declares cargo-deny 0.16.2). All engine crates are Phase 0 stubs (`packages/nexus-core/src/lib.rs:7`).
