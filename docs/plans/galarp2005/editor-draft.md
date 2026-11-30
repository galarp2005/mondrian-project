# Seat 6 — Block 8: local draft persistence

Plan before code. Based on history branch 5c667b6 (15-step undo).
Save to a new fork branch only; do not open a PR yet.

## Scope and decisions
Automatically save a versioned compact recipe in localStorage, scoped to the
work and deployment path. Restore on initial mount only when no explicit recipe
parameter is present. URL recipes win as a whole; never mix a partial shared
recipe with a previous user's draft. Popstate is always authoritative.
Normalize editor fields with the existing readers. Preserve other known recipe
fields for the later Seat 7 integration; do not store arbitrary query strings,
work geometry, SVG, or undo history. Unknown URL parameters stay in the URL.
Persist slider input and completed resize, undo and reset; cancelled resize and
comparison never save transient previews. Restore initializes an empty 15-step
undo history. Reset saves the original so old edits do not reappear.
Missing, invalid, oversized, foreign or future-version drafts are ignored.
Storage denial/quota errors must not break editing; show a concise status.
SSR never accesses browser storage. No API and no Matrix or export changes.

## Acceptance
Unit tests for draft validation, isolation and URL precedence; mounted editor
checks for remount restoration, reset/undo persistence, comparison, popstate and
storage denial. pnpm check, pytest and public HTML island checks. Browser visual
checks and human review remain distinct and pending unless actually completed.

Declaration delta: none. Measurement source: existing work.
AI Review: ChatGPT implementation; human ACCEPT/REJECT pending.

## Results — 2026-11-30
- `corepack pnpm check`: PASS, 133 JavaScript tests including 22 new draft tests;
  build and schema/render-plan conformance pass.
- `uv run pytest`: PASS, 12 tests.
- Generated `/` and `/contribute/`: no Svelte island.
- `git diff --check`: PASS.
- Mounted-component tests cover bare URL/remount recovery, independent explicit
  recipes, input/undo/reset persistence, comparison isolation, resize cancel and
  completion, popstate, write quota and denied localStorage getter.
- Visual browser/mobile review has not been performed in this increment.
- Human verification/AI ACCEPT-REJECT and cross-lane review remain pending.

The 15-step history stays in memory and is intentionally not restored after
reload. Shared recipe URLs become the latest draft when opened; a bare route
without a draft starts at the source without creating storage until edited.
Storage holds the current editor fields plus any known surface/reflection recipe
fields already present in the URL. Implementing those deferred controls remains
Seat 7 integration work; this increment does not claim to render them.
