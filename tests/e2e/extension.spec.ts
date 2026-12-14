import { chromium, expect, test } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const extensionPath = resolve(".output/chrome-mv3");
const built = existsSync(resolve(extensionPath, "manifest.json"));
const screenshotDir = resolve("test-results/screenshots");

/**
 * Loads the built extension in Chromium and checks that every surface renders
 * its signed-out state. Set CHROME_PATH to use a system Chromium (useful on
 * NixOS and other distros that ship browsers outside Playwright's bundle).
 */
test("extension surfaces render signed out", async () => {
  test.skip(!built, "Run `npm run build` before the e2e tests.");
  mkdirSync(screenshotDir, { recursive: true });

  let context;
  try {
    context = await chromium.launchPersistentContext("", {
      headless: true,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: "chromium" as const }),
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
  } catch (error) {
    test.skip(
      true,
      `Could not launch Chromium (${error instanceof Error ? error.message.split("\n")[0] : String(error)}). Set CHROME_PATH if the bundled browser is missing system libraries.`,
    );
    return;
  }

  try {
    let worker = context.serviceWorkers()[0];
    if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 15_000 });
    const extensionId = new URL(worker.url()).host;

    const popup = await context.newPage();
    await popup.setViewportSize({ width: 380, height: 560 });
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popup.getByRole("heading", { name: "tusalias" })).toBeVisible();
    await expect(popup.getByRole("button", { name: /Sign in to Tuta/i })).toBeVisible();
    await expect(popup.getByText(/Unofficial/i)).toBeVisible();
    const brand = popup.locator("img.brand-mark");
    await expect(brand).toBeVisible();
    expect(
      await brand.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    ).toBe(true);
    const bodyBox = await popup.locator("body").boundingBox();
    expect(bodyBox?.width).toBe(380);
    expect(bodyBox?.height).toBe(560);
    await popup.screenshot({ path: resolve(screenshotDir, "popup-signin.png") });

    const manager = await context.newPage();
    await manager.goto(`chrome-extension://${extensionId}/manager.html`);
    await expect(manager.getByRole("heading", { name: "tusalias" })).toBeVisible();
    await expect(manager.getByRole("button", { name: /Sign in to Tuta/i })).toBeVisible();

    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(options.getByRole("heading", { name: "Sign in to Tuta" })).toBeVisible();
    await expect(options.getByLabel("Email address")).toBeVisible();
    await expect(options.locator('input[type="password"]')).toBeVisible();
    await expect(options.getByRole("checkbox", { name: /Remember this browser/i })).toBeChecked();
    await expect(options.getByText(/never stored/i).first()).toBeVisible();
  } finally {
    await context.close();
  }
});
