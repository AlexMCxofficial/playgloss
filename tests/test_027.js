// Desktop startup preference and F11 regression checks. Run: node tests/test_027.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const app = fs.readFileSync("web/js/app.js", "utf8");
const splash = fs.readFileSync("web/js/splash.js", "utf8");
const nativeConfig = require("../native/src-tauri/tauri.conf.json").app.windows[0];
const storage = new Map([["startup-splash", "off"]]);
const key = "playgloss-window-mode";

function launch(userAgent = "Desktop") {
  let fullscreen = nativeConfig.fullscreen;
  let redirected = "";
  const handlers = {};
  const context = vm.createContext({
    console,
    navigator: { userAgent },
    document: {
      addEventListener(type, handler) { handlers[type] = handler; },
      getElementById(id) { return id === "startup-splash" ? {} : null; }
    },
    localStorage: { getItem: k => storage.get(k) ?? null },
    window: {
      __TAURI__: { window: { getCurrentWindow: () => ({
        isFullscreen: async () => fullscreen,
        setFullscreen: async value => { fullscreen = value; }
      }) } },
      location: { replace: url => { redirected = url; } }
    }
  });
  vm.runInContext(app, context);
  vm.runInContext(splash, context);
  return {
    fullscreen: () => fullscreen,
    redirected: () => redirected,
    pressF11: event => handlers.keydown({ key: "F11", preventDefault() {}, ...event }),
    handlesF11: () => !!handlers.keydown
  };
}

async function run() {
  const settle = () => new Promise(resolve => setImmediate(resolve));
  assert.equal(nativeConfig.fullscreen, false);
  assert(nativeConfig.width > 819, "desktop window starts above the game layout breakpoint");
  assert.equal(nativeConfig.width / nativeConfig.height, 16 / 9, "desktop window starts at 16:9 where it fits");
  assert.equal(nativeConfig.center, true);
  assert(nativeConfig.preventOverflow.height > 0, "startup leaves room for desktop decorations");
  const laptopWorkAreaHeight = 724;
  assert(nativeConfig.height + nativeConfig.preventOverflow.height <= laptopWorkAreaHeight,
    "the default window and margin fit a 768px display with a 44px panel");
  assert(nativeConfig.minHeight < nativeConfig.height, "the window can be resized down on smaller work areas");
  const first = launch();
  await settle();
  assert.equal(first.fullscreen(), false);
  assert.equal(first.redirected(), "index.html");

  storage.set(key, "fullscreen");
  const preferred = launch();
  await settle();
  assert.equal(preferred.fullscreen(), true);
  assert.equal(preferred.redirected(), "index.html");
  await preferred.pressF11();
  assert.equal(preferred.fullscreen(), false);
  assert.equal(storage.get(key), "fullscreen", "F11 does not overwrite the startup preference");
  await preferred.pressF11({ repeat: true });
  assert.equal(preferred.fullscreen(), false);

  const android = launch("Android");
  await settle();
  assert.equal(android.fullscreen(), false);
  assert.equal(android.handlesF11(), false);
  assert.equal(android.redirected(), "index.html");
  console.log("ok  desktop startup honors the saved preference and F11 only affects the current window");
}

run().catch(err => { console.error(err); process.exitCode = 1; });
