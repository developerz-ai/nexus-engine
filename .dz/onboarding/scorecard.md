# AI-first scorecard

> This card is the repository's own — established by the developerz.ai maintainer agent for the maintainers of this repository; each onboarding run rewrites the file whole, the latest run wins, and the same card is stored on the platform.

- Run: `run_5d1949681d9c4890b09fd71c4d4da338`
- Computed: 2026-12-05T13:46:29.851Z
- Proof: **unprovable** — `bin/check` did not run green at head on this box. Nothing in the repository’s own code was changed to force it; the excerpt below is the record.
- Score: 11 of 15 items ok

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

- bin/setup already present, left alone
- bin/dev already present, left alone
- bin/check already present, left alone
- bin/stop already present, left alone
- down: ./bin/stop (bin)
- ./bin/setup exited 0 at head (1.1s)

## `wiring` — ok

- .mcp.json already present, left alone

## `commands` — ok

- .claude/commands already present, left alone

## `access` — gap

- landed 2 of 10 asked: SENTRY_ACCESS_TOKEN, SENTRY_HOST
- still missing: PUBLIC_TREE_PRIVATE_WORDS, DEVELOPERZ_API_KEY, OPENROUTER_API_KEY, ANTHROPIC_API_KEY, NX_LOG_LEVEL, NX_TELEMETRY, NX_REPLAY_SEED, NX_RUSTC_WRAPPER

## `layout` — gap

- partial house layout
- no apps/ at the repository root

## `smoke_test` — unprovable

- packages/nexus-core/tests/smoke.rs in the repository
- ./bin/check at head: red, exit 1 (14.7s)

## `env_example` — ok

- .env.example already present, left alone

## `agents_md` — ok

- AGENTS.md already present, left alone

## `per_workspace_brains` — ok

- scripts/CLAUDE.md already present, left alone
- packages/genres/CLAUDE.md already present, left alone
- packages/nexus-core/CLAUDE.md already present, left alone
- packages/nexus-hal/CLAUDE.md already present, left alone
- packages/nexus-agent/CLAUDE.md already present, left alone

## `docs_readme` — ok

- docs/README.md already present, left alone

## `gate_proved` — unprovable

- ./bin/check at head: red, exit 1 (14.7s)
