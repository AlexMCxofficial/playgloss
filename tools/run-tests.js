// Runs every test in tests/ in its own Node process and stops at the first failure. MIT License (see LICENSE).
// Used by `npm test` and by every GitHub workflow, so the website and the apps are checked the same way.
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const dir = path.join(root, "tests");
const tests = fs.readdirSync(dir).filter(name => name.endsWith(".js")).sort();
if (!tests.length) {
  console.error("No tests found in " + dir);
  process.exit(1);
}
for (const name of tests) {
  console.log("== tests/" + name);
  const run = spawnSync(process.execPath, [path.join("tests", name)], { cwd: root, stdio: "inherit" });
  if (run.status !== 0) {
    console.error("FAILED: tests/" + name + (run.signal ? " (" + run.signal + ")" : " (exit " + run.status + ")"));
    process.exit(run.status || 1);
  }
}
console.log("All " + tests.length + " test files passed.");
