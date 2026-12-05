<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->
# Standards

> established by the developerz.ai maintainer agent for the maintainers of this repository from what onboarding read and ran in this repo, then owned by
> its maintainers. Correct it in place; setup never overwrites a page that exists.

The file convention requires the SPDX and copyright headers on the first two lines (`docs/guides/file-conventions.md`). The `bin/check` tracked-file sweep and `.github/workflows/ci.yml` enforce only an SPDX identifier within the first 15 lines for nonexempt files.

Rule → enforcement: No unsafe without SAFETY → `Cargo.toml` workspace lint `unsafe_code = forbid`. Typed errors, no anyhow in nexus-* → Law 10, `docs/architecture/03-tech-stack.md`. Rust format and lint clean → `cargo fmt --all -- --check` and `cargo clippy --workspace --all-targets -- -D warnings` in `bin/check`. Typecheck and tests → `cargo check --workspace --all-targets` and `cargo nextest run --workspace --profile ci` in `bin/check`. Dependency policy → `cargo deny check` with `deny.toml`. TS/JS → `bun test` and `bun x biome check .` from `scripts/`. Tests ship with code → `docs/guides/testing/coverage.md` and `scripts/lib/test-policy.toml`. Advisory audit is nonblocking → `bin/check`, `.cargo/audit.toml`.
