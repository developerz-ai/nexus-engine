# AI-first scorecard

> This card is the repository's own — established by the developerz.ai maintainer agent for the maintainers of this repository; each onboarding run rewrites the file whole, the latest run wins, and the same card is stored on the platform.

- Run: `run_02ff4e9159134c209d80f3c3c5ceef0c`
- Computed: 2026-12-04T21:34:14.617Z
- Proof: **proved** — every command ran green at head.
- Score: 13 of 15 items ok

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

- .mcp.json established

## `commands` — ok

- .claude/commands already present, left alone

## `access` — gap

- landed 2 of 7 asked: SENTRY_ACCESS_TOKEN, SENTRY_HOST
- still missing: OPENROUTER_API_KEY, NX_LOG_LEVEL, NX_TELEMETRY, NX_REPLAY_SEED, NX_RUSTC_WRAPPER

## `layout` — gap

- partial house layout
- no apps/ at the repository root

## `smoke_test` — ok

- packages/nexus-hal/tests/smoke.rs in the repository
- run by ./bin/check exited 0 at head (9.9s)

## `env_example` — ok

- .env.example already present, left alone

## `agents_md` — ok

- AGENTS.md already present, left alone

## `per_workspace_brains` — ok

- packages/genres/CLAUDE.md established
- packages/nexus-hal/CLAUDE.md established
- packages/nexus-agent/CLAUDE.md established
- packages/nexus-core/CLAUDE.md established

## `docs_readme` — ok

- docs/README.md already present, left alone

## `gate_proved` — ok

- ./bin/check exited 0 at head (9.9s)
