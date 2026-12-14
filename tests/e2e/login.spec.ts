import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { wireCustomer, wireUser } from "../unit/helpers";

const extensionPath = resolve(".output/chrome-mv3");
const built = existsSync(resolve(extensionPath, "manifest.json"));
const screenshotDir = resolve("test-results/screenshots");

const accessToken = Buffer.from(
  Array.from({ length: 25 }, (_, index) => index + 1),
).toString("base64url");

/** Runs the real Argon2id login in the extension, against a mocked Tuta. */
test("logs in and persists the session", async () => {
  test.skip(!built, "Run `npm run build` before the e2e tests.");
  mkdirSync(screenshotDir, { recursive: true });

  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext("", {
      headless: true,
      viewport: { width: 1000, height: 900 },
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: "chromium" as const }),
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
      ],
    });
  } catch (error) {
    test.skip(true, `Could not launch Chromium: ${String(error)}`);
    return;
  }

  await context.route("https://app.tuta.com/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(body),
      });

    if (path === "/rest/sys/saltservice") {
      return json({
        "421": "0",
        "422": Buffer.from(Array.from({ length: 16 }, (_, index) => index + 1)).toString(
          "base64",
        ),
        "2133": "1",
      });
    }
    if (path === "/rest/sys/sessionservice") {
      return json({
        "1220": "0",
        "1221": accessToken,
        "1222": [],
        "1223": ["userId"],
      });
    }
    if (path.startsWith("/rest/sys/user/")) return json(wireUser());
    if (path.startsWith("/rest/sys/customer/")) return json(wireCustomer());
    if (path.startsWith("/rest/sys/groupinfo/")) {
      return json({
        "16": "gi",
        "18": "0",
        "22": "me@example.com",
        "20": ["userGroup"],
        "687": [{ "685": "alias-1", "686": "news@example.com", "784": "1" }],
      });
    }
    if (path.startsWith("/rest/sys/customerinfo/")) {
      return json({
        "150": "ci",
        "152": "0",
        "154": "example.com",
        "726": [{ "697": "domain-1", "698": "example.com" }],
      });
    }
    if (path === "/rest/sys/mailaddressaliasservice") {
      return json({
        "693": "0",
        "694": "4",
        "1069": "5",
        "1070": "1",
        "1071": "1",
      });
    }
    return route.fulfill({ status: 404, body: "not found" });
  });

  try {
    let worker = context.serviceWorkers()[0];
    if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 15_000 });
    const extensionId = new URL(worker.url()).host;

    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(page.getByRole("heading", { name: "Sign in to Tuta" })).toBeVisible();
    await page.screenshot({ path: resolve(screenshotDir, "options-login.png"), fullPage: true });

    await page.getByLabel("Email address").fill("me@example.com");
    await page.getByLabel("Password", { exact: true }).fill("correct horse battery staple");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    // Argon2id + session + account id resolution, all in the extension page.
    await expect(page.getByRole("heading", { name: "Account" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText("me@example.com")).toBeVisible();

    // The session survives a reload and the manager can use it.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Account" })).toBeVisible();

    await page.goto(`chrome-extension://${extensionId}/manager.html`);
    await expect(page.getByRole("button", { name: "news@example.com" })).toBeVisible();

    // And sign-out removes it locally.
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.getByRole("button", { name: /Sign out/i }).click();
    await expect(page.getByRole("heading", { name: "Sign in to Tuta" })).toBeVisible();
  } finally {
    await context.close();
  }
});
