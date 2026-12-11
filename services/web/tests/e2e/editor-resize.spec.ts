import { test, expect } from "@playwright/test";

const path = "./create/kunsthaus-1930-rbby/?theta=42#preview";
const painting = ".editor-study__painting";

async function openEditor(page: import("@playwright/test").Page) {
  await page.goto(path);
  await page.locator("astro-island[ssr]").waitFor({ state: "detached" });
}

for (const width of [1440, 390]) {
  test(`corners keep their opposite anchor and restore custom size at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openEditor(page);
    const geometry = await page.locator(`${painting} svg`).innerHTML();
    for (const corner of ["nw", "ne", "sw", "se"]) {
      const before = (await page.locator(painting).boundingBox())!;
      const handle = page.locator(`.resize-handle.${corner}`);
      await handle.scrollIntoViewIfNeeded();
      const target = (await handle.boundingBox())!;
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
      await page.mouse.move(
        target.x + target.width / 2,
        target.y + target.height / 2,
      );
      await page.mouse.down();
      await page.mouse.move(
        target.x + target.width / 2 + (corner.endsWith("w") ? 12 : -12),
        target.y + target.height / 2 + (corner.startsWith("n") ? 18 : -18),
        { steps: 4 },
      );
      await page.mouse.up();
      const after = (await page.locator(painting).boundingBox())!;
      expect(after.width).toBeCloseTo(before.width - 12, 0);
      expect(after.height).toBeCloseTo(before.height - 18, 0);
      expect(
        corner.endsWith("w") ? after.x + after.width : after.x,
      ).toBeCloseTo(
        corner.endsWith("w") ? before.x + before.width : before.x,
        0,
      );
      expect(
        corner.startsWith("n") ? after.y + after.height : after.y,
      ).toBeCloseTo(
        corner.startsWith("n") ? before.y + before.height : before.y,
        0,
      );
    }
    const url = new URL(page.url());
    expect(url.searchParams.get("fmt")).toBe("custom");
    expect(url.searchParams.get("theta")).toBe("42");
    expect(url.hash).toBe("#preview");
    expect(await page.locator(`${painting} svg`).innerHTML()).toBe(geometry);
    const style = await page.locator(painting).getAttribute("style");
    await page.reload();
    await page.locator("astro-island[ssr]").waitFor({ state: "detached" });
    await expect(page.locator(painting)).toHaveAttribute("style", style!);
    await expect(
      page.getByRole("link", { name: "View SVG study" }),
    ).toHaveAttribute("href", new RegExp("fmt=custom"));
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".resize-handle.nw")).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test("keyboard minimum, custom history, and preset reset", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);
  const handle = page.locator(".resize-handle.se");
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  const firstUrl = page.url();
  const firstStyle = await page.locator(painting).getAttribute("style");
  await page.evaluate(() => history.pushState(null, "", location.href));
  for (let i = 0; i < 22; i++) {
    await page.keyboard.press("Shift+ArrowLeft");
    await page.keyboard.press("Shift+ArrowUp");
  }
  expect(Number(new URL(page.url()).searchParams.get("fw"))).toBeCloseTo(0.092);
  expect(Number(new URL(page.url()).searchParams.get("fh"))).toBeCloseTo(0.092);
  const boxes = await page.locator(".resize-handle").evaluateAll((handles) =>
    handles.map((handle) => {
      const { x, y, width, height } = handle.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i],
        b = boxes[j];
      expect(
        a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y,
      ).toBe(true);
    }
  }
  await page.goBack();
  await expect(page).toHaveURL(firstUrl);
  await expect(page.locator(painting)).toHaveAttribute("style", firstStyle!);
  await page.getByText("03 / Format", { exact: true }).click();
  await page.getByRole("button", { name: "1:1", exact: true }).click();
  expect(new URL(page.url()).searchParams.get("fmt")).toBe("1-1");
  expect(Number(new URL(page.url()).searchParams.get("fw"))).toBeCloseTo(0.92);
});

test("cancellation restores the frame and a second pointer cannot change the drag", async ({
  page,
}) => {
  await openEditor(page);
  const initialStyle = await page.locator(painting).getAttribute("style");
  const initialUrl = page.url();
  const handle = page.locator(".resize-handle.se");
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 30, box.y - 30);
  const movedStyle = await page.locator(painting).getAttribute("style");
  expect(movedStyle).not.toBe(initialStyle);
  await page
    .locator(".resize-handle.nw")
    .dispatchEvent("pointerdown", { pointerId: 99, button: 0 });
  await handle.dispatchEvent("pointermove", {
    pointerId: 99,
    clientX: 0,
    clientY: 0,
  });
  await expect(page.locator(painting)).toHaveAttribute("style", movedStyle!);
  // Chromium's real mouse pointer has ID 1. Cancellation should not persist a URL.
  await handle.dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  await expect(page.locator(painting)).toHaveAttribute("style", initialStyle!);
  await expect(page).toHaveURL(initialUrl);
});
