import { describe, it, expect } from "vitest";
import { draftKey, hasRecipe, encodeDraft, decodeDraft, restoreDraft, saveDraft } from "../src/draft.js";
const work = { id: "painting-a", canvas: {width:100,height:100}, geometry: {
  points: {x:[{id:"x0",position:0},{id:"x1",position:1}],y:[{id:"y0",position:0},{id:"y1",position:1}]},
  rectangles:[{id:"red",role:"red",x:["x0","x1"],y:["y0","y1"]}], lines:[]
} };
const memory = () => { const data = new Map(); return { getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,v) }; };
describe("versioned local recipe", () => {
  it("isolates works and deployments", () => {
    expect(draftKey("a", "/create/a/")).not.toBe(draftKey("b", "/create/a/"));
    expect(draftKey("a", "/create/a/")).not.toBe(draftKey("a", "/base/create/a/"));
  });
  it("stores recipe fields only, preserving future surface fields", () => {
    const raw = encodeDraft(work.id, "?theta=90&surface=a4&orient=landscape&rx=1&seed=2&tracking=private");
    expect(JSON.parse(raw).recipe.tracking).toBeUndefined();
    expect(new URLSearchParams(decodeDraft(raw, work.id)).get("surface")).toBe("a4");
    expect(new URLSearchParams(decodeDraft(raw, work.id)).get("rx")).toBe("1");
  });
  it.each([null, "broken", "null", "[]", '{"version":2}', "x".repeat(8193), JSON.stringify({version:1,workId:"painting-a",recipe:{theta:90}}), JSON.stringify({version:1,workId:"painting-a",recipe:{svg:"<svg>"}}), JSON.stringify({version:1,workId:"painting-a",recipe:{work:"painting-b"}})])("ignores invalid drafts (%s)", raw => {
    expect(decodeDraft(raw, work.id)).toBeNull();
  });
  it("rejects foreign drafts", () => expect(decodeDraft(encodeDraft("other","?theta=90"), work.id)).toBeNull());
  it("explicit URL fields take precedence, even empty or invalid", () => {
    const storage = { getItem: () => { throw Error("must not read"); } };
    for (const search of ["?theta=0", "?theta=bad", "?fmt=", "?surface=a4", "?seed=9"]) {
      expect(hasRecipe(search)).toBe(true);
      expect(restoreDraft(storage,"key",work,search)).toEqual({search,restored:false});
    }
  });
  it("restores normalized editor state without overwriting unrelated URL fields", () => {
    const storage = memory();
    storage.setItem("key", encodeDraft(work.id,"?fmt=custom&fx=-4&fy=0&fw=0.5&fh=0.5&theta=450&pal=inverted&var=mirror-h&lw=-2"));
    const restored = restoreDraft(storage,"key",work,"?utm_source=gallery");
    const q = new URLSearchParams(restored.search);
    expect(restored.restored).toBe(true);
    expect(q.get("theta")).toBe("90");
    expect(q.get("lw")).toBe("0.25");
    expect(Number(q.get("fx"))).toBeGreaterThanOrEqual(0);
    expect(q.get("utm_source")).toBe("gallery");
    expect(q.get("var")).toBe("mirror-h");
  });
  it("saves canonical defaults and survives unavailable or full storage", () => {
    const storage = memory();
    expect(saveDraft(storage,"key",work,"?theta=bad")).toBe(true);
    expect(new URLSearchParams(decodeDraft(storage.getItem("key"),work.id)).get("theta")).toBe("0");
    const blocked = { getItem(){throw Error("denied");}, setItem(){throw Error("full");} };
    expect(saveDraft(blocked,"key",work,"?theta=90")).toBe(false);
    expect(restoreDraft(blocked,"key",work,"").unavailable).toBe(true);
  });
});
