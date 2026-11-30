# Seat 6 — PR7: undo, reset and compare

Plan written before implementation. U6-T5 history increment, based on colour
c10b587; predecessor branches are not merged upstream. This will be a draft
stacked PR against the colour branch, to keep its diff limited to history.
`issue-6` is the existing seat convention, not a verified issue number.

## Scope
Undo restores format/frame, variation, hue, palette and line weight together.
One pointer drag or range gesture is one undo step; no-op/cancel adds none.
Reset returns to the source work, original maximized frame and default colour;
reset is undoable. Hold to compare temporarily previews that original using
pointer or Space/Enter, restores on release/cancel/blur and never changes URL
or history. URL and study link follow committed edits and undo/reset, preserving
unrelated recipe fields. Browser navigation clears editor undo history.
Draft persistence and Seat 7 output/surfaces are deferred.

## Verification
Automated state tests, component interaction tests, pnpm check, Python suite,
and generated HTML island check. Human browser acceptance and cross-lane
review remain pending; assistant checks are not human verification.

Declaration delta: none. Measurement source: existing measured work.
AI Review Log: implementation assisted by ChatGPT; human ACCEPT/REJECT pending.

## Results — 2026-11-30
- `corepack pnpm check`: PASS (111 JavaScript tests, build and conformance).
- `uv run pytest`: PASS (12 tests).
- Mounted Svelte component: mixed edits, undoable reset, grouped sliders,
  keyboard and pointer comparison, pointer identity/cancel, resize undo,
  cancelled resize, recipe preservation and popstate baseline: PASS.
- `/` and `/contribute/` generated HTML: no Svelte islands.
- `git diff --check`: PASS.
- Browser smoke: **not executed successfully**. Chromium launch is blocked by
  the execution environment (`socket() failed: Operation not permitted`).
  No visual/mobile acceptance is claimed. The reproducible browser script is
  `packages/editor/tests/history.browser.mjs`; after the build, serve
  `services/web/dist` on port 4321 and run `node packages/editor/tests/history.browser.mjs`.
  It uses the web workspace Playwright installation; install its Chromium first,
  or set `CHROMIUM_PATH` to an available executable. Optional `EDITOR_TEST_URL`
  overrides the default Create URL.
- Human ACCEPT/REJECT, cross-lane approval and visual acceptance: pending.

Implementation decisions: keep compact snapshots (100 steps maximum); do not
serialize source work or SVG. Comparing changes only preview derivations.
Browser navigation establishes a new undo baseline. Reset restores the canonical
source, not the initially loaded URL recipe. No localStorage in this increment.
