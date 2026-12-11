import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { describe, expect, it } from "vitest";
import {
  buildHtmlDocument,
  buildCsvDocument,
  buildExportSvg,
  clampFrame,
  clampLineWeightScale,
  defaultState,
  deriveRenderPlan,
  deriveVisibleCells,
  maximizeFrame,
  parseRecipe,
  renderSvg,
  serializeRecipe,
  buildRecipeUrl,
  surfaceFromPreset,
  validateWork,
  vary,
  withOrientation,
  wrapTheta,
} from "../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../works");
const valid = parseYaml(readFileSync(join(root, "fixtures/valid.yml"), "utf8"));

describe("validateWork", () => {
  it("accepts valid.yml", () => {
    expect(validateWork(valid).ok).toBe(true);
  });

  it("rejects unknown point reference", () => {
    const broken = parseYaml(
      readFileSync(join(root, "fixtures/broken/semantic/unknown-point-reference.yml"), "utf8"),
    );
    const r = validateWork(broken);
    expect(r.ok).toBe(false);
    expect(r.path).toContain("geometry.rectangles");
  });

  it("rejects missing chromatic plane", () => {
    const broken = parseYaml(
      readFileSync(join(root, "fixtures/broken/semantic/no-chromatic-plane.yml"), "utf8"),
    );
    expect(validateWork(broken).ok).toBe(false);
  });
});

describe("deriveRenderPlan", () => {
  it("is deterministic and planes below lines", () => {
    const a = deriveRenderPlan(valid, 1);
    const b = deriveRenderPlan(valid, 1);
    expect(a).toEqual(b);
    const planeZ = a.items.filter((i) => i.kind === "plane").every((i) => i.z === 0);
    const lineZ = a.items.filter((i) => i.kind === "line").every((i) => i.z === 1);
    expect(planeZ && lineZ).toBe(true);
  });

  it("clamps scale and keeps positive tracks summing to 1", () => {
    for (const req of [0.25, 1, 2, 99]) {
      const plan = deriveRenderPlan(valid, req);
      const sx = plan.xTracks.reduce((s, t) => s + t.weight, 0);
      const sy = plan.yTracks.reduce((s, t) => s + t.weight, 0);
      expect(sx).toBeCloseTo(1, 9);
      expect(sy).toBeCloseTo(1, 9);
      expect(plan.lineWeightScale).toBeLessThanOrEqual(clampLineWeightScale(valid, 99) + 1e-12);
      expect(plan.xTracks.every((t) => t.weight > 0)).toBe(true);
    }
  });

  it("does not mutate source work", () => {
    const before = structuredClone(valid);
    deriveRenderPlan(valid, 1.5);
    expect(valid).toEqual(before);
  });
});

describe("visible cells", () => {
  it("area shares sum to 1", () => {
    const plan = deriveRenderPlan(valid, 1);
    const { areaShares } = deriveVisibleCells(plan);
    const sum = Object.values(areaShares).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 9);
  });
});

describe("vary", () => {
  it("mirror/rotate agree and invert-contrast is involution on roles", () => {
    const once = vary(valid, "invert-contrast");
    const twice = vary(once, "invert-contrast");
    expect(twice.geometry.rectangles.map((r) => r.role)).toEqual(
      valid.geometry.rectangles.map((r) => r.role),
    );
    const mh = vary(valid, "mirror-h");
    expect(validateWork(mh).ok).toBe(true);
    expect(deriveRenderPlan(mh, 1).items.length).toBe(deriveRenderPlan(valid, 1).items.length);
  });
});

describe("svg", () => {
  it("renders sorted rects", () => {
    const svg = renderSvg(deriveRenderPlan(valid, 1));
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('data-kind="line"');
    expect(svg).toContain('data-role="red"');
  });

  it("emits clipPath for circle / triangle plane clips (D-38)", () => {
    const clipped = structuredClone(valid);
    const red = clipped.geometry.rectangles.find((r) => r.role === "red");
    red.clip = { shape: "circle" };
    const blue = clipped.geometry.rectangles.find((r) => r.role === "blue");
    blue.clip = { shape: "triangle" };
    const plan = deriveRenderPlan(clipped, 1);
    expect(plan.items.find((i) => i.id === red.id).clip.shape).toBe("circle");
    const svg = renderSvg(plan);
    expect(svg).toContain("<clipPath");
    expect(svg).toContain("<circle");
    expect(svg).toContain("<polygon");
    expect(svg).toContain(`clip-path="url(#clip-${red.id})"`);
  });
});

describe("state / recipe", () => {
  it("A4 is 210×297", () => {
    const s = surfaceFromPreset("a4");
    expect(s.width).toBe(210);
    expect(s.height).toBe(297);
  });

  it("default frame is bounded; recipe round-trips", () => {
    const surface = withOrientation(surfaceFromPreset("a4"), "portrait");
    const state = defaultState(valid, surface);
    const framed = clampFrame(state.frame, surface);
    expect(framed.x).toBeGreaterThanOrEqual(surface.margins.left - 1e-12);
    const recipe = { surface, compositionState: { ...state, variationId: "mirror-h" } };
    const q = serializeRecipe(recipe);
    const back = parseRecipe(q, valid);
    expect(back.compositionState.variationId).toBe("mirror-h");
    expect(back.surface.width).toBe(210);
    expect(back.compositionState.frame.width).toBeCloseTo(recipe.compositionState.frame.width, 9);
  });

  it("maximizeFrame centres liquid-fill aspect", () => {
    const area = { x: 0.1, y: 0.1, width: 0.8, height: 0.8 };
    const f = maximizeFrame(1, area);
    expect(f.width).toBeCloseTo(0.8, 9);
    expect(f.height).toBeCloseTo(0.8, 9);
  });

  it("theta banana → 0; wrap works", () => {
    expect(wrapTheta(Number("banana"))).toBe(0);
    expect(wrapTheta(370)).toBeCloseTo(10, 9);
  });
});

