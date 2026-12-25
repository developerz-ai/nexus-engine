<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# Nexus Engine — Mastermind

**Every agent run on this repository loads CLAUDE.md as its project brain.**

## 15 Laws (Non-Negotiables)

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
| 13 | Agent–Editor RPC parity | every editor button = one agent RPC; CI orphan auditor is planned, not installed (`docs/specs/editor/rpc-parity.md`) |
| 14 | Opt-in modularity | no game compiles code it does not declare in `Nexus.toml` |
| 15 | Extend, don't fork | engine-core src untouched without an ADR; use a crate / plugin / mod / script / RPC / editor override |

A PR that violates a law is rejected by `nexus-merge` without human review.

## Conventions

| Rule | Where |
|---|---|
| SPDX MIT header, first two lines, no blank line before | `docs/guides/file-conventions.md:12-21` · CI scans `crates/`, `packages/`, `scripts/`, `docs/`, `.github/` (`.github/workflows/ci.yml:328`) |
| Rust: `#![forbid(unsafe_code)]`; every `unsafe` needs a `// SAFETY:` paragraph | `Cargo.toml:41` · Law 6 |
| Errors & logs: thiserror only; `anyhow` banned in `nexus-*`; no string-only errors; structured JSON to stderr, never `println!` outside `examples/`/`tests/` | `docs/architecture/03-tech-stack.md:185` · Law 10 · Law 11 |
| Rust hygiene: `cargo fmt --all` + `cargo clippy --all-targets -- -D warnings` before commit | `bin/check:30` |
| TS/JS: Biome is the only linter — `bun x biome check .` from `scripts/` | `scripts/CLAUDE.md:37` |
| WGSL: `naga` validates manually; the repo ships no shader sources and no gate runs one | `bin/setup:176` |
| Commit `<system>: <imperative>` · 50/72 | `CONTRIBUTING.md:21` |
| Branch `<system>/<short-desc>` | `CONTRIBUTING.md:17` |
| Never commit red — `cargo check --workspace` green | Law 4 · `Cargo.toml:5` |

## Stack (Tools + Versions)

| Tool | Version | Pin |
|---|---|---|
| Rust | 1.95 | `rust-toolchain.toml:6` (channel + rustfmt/clippy) |
| Bun | 1.5.0 | `scripts/.bun-version:1` |
| Biome | 2.6.10 | `scripts/package.json:14` · `scripts/lib/versions.toml:26` |
| TypeScript | ^7.0.2 | `scripts/package.json:16` |
| cargo-nextest | 0.9.85 | `scripts/lib/versions.toml:10` |
| cargo-deny | 0.19.0 | `scripts/lib/versions.toml:11` |

Rust 1.95 · edition 2021 · MSRV 1.95 — key deps pinned to minor: wgpu 29 · rapier2d/3d 0.32 · glam 0.32 · mlua 0.11 · rune 0.14 · thiserror 2 · tokio 1 · quinn 0.11 · serde/serde_json · bincode 3 · toml 1.1 · tracing-subscriber 0.3 (json) · naga 29 · criterion 0.8 · proptest 1 · clap 4 · syn 2 · image 0.25 · gltf 1.4 · zstd 0.13.

**Finding code:** ask the `ulsp` MCP server before a grep and read loop: `explore`, `relations`, and `impact` before a change.

## Commands

| Command | Effect |
|---|---|
| `./bin/setup` | rustup + channel from `rust-toolchain.toml`, bun (floor `scripts/.bun-version`), cargo-nextest/cargo-deny from `scripts/lib/versions.toml`, `bun install --frozen-lockfile`. Exit 69 = tool missing. |
| `./bin/check` | THE gate. Exit 69 = gate tool missing. |
| `./bin/dev` | `cargo run -p nexus-cli --` (`bin/dev:8`) |
| `./bin/stop` | no-op (`bin/stop:7`) |
| `bun run scripts/check` | TS gate set: fmt, clippy, biome, shellcheck, deny (`scripts/bin/check.ts:40`) |
| `bun test` | script tests (`package.json:8`) |

