/** CompositionState defaults, clamp, maximize, URL recipe round-trip. */

import { printableArea, surfaceFromPreset, withOrientation } from "./surface.js";
import { clampLineWeightScale } from "./derive-render-plan.js";

const FORMAT_ASPECT = {
  original: null,
  "1-1": 1,
  "5-4": 5 / 4,
  "4-5": 4 / 5,
  "16-9": 16 / 9,
  "9-16": 9 / 16,
  custom: null,
};

export function defaultState(work, surface) {
  const aspect = work.canvas.width / work.canvas.height;
  const area = printableArea(surface);
  return {
    workId: work.id,
    formatId: "original",
    variationId: "original",
    frame: maximizeFrame(aspect, area),
    theta: 0,
    paletteMode: "direct",
    reflectX: false,
    reflectY: false,
    lineWeightScale: 1,
    fitMode: "liquid-fill",
  };
}

export function maximizeFrame(aspect, area) {
  const boxAspect = area.width / area.height;
  const width = aspect >= boxAspect ? area.width : area.height * aspect;
  const height = aspect >= boxAspect ? width / aspect : area.height;
  return {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
    width,
    height,
  };
}

export function clampFrame(frame, surface) {
  const area = printableArea(surface);
  let { x, y, width, height } = frame;
  width = Math.min(Math.max(width, 1e-6), area.width);
  height = Math.min(Math.max(height, 1e-6), area.height);
  x = Math.min(Math.max(x, area.x), area.x + area.width - width);
  y = Math.min(Math.max(y, area.y), area.y + area.height - height);
  return { x, y, width, height };
}

export function sanitizeState(work, state) {
  const out = structuredClone(state);
  out.theta = wrapTheta(out.theta);
  out.lineWeightScale = clampLineWeightScale(work, out.lineWeightScale);
  out.fitMode = "liquid-fill";
  if (!FORMAT_ASPECT[out.formatId]) out.formatId = "custom";
  return out;
}

export function wrapTheta(theta) {
  if (!Number.isFinite(theta)) return 0;
  return ((theta % 360) + 360) % 360;
}

/** Compact recipe for links and QR codes; never stores SVG or work JSON. */
export function serializeRecipe(recipe) {
  const s = recipe.surface;
  const c = recipe.compositionState;
  const q = new URLSearchParams();
  q.set("v", "1");
  q.set("s", s.preset);
  q.set("w", c.workId);
  if (s.orientation && s.orientation !== "square") q.set("o", s.orientation);
  if (c.formatId !== "original") q.set("f", c.formatId);
  if (c.variationId !== "original") q.set("r", c.variationId);
  q.set("x", compactNumber(c.frame.x));
  q.set("y", compactNumber(c.frame.y));
  q.set("a", compactNumber(c.frame.width));
  q.set("b", compactNumber(c.frame.height));
  if (c.theta) q.set("t", compactNumber(c.theta));
  if (c.paletteMode === "inverted") q.set("p", "i");
  if (c.reflectX) q.set("rx", "1");
  if (c.reflectY) q.set("ry", "1");
  if (c.lineWeightScale !== 1) q.set("l", compactNumber(c.lineWeightScale));
  return q.toString();
}

/** Parse compact U7-T3 recipes and the previous verbose recipe format. */
export function parseRecipe(query, work) {
  const q = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query);
  const compact = q.has("s");
  const preset = q.get(compact ? "s" : "surface") || "sticker-50";
  let surface;
  try {
    surface = surfaceFromPreset(preset);
  } catch {
    surface = surfaceFromPreset("sticker-50");
  }
  surface = withOrientation(surface, q.get(compact ? "o" : "orient") || surface.orientation);
  if (!compact) {
    surface.margins = {
      top: num(q.get("mt"), surface.margins.top),
      right: num(q.get("mr"), surface.margins.right),
      bottom: num(q.get("mb"), surface.margins.bottom),
      left: num(q.get("ml"), surface.margins.left),
    };
  }
  const base = defaultState(work, surface);
  const compositionState = sanitizeState(work, {
    ...base,
    workId: q.get(compact ? "w" : "work") || work.id,
    formatId: q.get(compact ? "f" : "fmt") || base.formatId,
    variationId: q.get(compact ? "r" : "var") || base.variationId,
    frame: clampFrame({
      x: num(q.get(compact ? "x" : "fx"), base.frame.x),
      y: num(q.get(compact ? "y" : "fy"), base.frame.y),
      width: num(q.get(compact ? "a" : "fw"), base.frame.width),
      height: num(q.get(compact ? "b" : "fh"), base.frame.height),
    }, surface),
    theta: wrapTheta(num(q.get(compact ? "t" : "theta"), 0)),
    paletteMode: compact ? (q.get("p") === "i" ? "inverted" : "direct") : q.get("pal") === "inverted" ? "inverted" : "direct",
    reflectX: q.get("rx") === "1",
    reflectY: q.get("ry") === "1",
    lineWeightScale: num(q.get(compact ? "l" : "lw"), 1),
  });
  return { surface, compositionState };
}

function compactNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return String(Number(number.toFixed(3)));
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}


/** U7-T3 (Paula): construye el enlace canónico con receta, nunca con SVG ni JSON. */
export function buildRecipeUrl({ origin = "https://neoplastix.crea-comm.net", pathname = "/create", recipe }) {
  const normalizedPath = pathname.startsWith("/") ? pathname : "/" + pathname;
  const base = origin.replace(/\/+$/, "") + normalizedPath;
  const query = serializeRecipe(recipe).replace(/^\?/, "");
  return base + "?" + query;
}
