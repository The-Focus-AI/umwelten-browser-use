---
kind: spec
id: dev-environment
title: Dev environment and orb setup
domain: platform
tier: 2
status: active
version: 2
---

# Dev environment and orb setup

## Intent

One `devenv up` runs the whole system (desktop, demo site, agent, chat) from pinned Nix packages, `pnpm test` + `pnpm typecheck` verify the server offline without Xvfb, `devenv test` proves the full Xvfb desktop offline on Linux, and an Amp orb runs the same processes with portals for chat and the watch view.

## Acceptance Criteria

- **[four-processes]**: `devenv up` starts `desktop` (watch view :6080), `demo-site` (:7710), `agent` (:7702, serving `/shell/` and `/api/*`), and `chat` (:7700, standalone `chat-ui.ts` pointed at `:7702`); none of them start under `devenv test`.
- **[offline-test-suite]**: `pnpm typecheck` runs `tsc --noEmit` against the vendored Umwelten packages, `pnpm test` runs `test/server.test.ts` (3/3 Vitest checks, no Xvfb required), and `devenv test` runs `agent/smoke.ts` with the offline model on its own display, CDP port and site port, printing one PASS/FAIL line per drill and failing on any FAIL.
- **[umwelten-from-pinned-checkout]**: Umwelten's TypeScript sources run from a checkout at `UMWELTEN_REV` (`7ca407c341a772272d36a88da84516f2032b94bd`), reusing a matching sibling `../umwelten` checkout with installed `node_modules` or cloning into `var/vendor/umwelten` and installing with Umwelten's pinned `packageManager`, with both `agent/node_modules` and `test/node_modules` linked to it; re-running `scripts/umwelten-vendor` at the same commit is idempotent.
- **[orb-portals]**: In an orb, `amp orb services ensure` runs each process inside `devenv shell` from `.amp/services.yaml` and gives portals only for the chat page and the view-only watch page.

## World Assumptions

- **[mycel-catalog-image-input]**: Mycel's `GET /v1/models` lists `image-input` in a model's `capabilities` when it takes images; on 2026-12-01 only `z-ai/glm-5.3-flash` did (DeepSeek V4.1 Flash and Claude Opus 5.5 did not). Breakage symptom: the startup log says "browser only" for a model known to see images, or a model errors on image tool results.
- **[umwelten-packages-private]**: `@umwelten/agent`, `@umwelten/pi`, and `@umwelten/substrate` are private workspace packages, so they come from the pinned Umwelten source checkout (`UMWELTEN_REV`), not npm. Breakage symptom: `scripts/umwelten-vendor` install fails or imports of `@umwelten/*` do not resolve.
- **[playwright-ai-snapshot-api]**: playwright-core 1.65.1 provides `page.ariaSnapshot({ mode: "ai" })` with `[ref=…]` refs and `page.getByRef(ref)`. Breakage symptom: smoke check `snapshot-has-refs` fails.

## Oracles

- **[vitest-and-typecheck-green]**: `pnpm typecheck` exits 0 and `pnpm test` exits 0 with 3/3 tests passing in `test/server.test.ts` offline without Xvfb.
- **[devenv-test-green]**: `devenv test` exits 0 with every `agent/smoke.ts` smoke line PASS (11 drills on Linux/Nix with Xvfb).
