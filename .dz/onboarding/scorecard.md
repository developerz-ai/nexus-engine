# AI-first scorecard

> This card is the repository's own — established by the developerz.ai maintainer agent for the maintainers of this repository; each onboarding run rewrites the file whole, the latest run wins, and the same card is stored on the platform.

- Run: `run_fd363ef02984436781acb17e85adfc0a`
- Computed: 2026-12-13T23:42:39.954Z
- Proof: **proved** — every command ran green at head.
- Score: 12 of 15 items ok

## `policy` — ok

- .dz/maintainer/maintainer.yml already present, left alone
- .dz/maintainer/reviewer.md already present, left alone

## `brain` — ok

- CLAUDE.md already present, left alone

## `roster` — ok

- .claude/agents already present, left alone

## `skills` — ok

- .claude/skills already present, left alone

## `scripts` — ok

- bin/setup repaired
- bin/dev already present, left alone
- bin/check already present, left alone
- bin/stop already present, left alone
- down: ./bin/stop (bin)
- ./bin/setup exited 0 at head (0.3s)

## `wiring` — ok

- .mcp.json already present, left alone

## `commands` — ok

- .claude/commands already present, left alone

## `access` — gap

- landed 2 of 7 asked: SENTRY_ACCESS_TOKEN, SENTRY_HOST
- still missing: OPENROUTER_API_KEY, NX_LOG_LEVEL, NX_REPLAY_SEED, NX_RUSTC_WRAPPER, NX_TELEMETRY

## `layout` — gap

- partial house layout
- no apps/ at the repository root

## `smoke_test` — ok

- packages/nexus-hal/tests/smoke.rs in the repository
- run by ./bin/check exited 0 at head (9.8s)

## `env_example` — ok

- .env.example already present, left alone

## `agents_md` — ok

- AGENTS.md already present, left alone

## `per_workspace_brains` — gap

- The root Cargo workspace covers packages, games, and tools; the root Bun workspace declares scripts, nexus-hal, genres, nexus-agent, and a styles glob (Cargo.toml and package.json).
- Root CLAUDE.md provides repository-wide guidance, and scripts/CLAUDE.md provides Bun scripts workspace guidance. Other workspace members have no dedicated CLAUDE.md; their guidance is repository-wide only.

## `docs_readme` — ok

- docs/README.md already present, left alone

## `gate_proved` — ok

- ./bin/check exited 0 at head (9.8s)
