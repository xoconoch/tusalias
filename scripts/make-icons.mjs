/**
 * Render the extension icons and the in-app logo from one source.
 *
 * The master is the same CSS "bubble t" used before, rasterized at 512px with
 * a headless browser, then downscaled. The UI loads logo.png, so the toolbar
 * icon and the in-app mark are literally the same artwork.
 *
 * Needs Playwright's Chromium (or CHROME_PATH on NixOS):
 *   CHROME_PATH=/path/to/chromium npm run icons
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "public/icon");
const MASTER = 512;
const BASE = 26;
const scale = MASTER / BASE;

const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body { margin: 0; padding: 0; background: transparent; }
      .logo {
        width: ${MASTER}px;
        height: ${MASTER}px;
        box-sizing: border-box;
        border: ${2 * scale}px solid #000;
        border-radius: 50%;
        display: grid;
        place-items: center;
        background: radial-gradient(
          circle at 35% 25%,
          #ffffff 0 8%,
          #b7d4ff 9% 30%,
          #3b82f6 31% 65%,
          #0b3a9e 66% 100%
        );
        color: #ffffff;
        font-family: Arial, Helvetica, sans-serif;
        font-size: ${17 * scale}px;
        font-style: italic;
        font-weight: 900;
        line-height: 1;
        text-shadow: ${1 * scale}px ${1 * scale}px 0 #000000;
        box-shadow: inset 0 ${-2 * scale}px 0 rgba(0, 0, 0, 0.3);
      }
    </style>
  </head>
  <body>
    <div class="logo">t</div>
  </body>
</html>`;

mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});

try {
  const page = await browser.newPage({ viewport: { width: MASTER, height: MASTER } });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);

  const master = await page.locator(".logo").screenshot({ omitBackground: true });
  const masterDataUrl = `data:image/png;base64,${master.toString("base64")}`;

  const sizes = [16, 32, 48, 96, 128, 256, MASTER];
  const rendered = await page.evaluate(
    async ({ src, sizes }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const out = {};
      for (const size of sizes) {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not create a 2D canvas context.");
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.clearRect(0, 0, size, size);
        context.drawImage(image, 0, 0, size, size);
        out[String(size)] = canvas.toDataURL("image/png").split(",")[1];
      }
      return out;
    },
    { src: masterDataUrl, sizes },
  );

  for (const size of sizes) {
    const base64 = rendered[String(size)];
    if (!base64) throw new Error(`Missing render for ${size}px.`);
    const name = size === MASTER ? "logo.png" : `${size}.png`;
    writeFileSync(resolve(outDir, name), Buffer.from(base64, "base64"));
    console.log(`wrote public/icon/${name}`);
  }
} finally {
  await browser.close();
}
