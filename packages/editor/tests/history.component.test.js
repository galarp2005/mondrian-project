// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { getQueriesForElement, fireEvent } from "@testing-library/svelte";
import { mount, unmount, tick } from "svelte";
import Editor from "../src/Editor.svelte";
const work = {
  title: "Test", year: 1930, canvas: { width: 100, height: 100 },
  geometry: {
    points: { x: [{id:"x0",position:0},{id:"x1",position:0.3},{id:"x2",position:1}], y: [{id:"y0",position:0},{id:"y1",position:1}] },
    rectangles: [{id:"red",role:"red",x:["x0","x1"],y:["y0","y1"]}],
    lines: [{id:"v",orientation:"v",center:"x1",extent:["y0","y1"],thickness:0.05}],
  },
};
let view;
let component;
const button = name => view.getByRole("button", { name, exact: true });
const q = key => new URLSearchParams(location.search).get(key);
beforeEach(async () => {
  localStorage.clear();
  history.replaceState({}, "", "/create/test/?seed=42");
  const container = document.createElement("div");
  document.body.append(container);
  component = mount(Editor, { target: container, props: { work, galleryHref: "/gallery/test/", galleryIndexHref: "/gallery/" } });
  view = { container, ...getQueriesForElement(container) };
  for (const el of view.container.querySelectorAll("details")) el.open = true;
  await tick();
});
afterEach(async () => { await unmount(component); document.body.innerHTML = ""; });
describe("history in the mounted editor", () => {
  it("undoes mixed edits and reset, preserving recipe and study link", async () => {
    expect(button("Undo").disabled).toBe(true);
    await fireEvent.click(button("16:9"));
    await fireEvent.click(button("Mirror horizontal"));
    await fireEvent.click(button("90°"));
    await fireEvent.click(button("Invert palette"));
    await fireEvent.click(button("0.5×"));
    await fireEvent.click(button("Reset"));
    expect(q("fmt")).toBe("original");
    await fireEvent.click(button("Undo"));
    expect([q("fmt"), q("var"), q("theta"), q("pal"), q("lw")]).toEqual(["16-9", "mirror-h", "90", "inverted", "0.5"]);
    for (let i = 0; i < 5; i++) await fireEvent.click(button("Undo"));
    expect(button("Undo").disabled).toBe(true);
    expect(q("seed")).toBe("42");
    expect(q("fmt")).toBe("original");
    expect(new URL(view.getByRole("link", {name:"View SVG study"}).href).search).toBe(location.search);
    await fireEvent.click(button("Reset"));
    expect(button("Undo").disabled).toBe(true);
  });
  it("groups range input events into one undo step", async () => {
    const hue = view.getByRole("slider", { name: /Hue/ });
    for (const value of [30, 60, 90]) await fireEvent.input(hue, { target: { value } });
    await fireEvent.change(hue);
    expect(q("theta")).toBe("90");
    await fireEvent.click(button("Undo"));
    expect(q("theta")).toBe("0");
    expect(button("Undo").disabled).toBe(true);
  });
  it("compares transiently using keyboard and restores on release and blur", async () => {
    await fireEvent.click(button("90°"));
    const painting = view.container.querySelector(".editor-study__painting");
    const edited = painting.getAttribute("style");
    const search = location.search;
    const compare = button("Hold to compare");
    await fireEvent.keyDown(compare, { key: " " });
    expect(compare.getAttribute("aria-pressed")).toBe("true");
    expect(painting.getAttribute("style")).not.toBe(edited);
    expect(location.search).toBe(search);
    await fireEvent.keyUp(compare, { key: " " });
    expect(painting.getAttribute("style")).toBe(edited);
    await fireEvent.keyDown(compare, { key: "Enter" });
    await fireEvent.blur(compare);
    expect(compare.getAttribute("aria-pressed")).toBe("false");
    await fireEvent.click(button("Undo"));
    expect(button("Undo").disabled).toBe(true);
  });
  it("commits pointer resize once, ignores cancellation and restores pointer comparison", async () => {
    const corner = button("Resize Bottom right corner with arrow keys");
    const compare = button("Hold to compare");
    for (const el of [corner, compare]) {
      el.setPointerCapture = () => {};
      el.hasPointerCapture = () => true;
      el.releasePointerCapture = () => {};
    }
    view.container.querySelector(".resize-space").getBoundingClientRect = () => ({ width: 400, height: 400 });
    async function pointer(target, type, x, y, id = 1) {
      const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y });
      Object.defineProperty(event, "pointerId", { value: id });
      await fireEvent(target, event);
    }
    await pointer(corner, "pointerdown", 400, 400);
    await pointer(corner, "pointermove", 350, 350);
    await pointer(corner, "pointermove", 300, 300);
    await pointer(corner, "pointerup", 300, 300);
    expect(q("fmt")).toBe("custom");
    await fireEvent.click(button("Undo"));
    expect(q("fmt")).toBe("original");
    expect(button("Undo").disabled).toBe(true);
    await pointer(corner, "pointerdown", 400, 400);
    await pointer(corner, "pointermove", 300, 300);
    await pointer(corner, "pointercancel", 300, 300);
    expect(button("Undo").disabled).toBe(true);
    const url = location.href;
    await pointer(compare, "pointerdown", 10, 10);
    expect(compare.getAttribute("aria-pressed")).toBe("true");
    await pointer(compare, "pointerup", 20, 20, 2);
    expect(compare.getAttribute("aria-pressed")).toBe("true");
    await pointer(compare, "pointercancel", 20, 20);
    expect(compare.getAttribute("aria-pressed")).toBe("false");
    expect(location.href).toBe(url);
  });
  it("restores keyboard resizing and resets history on popstate", async () => {
    const corner = button("Resize Bottom right corner with arrow keys");
    await fireEvent.keyDown(corner, { key: "ArrowLeft" });
    expect(q("fmt")).toBe("custom");
    await fireEvent.click(button("Undo"));
    expect(q("fmt")).toBe("original");
    await fireEvent.click(button("90°"));
    history.pushState({}, "", "?theta=180&seed=42");
    await fireEvent(window, new PopStateEvent("popstate"));
    expect(view.getByRole("slider", {name:/Hue/}).value).toBe("180");
    expect(button("Undo").disabled).toBe(true);
  });
});
