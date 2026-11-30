// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { getQueriesForElement, fireEvent } from "@testing-library/svelte";
import { mount, unmount, tick } from "svelte";
import { draftKey, encodeDraft, decodeDraft } from "../src/draft.js";
import Editor from "../src/Editor.svelte";
const work = {
  id: "test", title: "Test", year: 1930, canvas: { width: 100, height: 100 },
  geometry: {
    points: { x: [{id:"x0",position:0},{id:"x1",position:0.3},{id:"x2",position:1}], y: [{id:"y0",position:0},{id:"y1",position:1}] },
    rectangles: [{id:"red",role:"red",x:["x0","x1"],y:["y0","y1"]}],
    lines: [{id:"v",orientation:"v",center:"x1",extent:["y0","y1"],thickness:0.05}],
  },
};
let component;
let view;
const key = draftKey("test", "/create/test/");
const button = name => view.getByRole("button", {name,exact:true});
const recipe = () => new URLSearchParams(decodeDraft(localStorage.getItem(key), "test"));
async function open(search = "") {
  if (component) await unmount(component);
  document.body.innerHTML = "";
  history.replaceState({}, "", "/create/test/" + search);
  const container = document.createElement("div");
  document.body.append(container);
  component = mount(Editor, {target:container,props:{work,galleryHref:"/gallery/test/",galleryIndexHref:"/gallery/"}});
  view = { container, ...getQueriesForElement(container) };
  await tick();
  for (const el of container.querySelectorAll("details")) el.open = true;
}
beforeEach(() => { localStorage.clear(); });
afterEach(async () => { if(component) await unmount(component); component=null; document.body.innerHTML=""; vi.restoreAllMocks(); });
describe("draft in the editor", () => {
  it("restores edits on a bare-URL remount with empty undo history", async () => {
    await open();
    await fireEvent.click(button("16:9"));
    await fireEvent.click(button("Mirror horizontal"));
    await fireEvent.click(button("90°"));
    await fireEvent.click(button("Invert palette"));
    await fireEvent.click(button("0.5×"));
    await open("?utm_source=gallery");
    expect(recipe().get("theta")).toBe("90");
    expect(button("16:9").getAttribute("aria-pressed")).toBe("true");
    expect(button("Mirror horizontal").getAttribute("aria-pressed")).toBe("true");
    expect(button("Invert palette").getAttribute("aria-pressed")).toBe("true");
    expect(view.getByRole("slider",{name:/Line weight/}).value).toBe("0.5");
    expect(button("Undo").disabled).toBe(true);
    expect(view.getByRole("status").textContent).toContain("restored");
    expect(new URL(view.getByRole("link",{name:"View SVG study"}).href).search).toBe(location.search);
    expect(new URLSearchParams(location.search).get("utm_source")).toBe("gallery");
  });
  it("gives partial explicit recipes priority without mixing draft fields", async () => {
    localStorage.setItem(key,encodeDraft("test","?theta=90&pal=inverted&fmt=16-9"));
    await open("?theta=180");
    expect(view.getByRole("slider",{name:/Hue/}).value).toBe("180");
    expect(button("Invert palette").getAttribute("aria-pressed")).toBe("false");
    expect(button("16:9").getAttribute("aria-pressed")).toBe("false");
    expect(recipe().get("theta")).toBe("180");
    expect(recipe().get("pal")).toBe("direct");
  });
  it("persists input, undo and reset but never comparison", async () => {
    await open();
    const hue=view.getByRole("slider",{name:/Hue/});
    await fireEvent.input(hue,{target:{value:90}});
    expect(recipe().get("theta")).toBe("90");
    await fireEvent.change(hue);
    const raw=localStorage.getItem(key);
    await fireEvent.keyDown(button("Hold to compare"),{key:" "});
    expect(localStorage.getItem(key)).toBe(raw);
    await fireEvent.keyUp(button("Hold to compare"),{key:" "});
    await fireEvent.click(button("Reset"));
    expect(recipe().get("theta")).toBe("0");
    await fireEvent.click(button("Undo"));
    expect(recipe().get("theta")).toBe("90");
    await fireEvent.click(button("Reset"));
    await open();
    expect(view.getByRole("slider",{name:/Hue/}).value).toBe("0");
  });
  it("persists only completed pointer resize, not cancelled previews", async () => {
    await open();
    await fireEvent.click(button("90°"));
    const raw = localStorage.getItem(key);
    const corner = button("Resize Bottom right corner with arrow keys");
    corner.setPointerCapture = () => {};
    corner.hasPointerCapture = () => true;
    corner.releasePointerCapture = () => {};
    view.container.querySelector(".resize-space").getBoundingClientRect = () => ({width:400,height:400});
    async function pointer(type,x,y) {
      const e = new MouseEvent(type,{bubbles:true,button:0,clientX:x,clientY:y});
      Object.defineProperty(e,"pointerId",{value:1});
      await fireEvent(corner,e);
    }
    await pointer("pointerdown",400,400);
    await pointer("pointermove",300,300);
    expect(localStorage.getItem(key)).toBe(raw);
    await pointer("pointercancel",300,300);
    expect(localStorage.getItem(key)).toBe(raw);
    await pointer("pointerdown",400,400);
    await pointer("pointerup",300,300);
    expect(recipe().get("fmt")).toBe("custom");
    const width = recipe().get("fw");
    await open();
    expect(new URLSearchParams(location.search).get("fw")).toBe(width);
    expect(view.container.querySelector(".editor-study__painting").style.width).toBe(Number(width)*100+"%");
  });
  it("does not reload an old draft on popstate", async () => {
    await open();
    await fireEvent.click(button("90°"));
    history.pushState({},"","/create/test/");
    await fireEvent(window,new PopStateEvent("popstate"));
    expect(view.getByRole("slider",{name:/Hue/}).value).toBe("0");
    expect(recipe().get("theta")).toBe("0");
    expect(button("Undo").disabled).toBe(true);
  });
  it("keeps controls and URL working when writes fail", async () => {
    await open();
    vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("quota");});
    await fireEvent.click(button("90°"));
    expect(new URLSearchParams(location.search).get("theta")).toBe("90");
    expect(view.getByRole("status").textContent).toContain("could not be saved");
    await fireEvent.click(button("Undo"));
    expect(new URLSearchParams(location.search).get("theta")).toBe("0");
  });
  it("survives a denied localStorage getter", async () => {
    vi.spyOn(window,"localStorage","get").mockImplementation(()=>{throw Error("denied");});
    await open();
    expect(view.getByRole("status").textContent).toContain("unavailable");
    await fireEvent.click(button("90°"));
    expect(new URLSearchParams(location.search).get("theta")).toBe("90");
  });
});
