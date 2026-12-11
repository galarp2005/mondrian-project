# Editor PR 4 — corner resize

Enable the four outer corners on current upstream main (952b3b5), after formats PR #33. Preserve the opposite corner, allow free aspect, and constrain the frame to the printable area. Pointer cancellation restores the starting selection; keyboard arrows move 1%, or 5% with Shift. Custom geometry survives reload and browser navigation through fmt/fx/fy/fw/fh.

Reuse Matrix bounds and the existing format URL writer. The 10% minimum is an editor choice. Keep 44px targets reachable on small frames. The square sticker-50 reference remains provisional until selectable surfaces are integrated. Preserve current exports and compact QR; handles belong only to the editor and are hidden in print.

Review the old draft for duplicated state, unnecessary comments, cancellation, multi-pointer input and malformed URLs. Verify geometry with unit tests and interactions in a browser, then run pnpm check, pytest and static-route island checks. Human review remains pending; assistant-run checks are not human verification.

Declaration delta: none. Measurement source: existing Matrix geometry.

Branch naming follows the merged U6 PRs: U6 identifies Seat 6, not GitHub issue 6. Instructor confirmation of this exception remains pending.

## Verification — 2026-12-11

Assistant-run on upstream 952b3b5 with Node 24.24.0 and pnpm 10.30.0:

- `pnpm check`: 85 unit tests, 29 static pages, build assertions and conformance passed. Existing lint scripts remain placeholders.
- `uv run pytest`: 12 passed.
- Chromium: all 7 format/resize browser tests passed. Covers four corners on desktop/mobile, fixed opposite anchor, source immutability, reload, keyboard minimum, non-overlapping mobile targets, history, preset reset, cancellation and ignoring a second pointer. Second-pointer/cancel events are synthetic; this is not physical multi-touch device testing.
- Browser tests used a temporary HTTP server for the built site; Astro preview was unavailable in this environment.
- `/` and `/contribute/` built HTML contain no Astro islands. `git diff --check` passed.

## AI Review Log

| Prompt / tool | ACCEPT or REJECT | Human verified? |
| --- | --- | --- |
| ChatGPT — adapt the existing resize draft to current main, simplify repeated code and add focused comments | ACCEPT — requested by the author; reuse current format state and Matrix geometry helpers | Pending for this revision |
| ChatGPT — geometry tests and browser regression coverage | ACCEPT — assistant-run results above | Pending |

No human approval or merge is claimed. Physical surface integration remains later work. Existing export and QR behavior is retained; this PR does not implement a print layout or redesign SVG/HTML export dimensions.
