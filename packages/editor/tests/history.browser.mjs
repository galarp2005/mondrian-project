// Run after pnpm check, with the built site served at EDITOR_TEST_URL.
// Reuse the web workspace's existing Playwright dependency.
import { createRequire } from "node:module";
const require = createRequire(new URL("../../../services/web/package.json", import.meta.url));
const { chromium, expect } = require("@playwright/test");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] });
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.env.EDITOR_TEST_URL || "http://127.0.0.1:4321/create/kunsthaus-1930-rbby/?seed=42");
    const undo = page.getByRole("button", { name: "Undo", exact: true });
    const reset = page.getByRole("button", { name: "Reset", exact: true });
    const compare = page.getByRole("button", { name: "Hold to compare" });
    const painting = page.locator(".editor-study__painting");
    await expect(undo).toBeDisabled();
    await page.getByText("03 / Format", { exact: true }).click();
    await page.getByRole("button", { name: "16:9", exact: true }).click();
    await expect(undo).toBeEnabled();
    await page.getByText("04 / Variations", { exact: true }).click();
    await page.getByRole("button", { name: "Mirror horizontal", exact: true }).click();
    await page.getByText("05 / Colour and lines", { exact: true }).click();
    await page.getByRole("button", { name: "90°", exact: true }).click();
    const editedStyle = await painting.getAttribute("style");
    const editedSvg = await painting.locator("svg").evaluate(el => el.outerHTML);
    await reset.click();
    expect(new URL(page.url()).searchParams.get("var")).toBe("original");
    await undo.click();
    expect(new URL(page.url()).searchParams.get("theta")).toBe("90");
    expect(new URL(page.url()).searchParams.get("fmt")).toBe("16-9");
    expect(new URL(page.url()).searchParams.get("var")).toBe("mirror-h");
    expect(await painting.getAttribute("style")).toBe(editedStyle);
    // Hold via keyboard, release, and blur must preserve the recipe and edits.
    const url = page.url();
    await compare.focus();
    await page.keyboard.down("Space");
    await expect(compare).toHaveAttribute("aria-pressed", "true");
    expect(await painting.getAttribute("style")).not.toBe(editedStyle);
    expect(page.url()).toBe(url);
    await page.keyboard.up("Space");
    await expect(compare).toHaveAttribute("aria-pressed", "false");
    expect(await painting.getAttribute("style")).toBe(editedStyle);
    expect(await painting.locator("svg").evaluate(el => el.outerHTML)).toBe(editedSvg);
    await page.keyboard.down("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.up("Enter");
    await expect(compare).toHaveAttribute("aria-pressed", "false");
    // Pointer release outside the button is captured; pointercancel also ends preview.
    await compare.scrollIntoViewIfNeeded();
    const box = await compare.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect(compare).toHaveAttribute("aria-pressed", "true");
    await page.mouse.move(2, 2);
    await page.mouse.up();
    await expect(compare).toHaveAttribute("aria-pressed", "false");
    expect(page.url()).toBe(url);
    // A sequence of range input events is one committed undo step.
    const hue = page.getByRole("slider", { name: /Hue/ });
    await hue.evaluate(el => {
      for (const value of [120, 150, 180]) { el.value = value; el.dispatchEvent(new Event("input", { bubbles: true })); }
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await undo.click();
    expect(new URL(page.url()).searchParams.get("theta")).toBe("90");
    // Resize commits once and undo restores the full prior frame.
    const handle = page.getByRole("button", { name: "Resize Bottom right corner with arrow keys" });
    await handle.scrollIntoViewIfNeeded();
    const corner = await handle.boundingBox();
    await page.mouse.move(corner.x + corner.width/2, corner.y + corner.height/2);
    await page.mouse.down();
    await page.mouse.move(corner.x - 40, corner.y - 20, { steps: 5 });
    await page.mouse.up();
    expect(new URL(page.url()).searchParams.get("fmt")).toBe("custom");
    await undo.click();
    expect(await painting.getAttribute("style")).toBe(editedStyle);
    await undo.click();
    expect(new URL(page.url()).searchParams.get("theta")).toBe("0");
    await undo.click();
    expect(new URL(page.url()).searchParams.get("var")).toBe("original");
    await undo.click();
    await expect(undo).toBeDisabled();
    expect(new URL(page.url()).searchParams.get("fmt")).toBe("original");
    expect(new URL(page.url()).searchParams.get("seed")).toBe("42");
    await reset.click();
    await expect(undo).toBeDisabled();
    // Popstate establishes a fresh baseline instead of undoing another URL.
    await page.evaluate(() => { history.pushState({}, "", "?theta=180&seed=42"); dispatchEvent(new PopStateEvent("popstate")); });
    await expect(hue).toHaveValue("180");
    await expect(undo).toBeDisabled();
    const study = await page.getByRole("link", { name: "View SVG study" }).getAttribute("href");
    expect(new URL(study).search).toBe(new URL(page.url()).search);
    expect(errors).toEqual([]);
    console.log(`PASS history interactions ${viewport.width}x${viewport.height}`);
    await page.close();
  }
} finally { await browser.close(); }