`./bin/check` hard gates: `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo check --workspace --all-targets`, `cargo nextest run --workspace --profile ci`, `cargo deny check`, `(cd scripts; bun test; bun x biome check .)`. Blocking SPDX sweep matches CI: `crates/`, `packages/`, `scripts/`, `docs/`, `.github/`; `SPDX-License-Identifier:` in first 15 lines of each non-exempt tracked file. Generated, binary, lock and pin files are exempt; exact patterns are in `docs/specs/scripts/overview.md` under SPDX acceptance policy. Missing headers and file-enumeration failures fail the gate; filenames NUL-delimited. `cargo audit` is advisory only.

## Response Rules (condensed)

| Rule | |
|---|---|
| Execute. No preamble. | Lead with action. |
| Read before speculating. | Read the spec before touching code. |
| Disagree when wrong. | State the correction. |
| Terse. Fragments OK. | Drop articles, filler, hedging. |
| Code/commands/paths verbatim. | Only prose gets compressed. |

## Structure

| Path | Count | Contents |
|---|---|---|
| `crates/` | 0 | empty — both remaining system crates relocated to `packages/` |
| `packages/` | 35 crates · 70 `.rs` files | 13 system crates (`packages/nexus-core` `packages/nexus-hal` `packages/nexus-assets` `packages/nexus-renderer` `packages/nexus-physics` `packages/nexus-audio` `packages/nexus-net` `packages/nexus-script` `packages/nexus-agent` `packages/nexus-editor` `packages/nexus-cli` `packages/nexus-merge` `packages/nexus-engine`) · `packages/sdks/nexus-agent-sdk-rs` 1 SDK · `packages/genres/` 16 · `packages/styles/` 5 · HAL's and the agent crate's private Bun workspace adapters |
| `games/` | 4 | `games/nexus-fps` `games/nexus-platformer` `games/nexus-rpg` `games/nexus-rts` |
| `tools/` | 2 | `tools/nexus-codegen` `tools/nexus-scenario` |
| `scripts/` | 62 | Bun workspace · 14 scripts under `scripts/bin/` · one test per bin |
| `docs/` | 413 `.md` | `docs/architecture/` · `docs/specs/` · `docs/contracts/` · `docs/guides/` · `docs/prior-art/` · `docs/game-template/` · `docs/games/` |
| `.claude/` | 119 / 14 / 15 | agents / commands / skills |

Cargo workspace = `crates/` + `packages/` + `games/` + `tools/` (`Cargo.toml:10-30`). Bun workspace = `scripts/` + `packages/nexus-hal/` + `packages/genres/` + `packages/nexus-agent/` + `packages/styles/*` (`package.json:5`); HAL's and the agent crate's private adapters add no JS implementation, the `packages/styles/*` glob matches nothing (no per-style `package.json`), and the table's other system crates plus `packages/sdks/nexus-agent-sdk-rs` are Cargo-only. Python remains a deferred placeholder outside the workspace.

## Editor scope, MCP, and parity

| Aspect | Status |
|---|---|
| Editor scope | narrow on purpose — quick-load + place + inspect + scrub + telemetry; NOT a code editor; NOT a long-form authoring suite |
| Editor ↔ Agent parity | Law 13 applies now: every editor operation requires an agent JSON-RPC method. Only the CI auditor is **planned, not installed**; `docs/specs/editor/rpc-parity.md:98` describes it, but `scripts/check-rpc-parity` is absent and `scripts/check` has no parity gate |
| MCP server | public interop layer — one server, every MCP host; spec at `docs/specs/agent/mcp-server.md` |
| Code editing | VS Code / Cursor / Zed via post-v1.0 extensions (`docs/specs/editor/vscode-extension.md`, `docs/specs/editor/zed-extension.md`) |

## Four-Stage Pipeline

| Stage | Trigger | Artifact | Author |
|---|---|---|---|
| Spec | New behavior | `docs/specs/<system>/...` (use `docs/guides/spec-format.md`) | spec-author |
| Contract | Crosses system boundary | `docs/contracts/<a>-<b>.md` | contract-author |
| Impl | Spec exists; contract exists if the change crosses a system boundary | code in the crate the spec names | domain-engineer |
| Test | Impl done | unit + integration + scenario + property + visual (where applicable); coverage floor per `docs/guides/testing/coverage.md` | test-author |

## Subagent Fleet (key)

| Metric | Value |
|---|---|
| Agents | 119 |
| Commands | 14 |
| Skills | 15 |

