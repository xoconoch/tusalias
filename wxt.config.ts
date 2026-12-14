import { defineConfig } from "wxt";

const ICONS = {
  16: "icon/16.png",
  32: "icon/32.png",
  48: "icon/48.png",
  96: "icon/96.png",
  128: "icon/128.png",
} as const;

// https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: ({ browser }) => ({
    name: "tusalias",
    short_name: "tusalias",
    description:
      "Unofficial alias manager for Tuta Mail: create, disable, copy and annotate aliases without digging through settings.",
    icons: ICONS,
    permissions: ["storage", "contextMenus"],
    host_permissions: ["https://app.tuta.com/*"],
    action: {
      default_title: "tusalias",
      default_icon: ICONS,
    },
    options_ui: {
      page: "options.html",
    },
    commands: {
      "quick-create": {
        suggested_key: { default: "Alt+Shift+A", mac: "Alt+Shift+A" },
        description: "Create a new Tuta alias",
      },
    },
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    ...(browser === "chrome"
      ? {
          minimum_chrome_version: "103",
        }
      : {}),
    ...(browser === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "tusalias@xoconoch.dev",
              strict_min_version: "140.0",
              data_collection_permissions: {
                required: ["authenticationInfo", "personallyIdentifyingInfo"],
              },
            },
          },
        }
      : {}),
  }),
});
