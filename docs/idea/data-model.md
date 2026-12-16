<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 Nexus Engine contributors -->

# Data model

> established by the developerz.ai maintainer agent for the maintainers of this repository from what onboarding read and ran in this repo, then owned by
> its maintainers. Correct it in place; setup never overwrites a page that exists.

The world state is ECS-based: `packages/nexus-core` owns ECS, scheduler, jobs, memory, math, events, structured errors and telemetry bus (spec `docs/specs/core/ecs.md`). Law 9 requires same seed + inputs to yield byte-identical state; Law 8 requires headless boot; mod state is sandboxed to tiers declared in `mod.toml::[mod].tier` (`docs/specs/mods/overview.md`). No persisted database schema exists in this checkout.
