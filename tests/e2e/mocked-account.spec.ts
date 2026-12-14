import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const extensionPath = resolve(".output/chrome-mv3");
const built = existsSync(resolve(extensionPath, "manifest.json"));
const screenshotDir = resolve("test-results/screenshots");

const session = {
  version: 1,
  mailAddress: "me@example.com",
  userId: "userId",
  accessToken: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  userGroupId: "userGroup",
  groupInfoId: ["groupInfoList", "groupInfoElement"],
  mailGroupId: "mailGroup",
  customerId: "customerId",
  customerInfoId: ["customerInfoList", "customerInfoElement"],
  accountType: 3,
  isGlobalAdmin: true,
  savedAt: new Date(0).toISOString(),
};

interface Alias {
  address: string;
  enabled: boolean;
}

/**
 * Drives the real popup/manager against a mocked Tuta API: list, create,
 * disable, notes and + addresses all go through the production code paths.
 */
test("manages aliases against a mocked Tuta account", async () => {
  test.skip(!built, "Run `npm run build` before the e2e tests.");
  mkdirSync(screenshotDir, { recursive: true });

  const aliases: Alias[] = [
    { address: "news@example.com", enabled: true },
    { address: "shopping@example.com", enabled: true },
    { address: "old@example.com", enabled: false },
  ];

  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext("", {
      headless: true,
      viewport: { width: 1100, height: 800 },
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

    if (path.startsWith("/rest/sys/groupinfo/")) {
      return json({
        "16": "gi",
        "18": "0",
        "22": "me@example.com",
        "20": ["userGroup"],
        "687": aliases.map((alias, index) => ({
          "685": `alias-${index}`,
          "686": alias.address,
          "784": alias.enabled ? "1" : "0",
        })),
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
      if (request.method() === "GET") {
        return json({
          "693": "0",
          "694": `${5 - aliases.length}`,
          "1069": "5",
          "1070": String(aliases.length),
          "1071": String(aliases.filter((alias) => alias.enabled).length),
        });
      }
      if (request.method() === "POST") {
        const body = JSON.parse(request.postData() ?? "{}") as Record<string, string>;
        aliases.push({ address: body["690"]!, enabled: true });
        return route.fulfill({ status: 204 });
      }
      if (request.method() === "DELETE") {
        const body = JSON.parse(request.postData() ?? "{}") as Record<string, string>;
        const alias = aliases.find((entry) => entry.address === body["787"]);
        if (alias) alias.enabled = body["788"] === "1";
        return route.fulfill({ status: 204 });
      }
    }
    return route.fulfill({ status: 404, body: "not found" });
  });

  try {
    let worker = context.serviceWorkers()[0];
    if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 15_000 });
    const extensionId = new URL(worker.url()).host;

    const page = await context.newPage();
    await page.setViewportSize({ width: 380, height: 560 });
    await page.goto(`chrome-extension://${extensionId}/popup.html`);
    await page.evaluate(async (value) => {
      const api = (globalThis as unknown as { chrome: { storage: { local: { set: (items: unknown) => Promise<void> } } } }).chrome;
      await api.storage.local.set({
        "tusalias.session": value,
        "tusalias.settings": { remember: true, lastEmail: value.mailAddress },
      });
    }, session);
    await page.reload();

    // Cached/loaded alias list, grouping and quota.
    await expect(page.getByRole("button", { name: "news@example.com" })).toBeVisible();
    await expect(page.getByRole("button", { name: "shopping@example.com" })).toBeVisible();
    await expect(page.getByRole("button", { name: "old@example.com" })).toBeVisible();
    await expect(page.getByText("2 left")).toBeVisible();
    await expect(page.getByText("example.com").first()).toBeVisible();

    // Create an alias through the real form.
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.screenshot({ path: resolve(screenshotDir, "popup-create.png") });
    await page.getByPlaceholder("name").fill("store");
    await page.getByRole("button", { name: /Create alias/i }).click();
    await expect(page.getByText(/Created store@example\.com/)).toBeVisible();
    await expect(page.getByRole("button", { name: "store@example.com" })).toBeVisible();

    // Add a note to an alias.
    const newsRow = page.locator("li.alias-row").filter({ hasText: "news@example.com" });
    await newsRow.getByTitle("Add note").click();
    await newsRow.getByPlaceholder(/Where did you use/).fill("Mastodon account");
    await newsRow.getByRole("button", { name: /Save note/i }).click();
    await expect(newsRow.locator(".note-editor")).toHaveCount(0);
    await expect(newsRow.getByText("Mastodon account")).toBeVisible();

    await page.waitForTimeout(2600);
    await page.screenshot({ path: resolve(screenshotDir, "popup-aliases.png") });

    // Create a + sub-address.
    await page.getByRole("button", { name: /\+ addresses/i }).click();
    await page.getByLabel("Base alias").selectOption("news@example.com");
    await page.getByLabel("Tag").fill("newsletter");
    await page.getByRole("button", { name: /Save & copy/i }).click();
    await expect(page.getByText(/Saved news\+newsletter@example\.com/)).toBeVisible();
    await expect(page.getByRole("button", { name: "news+newsletter@example.com" })).toBeVisible();

    await page.waitForTimeout(2600);
    await page.screenshot({ path: resolve(screenshotDir, "popup-plus.png") });

    // Disable an alias (Tuta's delete) and confirm it moves to disabled state.
    await page.getByRole("button", { name: /^Aliases/i }).click();
    const shoppingRow = page.locator("li.alias-row").filter({ hasText: "shopping@example.com" });
    await shoppingRow.getByTitle("Disable alias").click();
    await shoppingRow.getByRole("button", { name: /^Disable$/ }).click();
    await expect(page.getByText(/Disabled shopping@example\.com/)).toBeVisible();
    await expect(shoppingRow.getByText("disabled")).toBeVisible();

    // The manager and options pages share the same storage.
    const manager = await context.newPage();
    await manager.goto(`chrome-extension://${extensionId}/manager.html`);
    await expect(manager.getByRole("button", { name: "store@example.com" })).toBeVisible();
    await manager.screenshot({ path: resolve(screenshotDir, "manager.png") });

    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(options.getByRole("heading", { name: "Account" })).toBeVisible();
    await expect(options.getByText("me@example.com")).toBeVisible();
    await options.screenshot({
      path: resolve(screenshotDir, "options-account.png"),
      fullPage: true,
    });

    // The default-domain setting is applied to the New alias form.
    await options.getByLabel("Default domain").selectOption("tuta.com");
    await expect(options.getByText(/New aliases will default to @tuta\.com/)).toBeVisible();

    const withDefault = await context.newPage();
    await withDefault.setViewportSize({ width: 380, height: 560 });
    await withDefault.goto(`chrome-extension://${extensionId}/popup.html`);
    await withDefault.getByRole("button", { name: "New", exact: true }).click();
    await expect(withDefault.locator(".address-builder select")).toHaveValue("tuta.com");
  } finally {
    await context.close();
  }
});
