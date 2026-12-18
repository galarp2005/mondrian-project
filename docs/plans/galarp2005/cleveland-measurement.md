# U6-T6 — preliminary measurement and interaction bound

Seat 6 (galarp2005), M8/M9.

- Candidate: Cleveland Museum of Art 1967.215, Piet Mondrian, 1927. The museum reports dimensions and Open Access reuse. Candidate allocation and rights confirmation remain pending.
- Measure from the real museum raster, crop frame, select transects, normalize, record all uncertainties. Proposed files under `packages/works/works/cleveland-1927-ryb/`; update the corpus index and count assertions just for the candidate. Keep photograph out of git; use draft review until human verification and publication clearance.
- Gala independently confirms one point, one rectangle edge and one line thickness/extent, documents actual readings and choice, then requests cross-lane human review. Measurement issue is required but the integration lacked permissions to open one in upstream; instructor or Gala should open it using the measurement template.
- Defence proposal: **no internal node dragging**. The editor changes the containing frame within printable bounds and has a minimum 10% frame size. This preserves the measured relationships rather than silently rewriting points; global clip chips deliberately affect the rendered coloured planes, not the measured geometry. Use v1 at x≈0.2230 as an example. Gala should practise explaining the choice and demonstrate it herself.
- Run `pnpm check` and `uv run pytest` on current main plus draft; do not mark human checks accepted without doing them. The assistant validated the draft against JSON Schema and the current Matrix semantic validator and tested plane coverage. Full integration checks pending.
