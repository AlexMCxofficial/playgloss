// Bundle the shared game while omitting website-only installation and caching assets.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "..", "web");
const target = join(here, "dist");

// Files the app never loads. Paths are relative to web/ and use "/".
const SKIP = new Set(["sw.js", "manifest.json", "js/pwa.js", "icons/apple-touch-icon.png"]);

// Tags that only point at the skipped files. Each pattern must match a whole line in the page.
const STRIP = [
  /^\s*<link rel="manifest" href="manifest\.json">\s*$/,
  /^\s*<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">\s*$/,
  /^\s*<meta name="apple-mobile-web-app-(capable|title)"[^>]*>\s*$/,
  /^\s*<meta name="mobile-web-app-capable"[^>]*>\s*$/,
  /^\s*<script src="js\/pwa\.js"><\/script>\s*$/
];

if (!existsSync(join(source, "index.html"))) {
  console.error("build-web: " + source + " does not look like the PlayGloss web folder");
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
cpSync(source, target, {
  recursive: true,
  filter: file => !SKIP.has(relative(source, file).split(sep).join("/"))
});

// Use the rounded desktop artwork for icon previews and variants in the desktop build.
cpSync(join(here, "src-tauri", "icons", "128x128@2x.png"), join(target, "icons", "desktop-icon.png"));

let pages = 0, removed = 0;
for (const name of readdirSync(target)) {
  if (!name.endsWith(".html")) continue;
  const file = join(target, name);
  const lines = readFileSync(file, "utf8").split("\n");
  const kept = lines.filter(line => !STRIP.some(pattern => pattern.test(line.replace(/\r$/, ""))));
  removed += lines.length - kept.length;
  pages++;
  writeFileSync(file, kept.join("\n"));
}

for (const name of readdirSync(target)) {
  if (!name.endsWith(".html")) continue;
  const text = readFileSync(join(target, name), "utf8");
  for (const skipped of SKIP) {
    if (text.includes('"' + skipped + '"')) {
      console.error("build-web: " + name + " still refers to " + skipped);
      process.exit(1);
    }
  }
}

let files = 0, bytes = 0;
(function count(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name), info = statSync(path);
    if (info.isDirectory()) count(path);
    else { files++; bytes += info.size; }
  }
})(target);
console.log("build-web: " + files + " files (" + (bytes / 1048576).toFixed(2) + " MB) in native/dist, " +
  removed + " web-only tags removed from " + pages + " pages");
