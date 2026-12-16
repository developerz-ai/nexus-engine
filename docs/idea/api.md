<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# API

> established by the developerz.ai maintainer agent for the maintainers of this repository from what onboarding read and ran in this repo, then owned by
> its maintainers. Correct it in place; setup never overwrites a page that exists.

The agent surface is JSON-RPC over QUIC/WS (`packages/sdks/nexus-agent-sdk-rs`, spec `docs/specs/agent/api.md`); the MCP server wraps it (`docs/specs/agent/mcp-server.md`). Each editor operation maps to one agent RPC (Law 13); the parity auditor binary is planned, not installed. CLI shims under `scripts/` accept `--json` envelopes and are indexed in `scripts/index.json` from `scripts/manifest.toml`. Contracts between systems are under `docs/contracts/`.
