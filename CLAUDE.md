<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# Nexus Engine project brain

Every agent run on this repository loads this file as its project brain. Read the relevant spec and contract before changing code. `AGENTS.md` is a pointer to this single brain.

## Operating rules

| Rule | Required action |
|---|---|
| Spec first | New behavior starts in `docs/specs/`; use `docs/guides/spec-format.md`. |
| Contract at boundaries | Before a cross-system change, add or revise `docs/contracts/`. |
| Pipeline | Follow `spec → contract → impl → test`; ship unit, integration, and scenario tests, plus property and visual tests where applicable. |
| Scope | Extend through crates, plugins, mods, scripts, RPC, or editor overrides. Do not modify engine core without an ADR. |
| Parallel work | Split independent work by disjoint paths. Do not use worktrees. Keep shared roots with the coordinator. |
| Verification | Run the narrowest relevant check while working, then `./bin/check` before delivery. |
| Unknown performance | Record unknown targets as `[BENCHMARK NEEDED]`; never invent a metric. |

## Stack

| Tool | Version | Source of truth |
|---|---:|---|
| Rust | 1.95, edition 2021, MSRV 1.95 | `rust-toolchain.toml`, `Cargo.toml` |
| Bun | 1.4.4 | `scripts/.bun-version` |
| TypeScript | ^7.0.2 | `scripts/package.json` |
| Biome | 2.6.7 | `scripts/package.json` |
| cargo-nextest | 0.9.85 | `scripts/lib/versions.toml` |
| cargo-deny | 0.16.2 | `scripts/lib/versions.toml` |

Key Rust dependencies are pinned in `Cargo.toml`: wgpu, rapier2d/3d, glam, mlua, rune, thiserror, tokio, quinn, serde, bincode, toml, tracing-subscriber, naga, criterion, proptest, clap, syn, image, gltf, and zstd.

## Commands

| Command | Purpose |
|---|---|
| `./bin/setup` | Provision the pinned Rust toolchain, Bun, cargo-nextest, cargo-deny, and dependencies. Exit 69 means a required tool is unavailable. |
| `./bin/check` | Full repository gate. |
| `./bin/dev` | Run `nexus-cli`. |
| `./bin/stop` | Currently a no-op placeholder; stops no services. |
| `bun run scripts/check` | Scripts gate: formatting, clippy, Biome, shellcheck, and deny. |
| `bun test` | Script tests. |

`./bin/check` runs, in order: Rust format check, clippy with warnings denied, workspace check, nextest, cargo-deny, script tests, Biome, and the blocking SPDX sweep. `cargo audit` is advisory. See `docs/specs/scripts/overview.md` for script and gate policy.

## Structure

| Path | Purpose |
|---|---|
| `packages/` | System crates, `packages/genres/`, styles, and the Rust agent SDK at `packages/sdks/nexus-agent-sdk-rs`. |
| `games/` | FPS, platformer, RPG, and RTS examples. |
| `tools/` | `nexus-codegen` and `nexus-scenario`. |
| `scripts/` | Bun workspace, CLI scripts, tests, manifest, and generated index. Read `scripts/CLAUDE.md` when working here. |
| `docs/specs/` | Product and subsystem specifications. |
| `docs/contracts/` | Cross-system contracts. |
| `docs/architecture/` | Principles, decisions, and architecture references. |
| `docs/guides/` | Contributor, testing, workflow, and operational guides. |
| `.claude/` | Agent definitions, commands, and skills. |

Cargo members are under `packages/`, `games/`, and `tools/`; the Rust SDK member is explicitly `packages/sdks/nexus-agent-sdk-rs`. The Bun workspace is defined in `package.json`; only listed Bun packages participate. Python is deferred and outside the workspace.

## Conventions