| Rule | |
|---|---|
| Routing | Every task routes to a subagent; full roster at `docs/guides/subagent-fleet.md` |
| Parallelism | Independent tasks → dispatch N subagents in **one message**; never serialize unless a downstream task literally needs an upstream artifact (cross-boundary impl needs the contract file written first) |
| Isolation | **Never `isolation: worktree`** — parallel subagents share this one checkout; give each a disjoint file set — crate boundaries are the natural lock — and keep shared roots (workspace `Cargo.toml`, `Nexus.toml`, docs indexes) with the coordinator |
| Reconciliation | After every parallel batch → `integration-resolver` |

## Project Slash Commands

| command | purpose |
|---|---|
| `/spec <system>` | route to `spec-author` for that system |
| `/contract <a-b>` | route to `contract-author` |
| `/impl <spec-path>` | read spec → route to right engineer → impl + tests |
| `/feature <ask>` | end-to-end feature/bug sweep: understand → slice by crate → build → gate → PR → merge |
| `/planx <ask>` | write a self-contained execution plan for another AI — plan only, no implementation |
| `/scenario <name>` | author or run a TOML scenario |
| `/bench <crate>` | `perf-engineer` bench + baseline compare |
| `/triage` | `crash-triager` clusters + opens fix PRs |
| `/review` | `code-reviewer` + `security-reviewer` + `docs-style-enforcer` in parallel |
| `/parallel <task>` | `orchestrator` splits and dispatches |
| `/sync-glossary` | `glossary-keeper` sweep |
| `/release <store>` | `release-engineer` runs per-store recipe |
| `/deploy <env> <target>` | `deploy-engineer` runs per-target recipe |
| `/onboard` | `onboarding-coach` walks the user through |

## PR Pipeline (skills)

| Step | Skill | Purpose |
|---|---|---|
| 1 | `open-pr` | open PR from current branch with conventional-commits title, spec body, scenario list, bench deltas |
| 2 | `wait-for-ci` | block until checks finish; emit JSON verdict; handle reruns + timeout |
| 3 | `pr-rebase-and-recover` | recover from stale base or failed CI when needed |
| 4 | `wait-for-coderabbit` | block until `coderabbitai[bot]` posts review; re-trigger via `@coderabbitai review` if missing |
| 5 | `coderabbit-triage` | fetch all CR threads via GraphQL; classify each (bug/nit/suggestion/opinion/wrong); emit accept/reject/discuss plan |
| 6 | `fix-from-coderabbit` | apply accepted fixes via domain subagent; build; run scoped tests; commit; push |
| 7 | `coderabbit-reply` | post threaded replies via GraphQL `addPullRequestReviewThreadReply`; rejection template cites principle anchor |
| 8 | `coderabbit-resolve` | mark threads resolved via GraphQL `resolveReviewThread` (REST cannot) |
| 9 | `wait-for-ci` | re-run CI after fixes |
| 10 | `pr-merge` | squash-merge with conventional commit message; delete branch; post release-note line; refuses if any CR thread unresolved or any law violation |
| 11 | `pr-changelog` | Keep-a-Changelog entry from Conventional Commits title + spec ref |

`/babysit-pr [PR#]` drives the numbered sequence above.

CodeRabbit posts as `coderabbitai[bot]` (or `coderabbitai`). **REST cannot resolve review threads** — use GraphQL `resolveReviewThread`. `nexus-merge` bot may approve in lieu of human review.

Kill-switch (auto-escalation to human): 3 CR rounds without convergence → open `[ESCALATE]` issue, exit loop · CI red 2× same root cause → route to `ci-engineer`, pause pushes · merge conflict 2× same loop → route to `architect`, tag `needs-design-review` · touches `docs/architecture/00-vision.md` or `docs/architecture/01-principles.md` → require human + ADR, no auto-merge.

Stop conditions: `docs/guides/mastermind-pr-loop.md`.

## Crates ecosystem

| Spec | Path |
|---|---|
| Discovery | `docs/specs/crates/discovery.md` |
| Categories | `docs/specs/crates/categories.md` |
| Plugin trait | `docs/specs/crates/plugin-trait.md` |
| Rails plugin model | `docs/specs/crates/rails-plugin-model.md` |
| Overview | `docs/specs/crates/overview.md` |

| Manifesto | Law | Path |
|---|---|---|
| Modularity | 14 | `docs/architecture/06-modularity.md` |
| Extend, don't fork | 15 | `docs/architecture/07-extend-dont-fork.md` |

