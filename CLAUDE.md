<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# Nexus Engine — Mastermind

**Every agent run on this repository loads CLAUDE.md as its project brain.**

## 15 Laws — Non-Negotiables

| # | Law | One-line test |
|---|---|---|
| 1 | AI-first | structured errors + JSON telemetry + headless drivable |
| 2 | Spec before code | every PR cites a `docs/specs/**` or `docs/contracts/**` path |
| 3 | Sacred module boundaries | crate touches only what its spec declares |
| 4 | Always compiles | `cargo check --workspace` green before push |
| 5 | Performance is a spec | every public API has a Performance Contract table |
| 6 | Zero unsafe without justification | `unsafe` block requires `// SAFETY:` paragraph |
| 7 | MIT forever | every source file has SPDX header |
| 8 | Headless by default | engine boots and runs with no display, no GPU |
| 9 | Deterministic replay | same seed + same inputs = byte-identical state |
| 10 | Structured errors only | no string-only errors in shipped code |
| 11 | Telemetry by default | every system emits per-frame structured trace |
| 12 | Tests ship with code | PR adds impl → PR adds unit + integration + scenario |
| 13 | Agent–Editor RPC parity | every editor button = one agent RPC; orphan auditor is planned, not installed (`docs/specs/editor/rpc-parity.md`) |
| 14 | Opt-in modularity | no game compiles code it does not declare in `Nexus.toml` |
| 15 | Extend, don't fork | engine-core src untouched without an ADR; use a crate / plugin / mod / script / RPC / editor override |

A PR that violates a law is rejected by `nexus-merge` without human review.

## Stack

| Tool | Version | Pin |
|---|---|---|
| Rust | 1.95 | `rust-toolchain.toml:6` (channel + rustfmt/clippy) |
| Bun | 1.4.4 | `scripts/.bun-version:1` |
| Biome | 2.6.8 | `scripts/package.json:14` |
| TypeScript | ^7.0.2 | `scripts/package.json:16` |
| cargo-nextest | 0.9.85 | `scripts/lib/versions.toml:10` |
| cargo-deny | 0.19.0 | `scripts/lib/versions.toml:11` |

Rust 1.95 · edition 2021 · MSRV 1.95: wgpu 29 · rapier2d/3d 0.32 · glam 0.32 · mlua 0.11 · rune 0.14 · thiserror 2 · tokio 1 · quinn 0.11 · serde/serde_json · bincode 3 · toml 1.1 · tracing-subscriber 0.3 (json) · naga 29 · criterion 0.8 · proptest 1 · clap 4 · syn 2 · image 0.25 · gltf 1.4 · zstd 0.13.

## Commands

| Command | Effect |
|---|---|
| `./bin/setup` | rustup + channel from `rust-toolchain.toml`, bun (floor `scripts/.bun-version`), cargo-nextest/cargo-deny from `scripts/lib/versions.toml`, `bun install --frozen-lockfile`. Exit 69 = tool missing. |
| `./bin/check` | THE gate. Exit 69 = gate tool missing. Runs: `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo check --workspace --all-targets`, `cargo nextest run --workspace --profile ci`, `cargo deny check`, `(cd scripts; bun test; bun x biome check .)`. Then blocking SPDX sweep of `crates/`, `packages/`, `scripts/`, `docs/`, `.github/`. Finally attempts `cargo audit`, advisory and nonblocking even if it fails or is unavailable. |
| `./bin/dev` | `cargo run -p nexus-cli --` |
| `./bin/stop` | no-op |
| `bun run scripts/check` | TS gate set: fmt · clippy · biome · shellcheck · deny |
| `bun test` | script tests |

## Structure

| Path | Count | Contents |
|---|---|---|
| `crates/` | 0 | empty — both remaining system crates relocated to `packages/` |
| `packages/` | 35 | 13 system crates: `packages/nexus-hal`, `packages/nexus-core`, `packages/nexus-net`, `packages/nexus-assets`, `packages/nexus-renderer`, `packages/nexus-physics`, `packages/nexus-agent`, `packages/nexus-audio`, `packages/nexus-cli`, `packages/nexus-editor`, `packages/nexus-engine`, `packages/nexus-script`, `packages/nexus-merge`; plus `packages/sdks/nexus-agent-sdk-rs` 1 SDK, `packages/genres/` 16, `packages/styles/` 5 · 70 `.rs` files |
| `games/` | 4 | `games/nexus-fps` `games/nexus-platformer` `games/nexus-rpg` `games/nexus-rts` |
| `tools/` | 2 | `tools/nexus-codegen` `tools/nexus-scenario` |
| `scripts/` | 62 | Bun workspace · 14 scripts under `scripts/bin/` · one test per bin |
| `docs/` | 413 `.md` | `docs/architecture/` · `docs/specs/` · `docs/contracts/` · `docs/guides/` · `docs/prior-art/` · `docs/game-template/` · `docs/games/` |
| `.claude/` | 119 / 14 / 15 | agents / commands / skills |