/**
 * U7-T2 (Paula): verifica que el SVG exportable conserva la composición
 * y añade los metadatos necesarios para identificar la descarga.
 */
describe("export SVG", () => {
  it("includes the render plan and export metadata", () => {
    const plan = deriveRenderPlan(valid, 1);
    const svg = buildExportSvg(plan, {
      sourceCredit: "Mondrian Project",
      variationId: "original",
      recipe: "surface=sticker-50&var=original",
      appVersion: "0.0.0",
    });

    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<metadata>");
    expect(svg).toContain("<source-credit>Mondrian Project</source-credit>");
    expect(svg).toContain("<variation-id>original</variation-id>");
    expect(svg).toContain(
      "<recipe>surface=sticker-50&amp;var=original</recipe>",
    );
    expect(svg).toContain("<app-version>0.0.0</app-version>");
    expect(svg).toContain('data-kind="plane"');
    expect(svg).toContain('data-kind="line"');
  });
});

/**
 * U7-T2 (Paula): verifica que las exportaciones CSV y HTML contienen
 * los datos de la composición y el SVG completo.
 */
describe("client exports", () => {
  it("builds a CSV from the render plan", () => {
    const plan = deriveRenderPlan(valid, 1);
    const csv = buildCsvDocument(plan);

    expect(csv.startsWith('"id","kind","role","x0","y0","x1","y1"')).toBe(true);
    expect(csv).toContain('"plane"');
    expect(csv).toContain('"line"');
    expect(csv.split("\n").length).toBe(plan.items.length + 1);
  });

  it("builds standalone HTML containing the complete SVG", () => {
    const plan = deriveRenderPlan(valid, 1);
    const svg = buildExportSvg(plan, {
      sourceCredit: "Mondrian Project",
      variationId: "original",
      recipe: "surface=sticker-50",
      appVersion: "0.0.0",
    });

    const html = buildHtmlDocument({
      svgMarkup: svg,
      title: "Mondrian study",
      credit: "Mondrian Project",
      recipeUrl: "https://example.test/create/demo/",
    });

    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("<title>Mondrian study</title>");
    expect(html).toContain("<svg");
    expect(html).toContain("<metadata>");
    expect(html).toContain("Mondrian Project");
  });
});


/** U7-T3 (Paula): la QR transporta una receta compacta, nunca el dibujo completo. */
describe("U7-T3 QR recipe", () => {
  it("keeps the MVP recipe short and free of graphic payloads", () => {
    const surface = withOrientation(surfaceFromPreset("sticker-50"), "square");
    const state = defaultState(valid, surface);
    const recipe = {
      surface,
      compositionState: {
        ...state,
        variationId: "mirror-h",
        theta: 12,
        paletteMode: "inverted",
        reflectX: true,
      },
    };
    const query = serializeRecipe(recipe);
    expect(query.length).toBeLessThanOrEqual(150);
    expect(query).not.toContain("<svg");
    expect(query).not.toContain("geometry");
    expect(query).not.toContain("rectangles");
    expect(query).not.toContain("data:image");
    expect(query).not.toContain("%7B");
  });

  it("round-trips the recipe selectors and transforms", () => {
    const surface = withOrientation(surfaceFromPreset("sticker-50"), "square");
    const state = defaultState(valid, surface);
    const recipe = {
      surface,
      compositionState: {
        ...state,
        variationId: "mirror-h",
        theta: 12,
        paletteMode: "inverted",
        reflectX: true,
      },
    };
    const back = parseRecipe(serializeRecipe(recipe), valid);
    expect(back.compositionState.workId).toBe(recipe.compositionState.workId);
    expect(back.compositionState.variationId).toBe("mirror-h");
    expect(back.compositionState.theta).toBeCloseTo(12, 3);
    expect(back.compositionState.paletteMode).toBe("inverted");
    expect(back.compositionState.reflectX).toBe(true);
  });

  it("still reads the previous verbose recipe format", () => {
    const back = parseRecipe(
      "?surface=a4&orient=portrait&var=mirror-h&theta=12&pal=inverted&rx=1",
      valid,
    );
    expect(back.surface.width).toBe(210);
    expect(back.compositionState.variationId).toBe("mirror-h");
    expect(back.compositionState.paletteMode).toBe("inverted");
    expect(back.compositionState.reflectX).toBe(true);
  });
});

/** U7-T3 (Paula): el enlace QR apunta al origen público y solo lleva la receta. */
describe("U7-T3 canonical recipe URL", () => {
  it("builds a public recipe URL without graphic payloads", () => {
    const surface = withOrientation(surfaceFromPreset("sticker-50"), "square");
    const state = defaultState(valid, surface);
    const url = buildRecipeUrl({
      recipe: { surface, compositionState: state },
    });
    expect(url.startsWith("https://neoplastix.crea-comm.net/create?")).toBe(true);
    expect(url.length).toBeLessThanOrEqual(190);
    expect(url).not.toContain("<svg");
    expect(url).not.toContain("%7B");
    expect(url).not.toContain("localhost");
  });

  it("strips a trailing slash on the origin before joining the path", () => {
    const surface = surfaceFromPreset("sticker-50");
    const state = defaultState(valid, surface);
    const url = buildRecipeUrl({
      origin: "https://neoplastix.crea-comm.net/",
      recipe: { surface, compositionState: state },
    });
    expect(url.startsWith("https://neoplastix.crea-comm.net/create?")).toBe(true);
    expect(url).not.toContain(".net//create");
  });
});