Rust-native, compile-time extension lane (Law 14).

## nexus-hub

| Aspect | Detail |
|---|---|
| Role | Federated **index + curation + verification** layer — not storage |
| Canonical sources | Crates on crates.io, mods on marketplaces, assets on CC0 libraries |
| Hub functions | Indexes all sources; adds Nexus-specific metadata; hosts signed verification attestations; serves JSON-first API |
| Status | Ships **v1.0** (resolved 2026-05-17) |
| Spec | `docs/specs/hub/overview.md` |
| Federation protocol | `docs/specs/hub/federation.md` |
| Self-host | `docs/guides/hub/self-hosting.md` |

## Scripts convention

| Rule | Detail |
|---|---|
| Every CLI under `scripts/` | tested, parameterized, JSON-emitting, registered in `scripts/manifest.toml` |
| Agent-readable index | `scripts/index.json` (regenerate with `scripts/index-scripts`) |
| Overview spec | `docs/specs/scripts/overview.md` |
| `nexus add` | **declared, not implemented** |
| Pipeline spec | `docs/specs/scripts/nexus-add-resolution.md` |

## Forbidden Behaviors (condensed)

| Behavior | Instead |
|---|---|
| Inventing performance numbers | Unknown target → write `[BENCHMARK NEEDED]` |
| Skipping the contract step when the change crosses a system boundary | Write the contract first |
| Writing impl before the spec exists | Write the spec first |
| Generic errors (`anyhow::anyhow!`) in shipped code, or string-only error returns | Use `thiserror` with structured errors |
| Unstructured logs (`println!`, `eprintln!`) outside `examples/` and `tests/` | Rust: structured JSON to stderr using `tracing` (Law 11); scripts: `scripts/lib/log.ts` |
| Mod specs relaxing the capability sandbox | Extend, never relax, `docs/specs/scripting/sandbox.md` |
| `unsafe` without a `// SAFETY:` paragraph that proves the invariants | Add the SAFETY paragraph |
| Editing `docs/architecture/00-vision.md` or `docs/architecture/01-principles.md` without an ADR | Open an ADR first |
| Single-threaded execution when work is parallelizable | Default is N subagents in flight |

## Quickstart for a New Task

| Step | Action |
|---|---|
| 1 | Read the relevant spec under `docs/specs/`; if the change crosses a boundary, read the contract |
| 2 | Choose the subagent from the Subagent Fleet section above (full roster: `docs/guides/subagent-fleet.md`); multiple specs touched → `/parallel <task>` (or dispatch the subagents directly in one message) |
| 3 | After impl: dispatch `test-author`, `perf-engineer`, `code-reviewer`, `security-reviewer` in parallel; `merge-bot` gives the verdict |

**When in doubt:**

| Need | Go to |
|---|---|
| Vision | `docs/architecture/00-vision.md` |
| Law | `docs/architecture/01-principles.md` |
| Spec format | `docs/guides/spec-format.md` |
| Writing a subagent | `docs/guides/subagent-fleet-style.md` |
| How many subagents | `docs/guides/parallelism-doctrine.md` |
| Onboarding | `docs/guides/ai-dev-onboarding.md` |

## Next-session bootstrap

| Step | Action |
|---|---|
| 1 | Read `CLAUDE.md` end-to-end, then `docs/INTEGRATION-REPORT.md` (post-32-agent state — what was reconciled, where stubs/conflicts remain) |
| 2 | Pick from `docs/architecture/decisions-open.md` (`[DECISION NEEDED]`) and `docs/architecture/benchmarks-pending.md` (`[BENCHMARK NEEDED]`); spawn the relevant subagent (see Subagent Fleet above or `docs/guides/subagent-fleet.md`) |
| 3 | Cross-check `docs/architecture/cross-agent-flags.md` if the task touches a file authored by multiple agents |

Engine source exists but is Phase 0 scaffold — the 35 crates and 70 `.rs` files under `packages/` listed above, plus 4 games and 2 tools; every crate, game and tool declares `Status: stub (Phase 0 scaffold)` (`packages/nexus-core/src/lib.rs:7`). The tree stays spec-driven (Law 2): new behavior starts at a spec.

## Note

No git worktrees — work directly in this checkout. If a task needs subagents, run them as a team in this same checkout: split the work into disjoint pieces so no two agents touch the same files.
