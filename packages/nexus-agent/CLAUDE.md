<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->
# developerz-ai/nexus-engine — packages/nexus-agent

> Workspace brain — established by the developerz.ai maintainer agent for the maintainers of this repository from this workspace, then owned by
> its maintainers. Correct it in place; setup never overwrites a brain that exists.

Agent system crate plus a private Bun adapter; owns the headless agent RPC surface other lanes call.

The gate is the repo root’s: `bin/check` (see the root `CLAUDE.md`).

## Structure

src/ implementation, tests/, Cargo member and Bun workspace member via its own package.json.

## Conventions

Every editor operation is one JSON-RPC method; structured JSON errors and telemetry; no println! in shipped code; ./bin/check gates both lanes.
