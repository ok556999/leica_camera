import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { parseIntro } from "../js/intro.js";

const intro = parseIntro(
  fs.readFileSync(
    path.join(process.cwd(), "content/cameras/leica-q3-43/introduce.md"),
    "utf8",
  ),
);

const faceDir = path.join(process.cwd(), "test-results", "faces");

async function ready(page) {
  await page.goto("./");
  await page.waitForSelector('body[data-ready="true"]');
  await expect(page.locator("body")).toHaveAttribute("data-mode", "webgl");
  await page.waitForFunction(() => window.__viewer && window.__viewer.ready);
}

test("name and key features match introduce.md", async ({ page }) => {
  await ready(page);
  await expect(page).toHaveTitle("Leica 相機介紹");
  await expect(page.locator("[data-camera-name]")).toHaveText(intro.name);
  await expect(page.locator("[data-feature]")).toHaveText(intro.features);
  await expect(page.locator(".disclaimer")).toContainText("非官方");
  await expect(page.locator(".disclaimer")).toContainText("Leica Camera AG");
  const quote = await page.locator("[data-feature]").nth(6).textContent();
  expect(quote).toBe(intro.features[6]);
  expect(quote.charCodeAt(1)).toBe(0x22);
});

test("drag orbits, wheel zooms, and auto-rotate stops", async ({ page }) => {
  await ready(page);
  await expect.poll(async () => page.evaluate(() => window.__viewer.isAutoRotate())).toBe(true);

  const before = await page.evaluate(() => window.__viewer.getAzimuth());
  await page.waitForTimeout(700);
  const spinning = await page.evaluate(() => window.__viewer.getAzimuth());
  expect(Math.abs(spinning - before)).toBeGreaterThan(0.02);

  const box = await page.locator("#camera-view").boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 120, cy + 20, { steps: 12 });
  await page.mouse.up();

  await expect.poll(async () => page.evaluate(() => window.__viewer.isAutoRotate())).toBe(false);
  const dragged = await page.evaluate(() => window.__viewer.getAzimuth());
  expect(Math.abs(dragged - spinning)).toBeGreaterThan(0.08);

  await page.waitForTimeout(1400);
  const settled = await page.evaluate(() => window.__viewer.getAzimuth());
  await page.waitForTimeout(700);
  const still = await page.evaluate(() => window.__viewer.getAzimuth());
  expect(Math.abs(still - settled)).toBeLessThan(0.02);

  const distance = await page.evaluate(() => window.__viewer.getDistance());
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(400);
  const closer = await page.evaluate(() => window.__viewer.getDistance());
  expect(closer).toBeLessThan(distance - 0.05);

  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(400);
  const farther = await page.evaluate(() => window.__viewer.getDistance());
  expect(farther).toBeGreaterThan(closer + 0.05);
});

test("pinch zooms and stops auto-rotate", async ({ page }) => {
  await ready(page);
  const box = await page.locator("#camera-view").boundingBox();
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const distance = await page.evaluate(() => window.__viewer.getDistance());
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: cx - 28, y: cy, id: 1 },
      { x: cx + 28, y: cy, id: 2 },
    ],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: cx - 110, y: cy, id: 1 },
      { x: cx + 110, y: cy, id: 2 },
    ],
  });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(350);
  const closer = await page.evaluate(() => window.__viewer.getDistance());
  expect(closer).toBeLessThan(distance - 0.04);
  expect(await page.evaluate(() => window.__viewer.isAutoRotate())).toBe(false);
});

test("six faces can be framed", async ({ page }) => {
  await ready(page);
  fs.mkdirSync(faceDir, { recursive: true });
  for (const name of ["front", "rear", "top", "bottom", "left", "right"]) {
    await page.evaluate((view) => window.__viewer.snap(view), name);
    await page.waitForTimeout(80);
    await page.locator("#camera-view").screenshot({
      path: path.join(faceDir, `${name}.png`),
    });
  }
  const front = await page.evaluate(() => {
    window.__viewer.snap("front");
    const canvas = document.querySelector("#camera-view");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    const width = canvas.width;
    const height = canvas.height;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let best = null;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const index = (y * width + x) * 4;
        const r = pixels[index];
        const g = pixels[index + 1];
        const b = pixels[index + 2];
        const score = r - Math.max(g, b);
        if (!best || score > best.score) {
          best = { score, x: x / width, y: y / height, r, g, b };
        }
      }
    }
    return best;
  });
  expect(front.score).toBeGreaterThan(80);
  expect(front.x).toBeGreaterThan(0.55);
  expect(front.y).toBeGreaterThan(0.5);
});

test("the area behind the model is white", async ({ page }) => {
  await ready(page);
  for (const view of ["front", "top", "bottom"]) {
    const corners = await page.evaluate((name) => {
      window.__viewer.snap(name);
      const canvas = document.querySelector("#camera-view");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      const width = canvas.width;
      const height = canvas.height;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const sample = (x, y) => {
        const index = (y * width + x) * 4;
        return [pixels[index], pixels[index + 1], pixels[index + 2]];
      };
      return [
        sample(4, 4),
        sample(width - 5, 4),
        sample(4, height - 5),
        sample(width - 5, height - 5),
      ];
    }, view);
    for (const pixel of corners) {
      expect(pixel[0], `${view} background red`).toBeGreaterThan(250);
      expect(pixel[1], `${view} background green`).toBeGreaterThan(250);
      expect(pixel[2], `${view} background blue`).toBeGreaterThan(250);
    }
  }
  const stage = await page.evaluate(() => {
    const viewport = document.querySelector(".viewport");
    return getComputedStyle(viewport).backgroundColor;
  });
  expect(stage).toBe("rgb(255, 255, 255)");
});

