import { browser } from "wxt/browser";
import { sanitizeHint } from "../core/validation";

const MENU_ID = "tusalias-create-from-selection";

async function openManager(initial: string): Promise<void> {
  const hash = initial ? `#new=${encodeURIComponent(initial)}` : "#new";
  await browser.tabs.create({ url: browser.runtime.getURL("/manager.html") + hash });
}

async function ensureMenus(): Promise<void> {
  try {
    await browser.contextMenus.removeAll();
  } catch {
    // removeAll can reject in a fresh profile; creating the item still works.
  }
  try {
    await browser.contextMenus.create({
      id: MENU_ID,
      title: 'Create tusalias alias from "%s"',
      contexts: ["selection"],
    });
  } catch {
    // Duplicate ids after a dev reload are harmless.
  }
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void ensureMenus();
  });
  browser.runtime.onStartup.addListener(() => {
    void ensureMenus();
  });
  void ensureMenus();

  browser.contextMenus.onClicked.addListener((info) => {
    if (info.menuItemId !== MENU_ID) return;
    void openManager(sanitizeHint(info.selectionText ?? ""));
  });

  browser.commands.onCommand.addListener((command) => {
    if (command === "quick-create") void openManager("");
  });
});
