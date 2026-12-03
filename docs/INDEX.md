# umwelten-browser-use — Tiered Specifications & Verification Index

Tiered specification packs (`docs/specs/`), protected Tier 0 standards (`docs/standards/`), frozen Golden Pin fixtures (`docs/oracles/`), design decisions (`docs/decisions.jsonl`), and immutable verification runs (`docs/runs/`).

---

## Glossary (`TERM` — Shared Vocabulary)

| Term | Surface Meaning & Boundary Units | Owning Domain |
| :--- | :--- | :--- |
| Desktop | The X display (default `:99`, 1280×800) with openbox and the headed Chromium | desktop |
| Watch view | The noVNC web page on :6080 (`view_only=1` by default) showing the desktop, embedded in the Workbench `Live Browser` pane | desktop |
| Workbench Shell | The `@umwelten/substrate` UI served at `/shell/` by `serveAgent()`, with Chat in the center and `Live Browser` (`components/browser-view.js`) + `Traces` in the right pane | agent |
| Snapshot | A page's accessibility tree as text, with element refs like `[ref=e5]` | agent |
| Browser tools | `browser_*` tools that drive Chromium over CDP by ref | agent |
| Computer tools | `computer_*` tools that see the screen as an image and act at pixel x,y | agent |
| Vision model | A Mycel model whose catalog capabilities include `image-input` | agent |

---

## Tier 0 · Protected External Standards (`docs/standards/`) & Oracles (`docs/oracles/`)

Slow-clock invariants, anti-specs, and Golden Pin fixtures. Never mutated without `person` ratification and explicit `overrides:` citing a `person`-authored decision.

---

## Tier 1 & Tier 2 · Domain Spec Packs (`docs/specs/`)

Organize local packs under domain directories (`domain: <name>`), tag each pack `tier: 1` (policies/goals) or `tier: 2` (volatile world assumptions `W`), and keep a relative Markdown link here.

- [`desktop/live-desktop`](./specs/desktop/live-desktop.md) — Tier 1 · Virtual screen, visible Chromium, watch view
- [`agent/browser-tools`](./specs/agent/browser-tools.md) — Tier 1 · Snapshot-and-ref browser tools over CDP
- [`agent/computer-use`](./specs/agent/computer-use.md) — Tier 1 · Screenshots and pixel input for vision models
- [`agent/habitat-host`](./specs/agent/habitat-host.md) — Tier 1 · `DurableAgent` host, Workbench Shell (`Live Browser`), `/api/*`, model selection, A2A
- [`platform/dev-environment`](./specs/platform/dev-environment.md) — Tier 2 · devenv processes, pinned Umwelten checkout, offline tests, orb portals, external facts

---

## Ledgers & Immutable Verification Runs

- [`decisions.jsonl`](./decisions.jsonl) — Append-only rationale log (`decided`, `accepted_risk`, `deferred`, `open`) + `rejected[]` options and `pins[]`.
- [`runs/`](./runs/) — Immutable timestamped verification outputs (`<YYYY-MM-DDTHH-MM-SSZ>_<short-sha[-dirty]>/`).