Cargo workspace = `crates/` + `packages/` + `games/` + `tools/` (`Cargo.toml:10-30`). Configured Bun workspace entries: `scripts/` + `packages/nexus-hal/` + `packages/genres/` + `packages/nexus-agent/` + `packages/styles/*` (`package.json:5`). The styles glob currently matches no package manifests.

## Conventions

| Rule | Where |
|---|---|
| SPDX MIT header, first two lines, no blank line before | `docs/guides/file-conventions.md:12-21` · CI scans `crates/`, `packages/`, `scripts/`, `docs/`, `.github/` |
| Rust: `#![forbid(unsafe_code)]`; every `unsafe` needs a `// SAFETY:` paragraph | `Cargo.toml:41` · Law 6 |
| Errors & logs: thiserror only; `anyhow` banned in `nexus-*`; no string-only errors; structured JSON to stderr, never `println!` outside `examples/`/`tests/` | `docs/architecture/03-tech-stack.md:185` · Law 10 · Law 11 |
| Rust hygiene: `cargo fmt --all` + `cargo clippy --all-targets -- -D warnings` before commit | `bin/check:30` |
| TS/JS: Biome is the only linter — `bun x biome check .` from `scripts/` | `scripts/CLAUDE.md:37` |
| WGSL: `naga` validates manually; the repo ships no shader sources and no gate runs one | `bin/setup:176` |
| Commit `<system>: <imperative>` · 50/72 | `CONTRIBUTING.md:21` |
| Branch `<system>/<short-desc>` | `CONTRIBUTING.md:17` |
| Never commit red — `cargo check --workspace` green | Law 4 · `Cargo.toml:5` |

## Four-Stage Pipeline

`spec → contract → impl → test` · spec-author → contract-author → domain-engineer → test-author

1. **Spec.** New behavior → a spec under `docs/specs/` first. Use `docs/guides/spec-format.md`.
2. **Contract.** Crosses a system boundary → a contract under `docs/contracts/` first.
3. **Impl.** Domain engineer reads spec + contract, writes code in the crate the spec names.
4. **Test.** `test-author` adds unit + integration + scenario + property + visual (where applicable). Coverage floor per `docs/guides/testing/coverage.md`.

## Subagent Fleet

119 agents · 14 commands · 15 skills. Independent tasks → dispatch N subagents in one message. Never `isolation: worktree`. Parallel subagents share this one checkout; crate boundaries are the natural lock; shared roots (workspace `Cargo.toml`, docs indexes, per-game `Nexus.toml`) stay with coordinator. After every parallel batch → `integration-resolver`.

PR pipeline: `/babysit-pr [PR#]` → `/open-pr` → `/wait-for-ci` → `/pr-rebase-and-recover` → `/wait-for-coderabbit` → `/coderabbit-triage` → `/fix-from-coderabbit` → `/coderabbit-reply` → `/coderabbit-resolve` → `/wait-for-ci` → `/pr-merge` → `/pr-changelog`.

Stop conditions are in `docs/guides/mastermind-pr-loop.md`, including exit after three review rounds without convergence.

## Forbidden Behaviors

- Inventing performance numbers. Unknown target → write `[BENCHMARK NEEDED]`.
- Skipping the contract step when the change crosses a system boundary.
- Writing impl before the spec exists.
- Generic errors (`anyhow::anyhow!("...")` in shipped code, or string-only error returns).
- Unstructured logs (`println!`, `eprintln!`) outside `examples/` and `tests/`.
- `unsafe` without a `// SAFETY:` paragraph that proves the invariants.
- Editing `docs/architecture/00-vision.md` or `docs/architecture/01-principles.md` without an ADR.
- Single-threaded execution when work is parallelizable. Default is N subagents in flight.

## Quickstart for a New Task

1. Read the relevant spec under `docs/specs/`; if the change crosses a boundary, read the contract.
2. Choose the subagent from the routing table; multiple specs touched → `/parallel <task>` (or dispatch the subagents directly in one message).
3. After impl: dispatch `test-author`, `perf-engineer`, `code-reviewer`, `security-reviewer` in parallel; `merge-bot` gives the verdict.

When in doubt: vision → `docs/architecture/00-vision.md` · law → `docs/architecture/01-principles.md` · spec format → `docs/guides/spec-format.md` · writing a subagent → `docs/guides/subagent-fleet-style.md` · how many subagents → `docs/guides/parallelism-doctrine.md` · onboarding → `docs/guides/ai-dev-onboarding.md`.

## Next-session bootstrap

1. Read `CLAUDE.md` end-to-end, then `docs/INTEGRATION-REPORT.md` (post-32-agent state — what was reconciled, where stubs/conflicts remain).
2. Pick from `docs/architecture/decisions-open.md` (`[DECISION NEEDED]`) and `docs/architecture/benchmarks-pending.md` (`[BENCHMARK NEEDED]`); spawn the relevant subagent from the routing table above.
3. Cross-check `docs/architecture/cross-agent-flags.md` if the task touches a file authored by multiple agents.
