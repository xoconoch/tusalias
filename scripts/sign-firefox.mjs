import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import Client, { JwtApiAuth } from "web-ext/util/submit-addon";

const apiKey = process.env.WEB_EXT_API_KEY;
const apiSecret = process.env.WEB_EXT_API_SECRET;
if (!apiKey || !apiSecret) {
  throw new Error("Set WEB_EXT_API_KEY and WEB_EXT_API_SECRET to sign the Firefox build.");
}

const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const sourceDir = resolve(".output/firefox-mv3");
const xpiPath = resolve(`.output/tusalias-${version}-firefox.zip`);
const sourceZipPath = resolve(`.output/tusalias-${version}-sources.zip`);
const artifactsDir = resolve("web-ext-artifacts");

for (const file of [xpiPath, sourceZipPath]) {
  if (!existsSync(file)) {
    throw new Error(`Missing ${file}. Run npm run build:firefox and npm run zip:firefox first.`);
  }
}

const manifest = JSON.parse(readFileSync(resolve(sourceDir, "manifest.json"), "utf8"));
const addonId = manifest.browser_specific_settings?.gecko?.id;
if (!addonId) {
  throw new Error("Firefox manifest is missing browser_specific_settings.gecko.id.");
}

mkdirSync(artifactsDir, { recursive: true });

const client = new Client({
  apiAuth: new JwtApiAuth({ apiKey, apiSecret }),
  baseUrl: new URL(process.env.WEB_EXT_AMO_BASE_URL ?? "https://addons.mozilla.org/api/v5/"),
  downloadDir: artifactsDir,
  userAgentString: `tusalias-sign/${version}`,
});

console.log(`Signing ${addonId} ${version} for unlisted distribution...`);
const uploadUuid = await client.doUploadSubmit(xpiPath, "unlisted");
const result = await client.putVersion(uploadUuid, addonId, {}, {
  version: { source: client.fileFromSync(sourceZipPath) },
});

console.log(`Signed XPI downloaded to ${artifactsDir}: ${result.downloadedFiles.join(", ")}`);
