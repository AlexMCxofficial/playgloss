// Builds native/dist: the copy of the game that is packed into the desktop and Android apps. MIT License.
//
// The website (web/) and the apps share every game file. The apps do not need the parts that only make the website
// installable and usable offline, because the app already contains every file:
//   - sw.js (the offline service worker) and manifest.json (the "install this website" file)
//   - js/pwa.js, which registers the service worker, and the <script>/<link>/<meta> tags that load those files
//   - the Apple home-screen icon used only by Safari
// Leaving them out keeps the web view from fetching and parsing them on every page and keeps the app smaller.
// Nothing else changes: the pages, scripts, sounds and fonts are byte-for-byte the files in web/.
//
// Run: node build-web.mjs   (Tauri runs it before every `tauri dev` and `tauri build`)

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

// A page that still points at a skipped file would show an error in the app, so stop the build instead.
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