test("top and bottom body corners are not a white halo", async ({ page }) => {
  await ready(page);
  for (const view of ["top", "bottom"]) {
    const halo = await page.evaluate((name) => {
      window.__viewer.snap(name);
      const canvas = document.querySelector("#camera-view");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      const width = canvas.width;
      const height = canvas.height;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const lumAt = (x, y) => {
        const index = (y * width + x) * 4;
        return (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
      };
      let x0 = width;
      let x1 = 0;
      let y0 = height;
      let y1 = 0;
      for (let y = 0; y < height; y += 2) {
        for (let x = 0; x < width; x += 2) {
          if (lumAt(x, y) < 100) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      const widths = [];
      for (let y = y0; y <= y1; y += 2) {
        let left = -1;
        let right = -1;
        for (let x = x0; x <= x1; x += 2) {
          if (lumAt(x, y) < 120) {
            if (left < 0) left = x;
            right = x;
          }
        }
        widths.push(left < 0 ? 0 : right - left);
      }
      const widest = Math.max(...widths);
      const bodyRows = [];
      widths.forEach((rowWidth, index) => {
        if (rowWidth > widest * 0.7) bodyRows.push(y0 + index * 2);
      });
      const by0 = bodyRows[0];
      const by1 = bodyRows[bodyRows.length - 1];
      const mid = Math.round((by0 + by1) / 2);
      let bx0 = -1;
      let bx1 = -1;
      for (let x = 0; x < width; x += 1) {
        if (lumAt(x, mid) < 120) {
          if (bx0 < 0) bx0 = x;
          bx1 = x;
        }
      }
      const span = 36;
      const patches = [
        [by0, bx0],
        [by0, bx1 - span],
        [by1 - span, bx0],
        [by1 - span, bx1 - span],
      ];
      let white = 0;
      for (const [originY, originX] of patches) {
        for (let y = originY; y < originY + span; y += 1) {
          for (let x = originX; x < originX + span; x += 1) {
            if (lumAt(x, y) > 248) white += 1;
          }
        }
      }
      return white;
    }, view);
    // A rectangular body would fill these corner patches. The rounded
    // silhouette leaves the white background showing through.
    expect(halo, `${view} white background in the rounded corners`).toBeGreaterThan(600);
  }
});

test("marked top and bottom ends are not a rectangular fringe", async ({ page }) => {
  await ready(page);
  for (const view of ["top", "bottom"]) {
    const slivers = await page.evaluate((name) => {
      window.__viewer.snap(name);
      const canvas = document.querySelector("#camera-view");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      const width = canvas.width;
      const height = canvas.height;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const lumAt = (x, y) => {
        const index = (y * width + x) * 4;
        return (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
      };
      const rows = [];
      for (let y = 0; y < height; y += 1) {
        let left = -1;
        let right = -1;
        for (let x = 0; x < width; x += 1) {
          if (lumAt(x, y) < 90) {
            if (left < 0) left = x;
            right = x;
          }
        }
        if (right - left > 20) rows.push({ y, span: right - left });
      }
      const widest = Math.max(...rows.map((row) => row.span));
      let count = 0;
      for (const row of rows) {
        if (row.span <= widest * 0.5) continue;
        const xs = [];
        for (let x = 0; x < width; x += 1) {
          if (lumAt(x, row.y) < 248) xs.push(x);
        }
        if (xs.length < 5) continue;
        const runs = [];
        let start = xs[0];
        let prev = xs[0];
        for (let index = 1; index < xs.length; index += 1) {
          if (xs[index] > prev + 2) {
            runs.push(prev - start);
            start = xs[index];
          }
          prev = xs[index];
        }
        runs.push(prev - start);
        if (runs.length < 2) continue;
        const longest = Math.max(...runs);
        for (const span of runs) {
          if (span < 8 && span < longest * 0.15) count += 1;
        }
      }
      return count;
    }, view);
    expect(slivers, `${view} leftover rectangular slivers`).toBeLessThan(24);
  }
});

test("desktop and mobile layouts", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page);
  const stage = await page.locator(".stage").boundingBox();
  const introBox = await page.locator("#intro").boundingBox();
  expect(introBox.x).toBeGreaterThan(stage.x + stage.width * 0.6);
  expect(introBox.y).toBeLessThan(stage.y + stage.height * 0.5);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(wide).toBe(true);
  await page.screenshot({
    path: path.join(process.cwd(), "test-results", "desktop.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const stageM = await page.locator(".stage").boundingBox();
  const introM = await page.locator("#intro").boundingBox();
  expect(introM.y).toBeGreaterThan(stageM.y + stageM.height - 8);
  expect(Math.abs(introM.x - stageM.x)).toBeLessThan(24);
  const narrow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(narrow).toBe(true);
  await page.screenshot({
    path: path.join(process.cwd(), "test-results", "mobile.png"),
    fullPage: true,
  });
});

test("fallback shows the front photo and the same introduction", async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
      if (String(type).includes("webgl")) return null;
      return original.call(this, type, ...args);
    };
  });
  const page = await context.newPage();
  await page.goto("./");
  await page.waitForSelector('body[data-ready="true"]');
  await expect(page.locator("body")).toHaveAttribute("data-mode", "fallback");
  await expect(page.locator("#camera-view")).toBeHidden();
  const image = page.locator("#fallback img");
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("src", /front\.png/);
  await expect(page.locator(".hint-fallback")).toBeVisible();
  await expect(page.locator("[data-camera-name]")).toHaveText(intro.name);
  await expect(page.locator("[data-feature]")).toHaveText(intro.features);
  await page.screenshot({
    path: path.join(process.cwd(), "test-results", "fallback.png"),
    fullPage: true,
  });
  await context.close();
});
