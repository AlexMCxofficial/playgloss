import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "..", "web");
// A source checkout can still prepare the native UI before npm ci.
const { transformSync } = await import("esbuild").catch(error => {
  if (error.code !== "ERR_MODULE_NOT_FOUND" || existsSync(join(here, "node_modules"))) throw error;
  console.warn("Run npm ci in native/ to enable minification.");
  return {};
});
const website = process.argv.includes("--website");
const target = join(here, website ? "site" : "dist");
const webOnly = new Set(["sw.js", "manifest.json", "js/pwa.js", "icons/apple-touch-icon.png"]);
const strip = /^\s*(?:<link rel="(?:manifest|apple-touch-icon)"[^>]*>|<meta name="(?:apple-)?mobile-web-app-(?:capable|title)"[^>]*>|<meta http-equiv="Content-Security-Policy"[^>]*>|<script src="js\/pwa\.js"><\/script>)\s*$/;

if (!existsSync(join(source, "index.html"))) throw new Error("Missing PlayGloss web folder");
rmSync(target, { recursive: true, force: true });
let files = 0, bytes = 0;
function write(name, data) {
  writeFileSync(join(target, name), data);
  files++;
  bytes += Buffer.byteLength(data);
}

function build(dir) {
  mkdirSync(join(target, dir), { recursive: true });
  for (const entry of readdirSync(join(source, dir), { withFileTypes: true })) {
    const name = dir + entry.name;
    if (entry.name.startsWith(".") || name === "Icon.svg" || (!website && webOnly.has(name))) continue;
    if (entry.isDirectory()) { build(name + "/"); continue; }
    if (!entry.isFile()) throw new Error("Unexpected web asset: " + name);
    let data = readFileSync(join(source, name));
    if (!website && name.endsWith(".html")) {
      // Tauri supplies its own CSP, including the native IPC endpoints.
      data = data.toString().split("\n").filter(line => !strip.test(line)).join("\n");
      for (const asset of webOnly) {
        if (data.includes('"' + asset + '"')) throw new Error(name + " still loads " + asset);
      }
    } else if (transformSync && /\.(js|css)$/.test(name) && !name.startsWith("js/vendor/") && name !== "js/words.js" && name !== "js/online/lean-qr.js") {
      // Keep top-level names shared by classic scripts and preserve vendor licenses.
      const loader = name.endsWith(".css") ? "css" : "js";
      data = transformSync(data, { loader, minify: true, legalComments: "inline", charset: "utf8" }).code;
    }
    write(name, data);
  }
}
build("");
if (!website) write("icons/desktop-icon.png", readFileSync(join(here, "src-tauri/icons/128x128@2x.png")));
console.log("Built " + files + " files (" + bytes + " bytes) in " + target);
