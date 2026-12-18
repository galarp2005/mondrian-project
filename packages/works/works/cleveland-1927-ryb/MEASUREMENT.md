# Measurement — `cleveland-1927-ryb`

**Status: preliminary proposal, not accepted.** U6-T6 / M8, Seat 6. The assistant prepared this pixel-based draft; Gala has not yet performed the required independent human measurements or accepted the AI suggestions. Do not merge before those checks, rights clearance and cross-lane review.

| Field | Value |
| --- | --- |
| Work | Piet Mondrian, *Composition with Red, Yellow, and Blue* (1927) |
| Catalogue | Cleveland Museum of Art, 1967.215 — [object record](https://www.clevelandart.org/art/1967.215) |
| Size | 49.5 × 49.5 cm, unframed (495 × 495 mm) |
| Reproduction | [CMA print JPEG](https://openaccess-cdn.clevelandart.org/1967.215/1967.215_print.jpg), 3352 × 3400 px |
| Reproduction SHA-256 | `d4c605557f89af2f1d55acc2b49a46dce12fa0c5715d4548039d6459abe6497c` |
| Crop | (130,130)–(3190,3190), 3060 × 3060 px; approximate painted square, excludes surrounding frame/shadow |
| Operator | Assistant-assisted preliminary measurement, 18 December 2026; Gala review pending |
| Wall time | Initial assistant raster pass ~3 minutes (download to final transects); student verification timing pending |

## Scope and method

This is a mature orthogonal composition: primary colour fields, black horizontal/vertical lines and neutral off-white fields. It is not a lozenge, coloured-line, multi-grey, Boogie Woogie or curved/diagonal wrong-partition work. The original photograph is not stored in git. The catalogue distinguishes the outer frame from the square canvas; crop values are a conservative approximation and should be checked independently.

1. Open the official 3352 × 3400 RGB reproduction at original size; pixel origin is top left. Crop approximate painted area to the 3060 px square above.
2. On each sample row or column, take the median mean-RGB brightness of the 21 parallel rows/columns centred on the listed location. Search only the indicated window for pixels with mean RGB < 75. Record first and last matching pixel (last exclusive), then the median of each edge across the samples.
3. For each band compute center = (left + right) / 2 and thickness = right − left. Normalize each center as (center − 130) / 3060 and thickness as thickness / 3060. The rectangles meet at line centres; explicit line overlays obscure their shared boundaries.
4. Identify extents by reading the junctions in the source; map them to the adjoining rail center or canvas border. Two red fields remain distinct across the upper horizontal line. Treat the off-white ground as one neutral role rather than claiming distinct measured grey pigments.
5. For each colour sample take the channel-wise median of a 41 × 41 px patch around the centre below and convert sRGB to HSL. These are reproduction colours, not calibrated paint measurements.

## Raw geometry measurements

All inputs are coordinates in the original raster, not the normalized crop.

| Rail | Scan positions (original px) | Search window (px) | Median band edges (px) | Center normalized | Thickness normalized | Extent |
| --- | --- | --- | --- | --- | --- | --- |
| v1 | y=250,450,900,1200,1500,2000,2500,3000 | x=750–870 | 785.5–839.0 | 0.2230 | 0.0175 | full height |
| v2 | y=3010,3050,3100,3140 | x=1950–2120 | 2000.5–2082.5 | 0.6247 | 0.0268 | lower row |
| v3 | y=850,1100,1500,2000,2500,2800 | x=2990–3120 | 3035.0–3082.0 | 0.9570 | 0.0154 | between h1 and h3 |
| h1 | x=250,450,1000,1500,2200,2700,3150 | y=600–720 | 633–685 | 0.1729 | 0.0170 | full width |
| h2 | x=250,450,650 | y=1240–1380 | 1271–1353 | 0.3863 | 0.0268 | left column |
| h3 | x=1000,1400,1700,2200,2600,3100 | y=2880–3000 | 2918–2968 | 0.9193 | 0.0163 | from v1 to right edge |

## Swatches

| Role | Patch centre (x,y) | Median RGB | Measured HSL |
| --- | --- | --- | --- |
| red | 450,370 | 207,78,68 | 4.3°,59.1%,53.9% |
| yellow | 3130,1700 | 225,205,138 | 46.2°,59.2%,71.2% |
| blue | 1400,3060 | 40,101,160 | 209.5°,60.0%,39.2% |
| white | 1800,1800 | 218,217,213 | 48°,6.3%,84.5% |
| black | 810,1800 | 33,32,35 | 260°,4.5%,13.1% |

## Uncertainty

Working position tolerance ~0.008 (about 24.5 px), thickness tolerance ~0.004 (about 12 px). These are conservative preliminary estimates, not empirical standard deviations. Perspective, the slightly irregular frame, ragged painted edges, shadows and threshold choice affect the result. No claims of millimetre-exact pigment or geometry. Four decimal places preserve the normalization calculation but do not imply that precision.

## Independent manual checks (Gala must complete)

- [ ] Verify crop edges and the point at the intersection of full-height vertical v1 and upper horizontal h1. Compare approximately (812,659) px against source; normalized (0.2230,0.1729).
- [ ] Verify the right edge of the large central white rectangle at the yellow divider v3, approximately x=3058.5 px; normalized x=0.9570.
- [ ] Verify horizontal h2 at x≈450: read its thickness across approximately y=1272–1353 px and its extent from left crop boundary to v1.
- [ ] Record independently measured values, actual student wall time and any adjustments; confirm source and candidate allocation with instructor.
- [ ] Have a different-lane human check the reproduction, source, rights, geometry and sign the review. Only then change `provenance.review.status` to accepted with reviewer/date.

## AI-critical checkpoint proposal

Reject copying the existing reference work or inserting guessed fractions from a thumbnail: this artwork has its own six rails and eight planes. The draft uses numerical transects from the museum's actual reproduction instead. Gala must personally decide and verify this proposed REJECT before presenting it as her own defended choice.

## Rights

Museum catalogue [1967.215](https://www.clevelandart.org/art/1967.215) explicitly permits copying, modifying and distributing this work without permission. The [CMA API](https://openaccess-api.clevelandart.org/api/artworks/1967.215) returned `share_license_status: CC0`. EU row follows the project's recorded public-domain term for Mondrian (d. 1944). The US row records the official CMA reuse declaration and requests the instructor's per-work US clearance under D-32 before publication. No source pixels or reproduction photographs in git; credit is study after the named work. The draft must not be merged until the instructor confirms publication clearance, or it must stay outside the published corpus.

## Assistant-run validation

JSON Schema Draft 2020-12 and the current Matrix semantic validator passed for this work; all eight planes cover the normalized square without overlap. Full pnpm/pytest/CI and human validation are not represented as completed.
