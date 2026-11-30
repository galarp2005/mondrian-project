import { describe, it, expect } from "vitest";
import { createHistory } from "../src/history.js";
const original = { selection: { frame: { x: 0, y: 0, width: 1, height: 1 }, formatId: "original" }, variationId: "original", colour: { theta: 0, paletteMode: "direct", lineWeightScale: 1 } };
describe("editor undo", () => {
  it("restores all fields together and can undo reset", () => {
    const h = createHistory(original);
    const edited = structuredClone(original);
    edited.selection.frame.width = 0.5;
    edited.variationId = "mirror-h";
    edited.colour = { theta: 90, paletteMode: "inverted", lineWeightScale: 0.5 };
    h.commit(edited);
    h.commit(original);
    expect(h.undo()).toEqual(edited);
    expect(h.undo()).toEqual(original);
    expect(h.canUndo).toBe(false);
    expect(h.undo()).toBeNull();
  });
  it("ignores no-op edits and isolates stored snapshots", () => {
    const next = structuredClone(original);
    const h = createHistory(next);
    expect(h.commit(next)).toBe(false);
    next.colour.theta = 90;
    h.commit(next);
    next.colour.theta = 180;
    expect(h.undo()).toEqual(original);
  });
  it("bounds history and clears it on navigation", () => {
    const h = createHistory({ n: 0 }, 2);
    for (let n = 1; n <= 4; n++) h.commit({ n });
    expect(h.undo()).toEqual({ n: 3 });
    expect(h.undo()).toEqual({ n: 2 });
    expect(h.undo()).toBeNull();
    h.commit({ n: 8 });
    h.clear({ n: 9 });
    expect(h.canUndo).toBe(false);
    expect(h.commit({ n: 9 })).toBe(false);
  });
});
