<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# API

> established by the developerz.ai maintainer agent for the maintainers of this repository from what onboarding read and ran in this repo, then owned by
> its maintainers. Correct it in place; setup never overwrites a page that exists.

Public surfaces are declared, not implemented: agent JSON-RPC methods underpin the MCP server (`docs/specs/agent/mcp-server.md`) and the editor (`docs/specs/editor/rpc-parity.md`). CLI contract: `docs/game-template/cli.md` (`bin/dev` emits `{"tool":"nexus","version":"0.1.0","status":"stub",...}`). Script CLIs are registered in `scripts/manifest.toml` and `scripts/index.json` (`docs/specs/scripts/overview.md`). `nexus add` is declared but not implemented (`scripts/manifest.toml:341`, `scripts/index.json:1283`). Cross-system boundaries require a contract under `docs/contracts/` before code.
