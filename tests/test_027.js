// Desktop startup preference and F11 regression checks. Run: node tests/test_027.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const app = fs.readFileSync("web/js/app.js", "utf8");
const splash = fs.readFileSync("web/js/splash.js", "utf8");
const nativeConfig = require("../native/src-tauri/tauri.conf.json").app.windows[0];
const storage = new Map([["startup-splash", "off"]]);
const key = "playgloss-window-mode";

const compactWorkArea = { scaleFactor: 1, workArea: { position: { x: 0, y: 32 }, size: { width: 900, height: 600 } } };
function launch(userAgent = "Desktop", maximized = false, monitor = compactWorkArea, {
  position = { x: 200, y: -40 }, ignoreMoves = false
} = {}) {
  let fullscreen = nativeConfig.fullscreen;
  let resized, repositioned;
  let clientSize = { width: nativeConfig.width, height: nativeConfig.height };
  let windowPosition = position;
  const framedSize = () => ({ width: clientSize.width + 4, height: clientSize.height + 30 });
  let redirected = "";
  const handlers = {};
  const root = { dataset: {} }, splashScreen = { hidden: true }, colorLabel = { hidden: true };
  const context = vm.createContext({
    console,
    navigator: { userAgent },
    PGTheme: { get: () => ({ scheme: storage.get("scheme") }) },
    PGAudio: { startup() {} },
    document: {
      addEventListener(type, handler) { handlers[type] = handler; },
      documentElement: root,
      getElementById(id) { return { "startup-splash": splashScreen, "startup-color": colorLabel }[id] ?? null; }
    },
    localStorage: { getItem: k => storage.get(k) ?? null },
    window: {
      addEventListener() {},
      setTimeout() {},
      __TAURI__: { window: {
        currentMonitor: async () => monitor,
        PhysicalSize: function (width, height) { Object.assign(this, { width, height }); },
        PhysicalPosition: function (x, y) { Object.assign(this, { x, y }); },
        getCurrentWindow: () => ({
          isFullscreen: async () => fullscreen,
          setFullscreen: async value => { fullscreen = value; },
          isMaximized: async () => maximized,
          unmaximize: async () => { maximized = false; },
          innerSize: async () => clientSize,
          outerSize: async () => framedSize(),
          outerPosition: async () => windowPosition,
          setSize: async size => {
            clientSize = size;
            resized = [size.width, size.height];
          },
          setPosition: async pos => {
            repositioned = [pos.x, pos.y];
            if (!ignoreMoves) windowPosition = pos;
          }
        })
      } },
      location: { replace: url => { redirected = url; } }
    }
  });
  vm.runInContext(app, context);
  vm.runInContext(splash, context);
  return {
    fullscreen: () => fullscreen,
    maximized: () => maximized,
    resized: () => resized,
    repositioned: () => repositioned,
    bounds: () => ({ ...windowPosition, ...framedSize() }),
    redirected: () => redirected,
    pressF11: event => handlers.keydown({ key: "F11", preventDefault() {}, ...event }),
    handlesF11: () => !!handlers.keydown,
    splashShown: () => !splashScreen.hidden,
    extremeColorShown: () => root.dataset.startupColor === "extreme" && !colorLabel.hidden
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
  const first = launch("Desktop", true);
  await settle();
  assert.equal(first.fullscreen(), false);
  assert.equal(first.redirected(), "index.html");
  assert.equal(first.maximized(), false, "Windowed restores an unmaximized window");
  assert.deepEqual(first.resized(), [864, 536], "the client and decorations fit inside the work area");
  assert.deepEqual(first.repositioned(), [16, 48], "the window stays inside the monitor with a top panel");

  const laptopWorkArea = { position: { x: 0, y: 0 }, size: { width: 1366, height: laptopWorkAreaHeight } };
  const laptopPlacement = { position: { x: 122, y: 32 }, ignoreMoves: true };
  const laptop = launch("Linux", false, { scaleFactor: 1, workArea: laptopWorkArea }, laptopPlacement);
  await settle();
  const bounds = laptop.bounds();
  assert(bounds.x + bounds.width <= 1366, "the title-bar controls stay on screen when the desktop ignores moves");
  assert(bounds.y + bounds.height <= laptopWorkAreaHeight, "the window stays above the 44px panel");
  assert.equal(laptop.resized(), undefined);
  assert.equal(laptop.repositioned(), undefined);

  const display = { position: { x: 0, y: 0 }, size: { width: 1366, height: 768 } };
  const linux = launch("Linux", false, { scaleFactor: 1, ...display, workArea: display }, laptopPlacement);
  await settle();
  assert.deepEqual(linux.bounds(), bounds, "startup also fits when Linux reports the entire display as the work area");
  assert.equal(linux.repositioned(), undefined);

  storage.set(key, "fullscreen");
  const preferred = launch();
  await settle();
  assert.equal(preferred.fullscreen(), true);
  assert.equal(preferred.redirected(), "index.html");
  await preferred.pressF11();
  assert.equal(preferred.fullscreen(), false);
  assert.deepEqual(preferred.resized(), [864, 536]);
  assert.equal(storage.get(key), "fullscreen", "F11 does not overwrite the startup preference");
  await preferred.pressF11({ repeat: true });
  assert.equal(preferred.fullscreen(), false);

  const android = launch("Android");
  await settle();
  assert.equal(android.fullscreen(), false);
  assert.equal(android.handlesF11(), false);
  assert.equal(android.redirected(), "index.html");
  storage.set("scheme", "extreme");
  assert.equal(launch().splashShown(), false, "the startup toggle hides the Extreme Color splash");
  storage.set("startup-splash", "on");
  storage.set("mode", "default");
  assert.equal(launch().extremeColorShown(), true, "Extreme Color can show in Default Mode");
  storage.set("mode", "extreme");
  storage.set("scheme", "custom");
  const extremeGame = launch();
  assert.equal(extremeGame.splashShown(), true);
  assert.equal(extremeGame.extremeColorShown(), false, "Extreme Mode alone keeps the regular splash");
  console.log("ok  desktop startup preferences, Extreme Color splash, and session-only F11");
}

run().catch(err => { console.error(err); process.exitCode = 1; });
