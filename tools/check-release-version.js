// Keep the About screen, installers and package metadata on the same release version.
// The root package.json holds the release version; everything else must match it.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const readText = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const readJson = file => JSON.parse(readText(file));

const packageInfo = readJson("package.json");
const nativePackage = readJson("native/package.json");
const lockfile = readJson("native/package-lock.json");
const tauri = readJson("native/src-tauri/tauri.conf.json");
const cargo = readText("native/src-tauri/Cargo.toml");
const cargoLock = readText("native/src-tauri/Cargo.lock");
const cargoVersion = cargo.match(/^version = "([^"]+)"/m);
const lockedVersion = cargoLock.match(/name = "playgloss"\nversion = "([^"]+)"/);
const aboutVersion = readText("web/settings.html").match(/id="about-version">PlayGloss Version ([^<]+)</);
const version = packageInfo.version;

const found = {
  "package.json": version,
  "native/package.json": nativePackage.version,
  "native/package-lock.json": lockfile.version,
  "native/package-lock.json (packages[\"\"])": lockfile.packages && lockfile.packages[""] && lockfile.packages[""].version,
  "native/src-tauri/tauri.conf.json": tauri.version,
  "native/src-tauri/Cargo.toml": cargoVersion && cargoVersion[1],
  "native/src-tauri/Cargo.lock": lockedVersion && lockedVersion[1],
  "web/settings.html (About)": aboutVersion && aboutVersion[1]
};

const problems = [];
const bad = Object.entries(found).filter(([, v]) => v !== version);
if (bad.length) {
  problems.push("Release versions must match in npm, Cargo, Tauri, and the About screen.");
  for (const [file, v] of Object.entries(found)) problems.push("  " + file + ": " + (v || "NOT FOUND"));
}

// Every Android release needs a new versionCode, and F-Droid shows the store changelog with the same number.
const code = tauri.bundle && tauri.bundle.android && tauri.bundle.android.versionCode;
const changelog = "fastlane/metadata/android/en-US/changelogs/" + code + ".txt";
if (!Number.isInteger(code)) problems.push("native/src-tauri/tauri.conf.json: bundle.android.versionCode is missing.");
else if (!fs.existsSync(path.join(root, changelog))) problems.push("Android versionCode " + code + " has no store changelog (" + changelog + ").");
else if (readText(changelog).length > 500) problems.push(changelog + " is longer than the 500 characters stores accept.");

if (problems.length) {
  problems.forEach(line => console.error(line));
  process.exitCode = 1;
} else {
  console.log("Building PlayGloss " + version + " (Android versionCode " + code + ")");
}