| Area | Rule |
|---|---|
| License | Add the MIT SPDX header as the first two lines of every source file. See `docs/guides/file-conventions.md`. |
| Rust safety | Use `#![forbid(unsafe_code)]`; every allowed `unsafe` requires a `// SAFETY:` paragraph. |
| Errors and logs | Use typed `thiserror` errors. No `anyhow` or string-only errors in `nexus-*`. Emit structured JSON to stderr, never `println!` outside examples or tests. |
| Rust quality | `cargo fmt --all` and `cargo clippy --workspace --all-targets -- -D warnings` must pass. |
| TypeScript | Biome is the only linter. Run it from `scripts/`. |
| Scripts | Every CLI is tested, parameterized, JSON-emitting, registered in `scripts/manifest.toml`, and indexed in `scripts/index.json`. |
| Git metadata | Branch: `<system>/<short-desc>`. Commit: `<system>: <imperative>`. |
| Performance | Do not invent metrics. Record unknown targets as `[BENCHMARK NEEDED]`. |

## Non-Negotiables

| # | Law | Guard |
|---:|---|---|
| 1 | AI-first | Structured errors, JSON telemetry, headless control. |
| 2 | Spec before code | Every PR cites `docs/specs/**` or `docs/contracts/**`. |
| 3 | Sacred module boundaries | A crate changes only what its spec declares. |
| 4 | Always compiles | `cargo check --workspace` is green. |
| 5 | Performance is a spec | Public APIs include a Performance Contract table. |
| 6 | Zero unsafe without justification | Each unsafe block has a `// SAFETY:` paragraph. |
| 7 | MIT forever | Source files carry SPDX headers. |
| 8 | Headless by default | Engine runs without a display or GPU. |
| 9 | Deterministic replay | Same seed and input yield byte-identical state. |
| 10 | Structured errors only | No string-only shipped errors. |
| 11 | Telemetry by default | Systems emit per-frame structured traces. |
| 12 | Tests ship with code | Add unit, integration, and scenario tests with implementation; add property and visual tests where applicable. |
| 13 | Agent-editor RPC parity | Editor operations and editor-surface agent JSON-RPC methods map one-to-one; headless-only methods are exempt. |
| 14 | Opt-in modularity | Games compile only declared `Nexus.toml` modules. |
| 15 | Extend, do not fork | Use supported extension points before core changes. |

The canonical laws are `docs/architecture/01-principles.md`. A law violation is rejected by `nexus-merge`.

## The Four-Stage Pipeline

| Stage | Requirement |
|---|---|
| Spec | New behavior starts in `docs/specs/`; use `docs/guides/spec-format.md`. |
| Contract | Cross-system interfaces require `docs/contracts/`; use `.claude/commands/contract.md`. |
| Impl | Change only the owner area declared by the governing spec. |
| Test | Add unit, integration, and scenario tests; add property and visual tests where applicable. |

## Subagent Fleet — Routing Table

| Need | Read first |
|---|---|
| Architecture or ADR | `docs/architecture/` and `.claude/agents/architect.md` |
| New or revised behavior | `docs/specs/` and `.claude/commands/spec.md` |
| Cross-system interface | `docs/contracts/` and `.claude/commands/contract.md` |
| Implementation | `.claude/commands/impl.md` and the owning agent definition |
| Tests or scenarios | `docs/guides/testing/` and `.claude/commands/scenario.md` |
| Parallel work | `.claude/commands/parallel.md` and `docs/guides/parallelism-doctrine.md` |
| Review and PR flow | `.claude/commands/review.md`, `.claude/skills/babysit-pr/`, and `docs/guides/pr-workflow.md` |

Use the relevant `.claude/agents/` frontmatter to route work. For a new task: identify the spec, add a contract when crossing a boundary, implement in the named owner area, add tests, run the gate, and use the PR template. Do not claim an uninstalled tool exists: RPC parity auditing is planned, not installed.

## Domain references

| Domain | Canonical reference |
|---|---|
| Editor and MCP | `docs/specs/editor/`, `docs/specs/agent/mcp-server.md` |
| Crate ecosystem | `docs/specs/crates/overview.md` |
| Hub | `docs/specs/hub/overview.md` |
| Mods and sandboxing | `docs/specs/mods/overview.md`, `docs/specs/scripting/sandbox.md` |
| Game scaffolding | `docs/game-template/` and `docs/game-template/nexus-toml.md` |
| Composable solutions | `docs/architecture/08-compose-dont-build.md` and `docs/guides/recipes/` |

Rule of thumb: build-time extensions are crates; player-installed runtime content is a mod. The editor is a focused quick-load, place, inspect, scrub, and telemetry surface, not a code editor.
