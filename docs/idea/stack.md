<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->
# Stack

> established by the developerz.ai maintainer agent for the maintainers of this repository from what onboarding read and ran in this repo, then owned by
> its maintainers. Correct it in place; setup never overwrites a page that exists.

Rust 1.95 with rustfmt and clippy from `rust-toolchain.toml`, edition 2021, MSRV 1.95 (`Cargo.toml`). Bun 1.4.4 from `scripts/.bun-version`; tool pins in `scripts/lib/versions.toml` include cargo-nextest 0.9.85, cargo-deny 0.16.2, shellcheck 0.10.0, and ruff 0.7.4. For fresh cargo-deny installs, `bin/setup` raises the pin to a 0.22.3 floor; an existing executable in `$HOME/.cargo/bin` is retained without a version check. Formatting in `rustfmt.toml` and `clippy.toml`, JS/TS linting in `biome.json`, dependency policy in `deny.toml`, advisory policy in `.cargo/audit.toml`. No compose file or database.
