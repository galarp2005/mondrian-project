import { formatSearch } from "./formats.js";
import { restoreSelection } from "./resize.js";
import { colourSearch, readColour } from "./colour.js";
import { readVariation, variationSearch, variationWork } from "./variations.js";

// Recipe fields only. Other query parameters stay in the URL, never in storage.
const FIELDS = ["surface", "orient", "w", "h", "mt", "mr", "mb", "ml", "work", "fmt", "var", "fx", "fy", "fw", "fh", "theta", "pal", "rx", "ry", "lw", "seed"];
const MAX_BYTES = 8192;

export function draftKey(workId, pathname) {
  return `neoplastix:editor-draft:v1:${encodeURIComponent(pathname)}:${encodeURIComponent(workId)}`;
}

export function hasRecipe(search) {
  const q = new URLSearchParams(search);
  return FIELDS.some(key => q.has(key));
}

// Normalize fields owned by the current editor, preserving the other recipe
// fields for the surface/output integration. Matrix remains geometry owner.
export function normalizedSearch(work, search, surface) {
  const selection = restoreSelection(work, search, surface);
  const variation = readVariation(search);
  const varied = variationWork(work, variation);
  return colourSearch(variationSearch(formatSearch(search, selection), variation), readColour(varied, search));
}

export function encodeDraft(workId, search) {
  const q = new URLSearchParams(search);
  const recipe = Object.fromEntries(FIELDS.filter(key => q.has(key)).map(key => [key, q.get(key)]));
  return JSON.stringify({ version: 1, workId, recipe });
}

export function decodeDraft(raw, workId) {
  if (typeof raw !== "string" || raw.length > MAX_BYTES) return null;
  try {
    const data = JSON.parse(raw);
    if (data?.version !== 1 || data.workId !== workId || !data.recipe || typeof data.recipe !== "object" || Array.isArray(data.recipe)) return null;
    const entries = Object.entries(data.recipe);
    if (!entries.length || entries.some(([key, value]) => !FIELDS.includes(key) || typeof value !== "string" || value.length > 256)) return null;
    if (data.recipe.work && data.recipe.work !== workId) return null;
    return new URLSearchParams(entries).toString();
  } catch { return null; }
}

export function restoreDraft(storage, key, work, search, surface) {
  // An explicit recipe wins even if malformed; existing readers supply defaults.
  if (hasRecipe(search)) return { search, restored: false };
  try {
    const saved = decodeDraft(storage.getItem(key), work.id);
    if (saved === null) return { search, restored: false };
    const q = new URLSearchParams(search);
    for (const [key, value] of new URLSearchParams(saved)) q.set(key, value);
    return { search: normalizedSearch(work, q.toString(), surface), restored: true };
  } catch { return { search, restored: false, unavailable: true }; }
}

export function saveDraft(storage, key, work, search, surface) {
  try {
    const data = encodeDraft(work.id, normalizedSearch(work, search, surface));
    // Refuse oversized URL fields rather than producing a draft we cannot read.
    if (decodeDraft(data, work.id) === null) return false;
    storage.setItem(key, data);
    return true;
  } catch { return false; }
}
