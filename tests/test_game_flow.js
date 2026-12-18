"use strict";
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert");
const WEB = path.join(__dirname, "../web"), read = (f) => fs.readFileSync(path.join(WEB, f), "utf8");

const clock = { now: 1e9, timers: [], seq: 0 };
const setT = (fn, ms, rep) => { const id = ++clock.seq; clock.timers.push({ id, at: clock.now + (ms || 0), fn, rep: rep ? Math.max(ms, 1) : 0 }); return id; };
const clearT = (id) => { clock.timers = clock.timers.filter((t) => t.id !== id); };
const settle = async () => { for (let i = 0; i < 25; i++) await new Promise((r) => setImmediate(r)); };
async function advance(ms) {
  const end = clock.now + ms;
  for (;;) {
    await settle();
    const due = clock.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!due) { clock.now = end; await settle(); return; }
    clock.now = Math.max(clock.now, due.at);
    if (due.rep) due.at += due.rep; else clock.timers = clock.timers.filter((t) => t !== due);
    due.fn();
  }
}

function makePage(html) {
  const byId = {};
  const match = (n, sel) => { const m = /^(\w+)\[data-(\w+)\]$/.exec(sel); return !!m && n.tagName === m[1] && n.dataset[m[2]] !== undefined; };
  function mk(tag) {
    const e = { tagName: tag, children: [], parent: null, attrs: {}, dataset: {}, listeners: {}, _text: "", hidden: false, disabled: false, open: false, className: "", value: "", style: { setProperty(k, v) { this[k] = v; }, cssText: "" } };
    e.classList = {
      add(c) { if (!e.className.split(" ").includes(c)) e.className = (e.className + " " + c).trim(); },
      remove(c) { e.className = e.className.split(" ").filter((item) => item !== c).join(" "); },
      toggle(c, on) { if (on) this.add(c); else this.remove(c); },
      contains(c) { return e.className.split(" ").includes(c); }
    };
    e.appendChild = (c) => { c.parent = e; e.children.push(c); return c; };
    e.append = (...children) => { children.forEach(c => e.appendChild(typeof c === "string" ? createTextNode(c) : c)); };
    e.replaceChildren = (...children) => { e.children = []; e.append(...children); };
    e.removeChild = (c) => { e.children = e.children.filter((x) => x !== c); return c; };
    e.setAttribute = (k, v) => { e.attrs[k] = String(v); };
    e.getAttribute = (k) => e.attrs[k] ?? null;
    e.addEventListener = (t, f) => { (e.listeners[t] = e.listeners[t] || []).push(f); };
    e.closest = (sel) => { for (let n = e; n; n = n.parent) if (match(n, sel)) return n; return null; };
    e.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
    e.focus = () => {}; e.showModal = () => { e.open = true; }; e.close = () => { e.open = false; };
    Object.defineProperty(e, "parentNode", { get() { return e.parent; } });
    Object.defineProperty(e, "textContent", { get() { return e._text + e.children.map((c) => c.textContent).join(""); }, set(v) { e.children = []; e._text = String(v); } });
    Object.defineProperty(e, "innerHTML", { get() { return ""; }, set() { e.children = []; } });
    return e;
  }
  const re = /<(\w+)\b([^>]*?)\bid="([^"]+)"([^>]*)>/g; let m;
  while ((m = re.exec(html))) { const e = mk(m[1]); e.hidden = /\bhidden\b/.test(m[2] + m[4]); e.disabled = /\bdisabled\b/.test(m[2] + m[4]); e.parent = mk("div"); byId[m[3]] = e; }
  ["game", "players", "board"].forEach((t) => { const b = mk("button"); b.dataset.tab = t; byId.mtabs.appendChild(b); });
  const createTextNode = (text) => { const node = mk("#text"); node.textContent = text; return node; };
  return { byId, mk, doc: { getElementById: (id) => byId[id] || null, createElement: mk, createTextNode, body: mk("body"), hidden: false, addEventListener() {}, querySelectorAll() { return []; } } };
}
function buttons(el, out) { out = out || []; if (el.tagName === "button") out.push(el); el.children.forEach((c) => buttons(c, out)); return out; }
const btn = (root, text) => buttons(root).find((b) => b.textContent === text);
function find(root, predicate) {
  if (predicate(root)) return root;
  for (const child of root.children) {
    const result = find(child, predicate);
    if (result) return result;
  }
}
function click(page, b) {
  assert(b, "button not found");
  if (b.disabled) return false;
  if (b.onclick) b.onclick({ target: b, preventDefault() {} });
  else (page.byId.game.listeners.click || []).concat(page.byId.mtabs.listeners.click || []).forEach((f) => f({ target: b }));
  return true;
}

function newRelay() {
  const boxes = {}, hostIn = { cb: null };
  const box = (id) => boxes[id] || (boxes[id] = { msgs: [], n: 0, wait: null });
  return {
    hostIn, box,
    toGuest(id, data) { const b = box(id); b.msgs.push({ n: ++b.n, data }); if (b.wait) { const w = b.wait; b.wait = null; w(); } },
    toHost(id, data) { hostIn.cb({ payload: JSON.stringify({ id, data }) }); },
    poll(id, ack) { const b = box(id); const get = () => b.msgs.filter((x) => x.n > ack); const items = get(); if (items.length) return Promise.resolve({ n: items[items.length - 1].n, m: items.map((x) => x.data) }); return new Promise((res) => { b.wait = () => res({ n: get().slice(-1)[0].n, m: get().map((x) => x.data) }); }); }
  };
}

function sandbox(htmlFile, extra) {
  const page = makePage(read(htmlFile)), store = {};
  const ctx = Object.assign({
    document: page.doc, console, btoa, atob, URL, URLSearchParams, AbortController, setTimeout: setT, clearTimeout: clearT, setInterval: (f, ms) => setT(f, ms, true), clearInterval: clearT,
    sessionStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    matchMedia: () => ({ matches: true }), navigator: { mediaDevices: null }, crypto: require("crypto").webcrypto, __enc: (s) => Array.from(Buffer.from(s, "utf8")), __dec: (a) => Buffer.from(a).toString("utf8"),
    location: { hash: "", search: "", origin: "http://host" }, alert: (t) => { throw new Error("alert: " + t); }
  }, extra);
  ctx.self = ctx; ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext("class TextEncoder{encode(s){return new Uint8Array(__enc(s));}} class TextDecoder{decode(u){return __dec(Array.from(u));}}", ctx);
  vm.runInContext("Date.now = function () { return __now(); };", Object.assign(ctx, { __now: () => clock.now }));
  const load = (files) => files.forEach((f) => vm.runInContext(read(f), ctx, { filename: path.join(WEB, f), importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER }));
  load(["js/egg.js", "js/probabilities.js", "js/online/rtc.js", "js/online/host-transport.js"]);
  return { ctx, page, load };
}

(async function main() {
  let count = 0; const test = async (name, fn) => { await fn(); count++; console.log("ok  " + name); };
  const relay = newRelay();
  const SHARED = ["js/core/power.js", "js/audio.js", "js/vendor/nacl-fast.min.js", "js/core/wheel.js", "js/core/game.js", "js/core/filter.js", "js/profile.js", "js/config.js"];
  await test("Gloss Flight accepts Space from the open panel and releases the shortcut on disposal", () => {
    const listeners = {}, game = sandbox("play.html", { requestAnimationFrame: () => 1, cancelAnimationFrame() {} });
    Object.assign(game.page.doc, {
      querySelector: () => null,
      addEventListener: (k, fn) => listeners[k] = fn,
      removeEventListener: k => delete listeners[k]
    });
    game.load(["js/online/quiz-view.js", "js/online/quiz-flight.js"]);
    const flight = game.ctx.QuizFlight.create(), root = flight.el;
    root.isConnected = true;
    root.contains = () => false;
    const space = () => listeners.keydown({ key: " ", target: game.page.doc.body, preventDefault() {} });
    space();
    assert(btn(root, "Start flight"));
    root.open = true;
    space();
    assert(btn(root, "Flap"));
    flight.dispose();
    assert(!listeners.keydown);
  });

  await test("Kahoot Team uses the shared picker and saves the selected team's color", () => {
    const game = sandbox("play.html"), setup = game.page.mk("div");
    game.load(SHARED.concat(["js/color.js", "js/advanced.js", "js/online/quiz-loot.js", "js/online/quiz.js", "js/online/room-controls.js", "js/online/quiz-setup.js"]));
    const { PGQuiz, PGQuizSetup } = game.ctx, config = PGQuiz.defaults(24);
    config.teams = PGQuiz.teams(2);
    let saved;
    PGQuizSetup.draw(setup, config, 24, s => saved = s, false, () => game.page.mk("div"));
    click(game.page, btn(setup, "Team Settings"));
    const panel = setup.children[2], picker = find(panel, n => n.tagName === "select");
    picker.value = "1";
    picker.onchange();
    for (const tab of ["Presets", "Hex", "RGB", "Wheel"]) assert(btn(panel, tab));
    const swatch = find(panel, n => n.dataset.c === "#8b5a2b");
    click(game.page, swatch);
    assert.equal(saved.teams[1].color, "#8b5a2b");
    assert.equal(saved.teams[0].color, "#e03131");
  });

  await test("QR cancellation and unsupported detectors release the camera and ignore late results", async () => {
    let stops = 0, finish;
    const stream = { getTracks: () => [{ stop: () => stops++ }] };
    const B = sandbox("play.html", {
      navigator: { mediaDevices: { getUserMedia: async opts => {
        assert.equal(opts.audio, false);
        return stream;
      } } },
      BarcodeDetector: class { detect() { return new Promise(resolve => finish = resolve); } },
      localStorage: { getItem: () => null, setItem() {} }
    });
    B.page.doc.createElement = tag => Object.assign(B.page.mk(tag), { readyState: 2, play: async () => {} });
    B.load(SHARED.concat(["js/color.js", "js/view.js", "js/overlays.js", "js/online/link.js", "js/advanced.js", "js/online/quiz-loot.js",
      "js/online/quiz.js", "js/online/quiz-setup.js", "js/online/room-controls.js", "js/ui.js"]));
    const setup = B.page.byId["setup-body"];
    click(B.page, btn(setup, "Online"));
    const scan = btn(setup, "Scan QR code");
    click(B.page, scan);
    await advance(320);
    click(B.page, btn(setup, "Cancel scan"));
    finish([{ rawValue: "http://10.0.0.1:1234/join.html#" + "A".repeat(43) }]);
    await settle();
    assert.equal(B.ctx.location.href, undefined);
    assert.equal(stops, 1);
    B.ctx.BarcodeDetector = class { constructor() { throw Error("Unsupported"); } };
    click(B.page, scan);
    await settle();
    assert.equal(stops, 2);
    assert(!scan.disabled);
  });

  const tauri = {
    core: { invoke: (cmd, a) => {
      if (cmd === "lan_start") return Promise.resolve(JSON.stringify({ port: 4000, ips: ["192.168.0.2"] }));
      if (cmd === "lan_send") { relay.toGuest(a.id, a.data); return Promise.resolve(); }
      return Promise.resolve(cmd === "lan_status" ? JSON.stringify({ peers: [] }) : undefined);
    } },
    event: { listen: (name, cb) => { if (name === "lan-msg") relay.hostIn.cb = cb; return Promise.resolve(() => {}); } }
  };
  const hostStorage = new Map([["online", "1"], ["advanced-mode", "1"], ["adv-dont-show-export", "1"],
    ["playgloss-custom-rules", JSON.stringify({ power: { enabled: ["x10", "free-6"], colors: { x10: "#abcdef" } } })]]);
  const H = sandbox("play.html", { __TAURI__: tauri, localStorage: {
    getItem: key => hostStorage.get(key) ?? null, setItem: (key, value) => hostStorage.set(key, value)
  } });
  H.load(SHARED.concat(["js/vendor/pako_inflate.min.js", "js/words.js"]));
  vm.runInContext("var ColorPicker={norm:function(c){return /^#[0-9a-f]{6}$/i.test(c)?c.toLowerCase():null;},close:function(){return false;},create:function(){return {el:document.createElement('div'),refresh:function(){}};}};", H.ctx);
  let seed = 7;
  H.ctx.__rnd = () => { if (H.ctx.__rq && H.ctx.__rq.length) return H.ctx.__rq.shift(); seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  vm.runInContext("Math.random = __rnd;", H.ctx);
  H.load(["js/view.js", "js/overlays.js", "js/online/proto.js", "js/online/session.js", "js/online/host.js", "js/online/link.js", "js/advanced.js", "js/online/quiz-loot.js", "js/online/quiz.js", "js/online/room-controls.js", "js/ui.js"]);
  const hp = H.page, $h = (id) => hp.byId[id];
  const pick = (id) => { H.ctx.Wheel.pick = (_extreme, _advanced, power) => H.ctx.Wheel.active(power).find((s) => s.id === id); };
  let G, gp; const $g = (id) => gp.byId[id];

  await test("internet hosting requires Advanced Mode and a local URL while joining stays open", async () => {
    const storage = new Map();
    function PeerConnection() {}
    PeerConnection.prototype.createDataChannel = function () {};
    const B = sandbox("play.html", {
      RTCPeerConnection: PeerConnection,
      localStorage: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: key => storage.delete(key)
      }
    });
    B.load(SHARED.concat(["js/color.js", "js/view.js", "js/overlays.js", "js/online/link.js", "js/advanced.js", "js/online/quiz-loot.js",
      "js/online/quiz.js", "js/online/quiz-setup.js", "js/online/room-controls.js", "js/ui.js"]));
    const setup = B.page.byId["setup-body"];
    click(B.page, btn(setup, "Online"));
    assert(btn(setup, "Join"), "joining is available with Advanced Mode off");
    click(B.page, btn(setup, "Host a game"));
    assert.match(setup.textContent, /enable Advanced Mode/);
    storage.set("advanced-mode", "1");
    click(B.page, btn(setup, "Host a game"));
    assert.match(setup.textContent, /Choose an Internet service/);
    assert(buttons(setup).filter(b => b.textContent === "Host a game").at(-1).disabled);
    storage.set("playgloss-signaling", "https://example.workers.dev");
    click(B.page, btn(setup, "Host a game"));
    assert(!buttons(setup).filter(b => b.textContent === "Host a game").at(-1).disabled);
    assert(B.ctx.PGQuiz.enabled(true));
    assert.equal(await B.ctx.PGQuiz.deviceCapacity(true), 128);
    assert(!B.ctx.PGQuiz.enabled(false));
  });

  await test("traditional hosts send the Easter egg screen only to the player who landed on it", async () => {
    const messages = new Map();
    const host = { session: {
      phase: "game",
      conns: { active: { state: "ok", seat: 1 }, opponent: { state: "ok", seat: 0 }, spectator: { state: "ok", seat: -1 } },
      tell: (id, message) => messages.set(id, message)
    } };
    H.ctx.Host.prototype.broadcastSnap.call(host, { msg: "", egg: { odds: 147 } }, 1);
    assert.strictEqual(messages.get("active").egg.odds, 147);
    assert.strictEqual(messages.get("opponent").egg, undefined);
    assert.strictEqual(messages.get("spectator").egg, undefined);
  });

  await test("the hidden menu and multiplier are reachable from every game setup", async () => {
    const storage = new Map([["online", "1"], ["advanced-mode", "1"]]);
    const D = sandbox("play.html", {
      __TAURI__: { core: { invoke: async () => 24 } },
      localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) }
    });
    D.load(SHARED.concat(["js/vendor/pako_inflate.min.js", "js/words.js", "js/color.js", "js/view.js", "js/overlays.js",
      "js/advanced.js", "js/online/quiz-loot.js", "js/online/quiz.js", "js/online/quiz-setup.js", "js/online/room-controls.js", "js/ui.js"]));
    const page = D.page, setup = page.byId["setup-body"];
    page.byId.setup.querySelector = () => null;
    setup.querySelector = () => find(setup, (node) => node.classList.contains("advanced-help"));
    await settle();
    const press = (text) => click(page, btn(setup, text));
    const dialog = page.byId["hidden-rate-dialog"], cancel = page.byId["hidden-rate-cancel"];
    const proceed = page.byId["hidden-rate-proceed"], message = page.byId["hidden-rate-message"];
    const slider = () => find(setup, (node) => node.id === "egg-multiplier-slider");
    const filters = () => find(setup, (node) => node.id === "custom-name-filters");
    assert.equal(btn(setup, "?"), undefined);
    assert.equal(filters(), undefined);
    D.ctx.PGAdvanced.setEnabled(false);
    press("Solo"); press("Custom rules: Off");
    assert(filters());
    filters().value = "ไม่อนุญาต";
    filters().oninput();
    press("Teams");
    const name = find(setup, (node) => node.tagName === "input" && node.attrs["aria-label"] === "Name");
    name.value = "ไม่อนุญาต";
    name.oninput();
    click(page, page.byId.start);
    assert(page.byId.warn.open);
    click(page, page.byId["warn-ok"]);
    name.value = "Mina";
    name.oninput();
    D.ctx.PGAdvanced.setEnabled(true);
    press("Solo"); press("Advanced"); press("?");
    assert(dialog.open);
    assert.match(message.textContent, /^ᓵ𝙹リ/);
    assert.equal(cancel.textContent, "ᓵᔑリᓵᒷꖎ");
    assert.equal(proceed.textContent, "!¡∷𝙹ᓵᒷᒷ↸");
    click(page, cancel);
    assert.equal(D.ctx.PGAdvanced.hiddenUnlocked(), false);
    press("?"); click(page, proceed);
    assert.equal(message.textContent, "Are you sure?");
    assert.equal(cancel.textContent, "No");
    assert.equal(proceed.textContent, "Yes");
    click(page, cancel);
    assert.equal(D.ctx.PGAdvanced.hiddenUnlocked(), false);
    press("?"); click(page, proceed); click(page, proceed);
    assert.equal(D.ctx.PGAdvanced.hiddenUnlocked(), true);
    assert.equal(slider(), undefined);
    press("?");
    assert.equal(message.textContent, 'Disable "playgloss.debug.hidden.easteregg.rate"?');
    assert.equal(cancel.textContent, "Cancel");
    assert.equal(proceed.textContent, "Disable");
    click(page, cancel);
    assert.equal(D.ctx.PGAdvanced.hiddenUnlocked(), true);
    D.ctx.PGAdvanced.setHiddenRate(true);
    for (const mode of ["Solo", "1 vs 1", "2 vs 2"]) {
      press(mode); press("General");
      assert.equal(filters().value, "ไม่อนุญาต");
      press("Advanced");
      assert.equal(slider().value, 1);
      assert.equal(slider().min, 1);
      assert.equal(slider().max, 1000);
      press("?"); click(page, cancel);
    }
    press("Online"); press("Host a game"); press("General");
    assert.equal(filters().value, "ไม่อนุญาต");
    press("Advanced");
    assert(slider());
    press("Kahoot-like"); press("General");
    assert.equal(filters().value, "", "Kahoot-like has its own name filters");
    filters().value = "quiz only";
    filters().oninput();
    press("Advanced");
    assert(slider());
    assert(!btn(setup, "Reset Custom Mode"), "Kahoot-like has no Traditional profile controls");
    D.ctx.PGAdvanced.set({ eggMultiplier: 25 });
    press("?"); click(page, cancel);
    assert.equal(D.ctx.PGAdvanced.hiddenRateEnabled(), true);
    press("?"); click(page, proceed);
    assert.equal(dialog.open, false);
    assert.equal(D.ctx.PGAdvanced.hiddenUnlocked(), false);
    assert.equal(D.ctx.PGAdvanced.hiddenRateEnabled(), false);
    assert.equal(slider(), undefined);
    assert.equal(D.ctx.PGAdvanced.forEgg().eggMultiplier, undefined);
    const toggle = find(setup, (node) => node.textContent === 'Enable/Disable "?"' && node.tagName === "span");
    assert(toggle);
    click(page, btn(toggle.parent, "Disable"));
    assert.equal(D.ctx.PGAdvanced.forEgg().egg, false);
    click(page, btn(toggle.parent, "Enable"));
    assert.equal(D.ctx.PGAdvanced.forEgg().egg, undefined);
    press("?");
    assert.equal(proceed.textContent.startsWith("!"), true);
    click(page, proceed); click(page, proceed);
    assert.equal(D.ctx.PGAdvanced.hiddenUnlocked(), true);
    assert.equal(D.ctx.PGAdvanced.hiddenRateEnabled(), false);
    assert.equal(D.ctx.PGAdvanced.get().eggMultiplier, 25);
    press("Custom rules: On");
    assert.equal(slider(), undefined);
    assert.equal(JSON.parse(storage.get("playgloss-custom-rules")).nameFilters[0], "ไม่อนุญาต");
  });

  await test("a new local Solo game carries its wrong-answer penalty into the game", async () => {
    const D = sandbox("play.html", {});
    D.load(SHARED.concat(["js/vendor/pako_inflate.min.js", "js/words.js", "js/color.js", "js/view.js", "js/overlays.js",
      "js/advanced.js", "js/online/room-controls.js", "js/online/quiz-loot.js", "js/online/quiz.js", "js/ui.js"]));
    const setup = D.page.byId["setup-body"];
    click(D.page, btn(setup, "Solo"));
    const row = find(setup, node => node.tagName === "label" && node.textContent.trim() === "Penalize wrong answers");
    row.children[0].checked = true;
    row.children[0].onchange();
    click(D.page, D.page.byId.start);
    const saved = JSON.parse(D.ctx.sessionStorage.getItem("playgloss-session-v3"));
    assert.equal(saved.g.mode, "solo");
    assert.equal(saved.g.penalty, true);
    assert.equal(saved.g.penaltyPoints, 2);
    assert.equal(D.page.byId.game.hidden, false);
  });

  await test("spectator setups support 128 players and keep probability editors in their own tabs", async () => {
    H.load(["js/online/quiz-setup.js"]);
    for (const mode of ["kahoot", "gold", "fish"]) {
      const setup = hp.mk("div");
      const settings = H.ctx.PGQuiz.defaults(128, mode);
      settings.rules = { weights: H.ctx.PGQuiz.tierWeights() };
      H.ctx.PGQuizSetup.draw(setup, settings, 128, () => {}, true);
      const [compact, tabs, panel] = setup.children;
      click(hp, btn(tabs, "Max Players"));
      const menu = find(compact, node => node.tagName === "select");
      assert.equal(menu.children[menu.selectedIndex].textContent, "Max Players");
      menu.selectedIndex = menu.children.findIndex(node => node.textContent === "Room Access");
      menu.onchange();
      assert.equal(btn(tabs, "Room Access").getAttribute("aria-selected"), "true");
      click(hp, btn(tabs, "Max Players"));
      const input = find(panel, node => node.tagName === "input");
      assert.equal(Number(input.value), 30);
      assert.equal(Number(input.max), 128);
      assert.match(panel.textContent, /Internet rooms support up to 128 players/);
      assert(!find(panel, node => node.className === "advtable"));
      click(hp, btn(tabs, "Difficulty Tiers"));
      assert(find(panel, node => node.id === mode + "-tier-very-easy"));
      if (mode !== "kahoot") {
        click(hp, btn(tabs, mode === "gold" ? "Chest Loot" : "Fishing Loot"));
        assert(find(panel, node => node.id === (mode === "gold" ? "gold-loot-nothing" : "fish-loot-sprat")));
        assert(!find(panel, node => node.id === mode + "-tier-very-easy"));
      }
    }
  });

  await test("Kahoot-like setup tabs save each option under its own setting", async () => {
    H.load(["js/online/quiz-setup.js"]);
    const setup = hp.mk("div");
    const settings = H.ctx.PGQuiz.defaults(24);
    H.ctx.PGQuizSetup.draw(setup, settings, 24, (changed) => H.ctx.PGQuiz.save(changed));

    const [compact, tabs, panel] = setup.children;
    const change = (label, checked) => {
      const row = panel.children.find((node) => node.textContent.trim() === label);
      assert(row, "missing option: " + label);
      const [input] = row.children;
      assert.equal(input.type, "checkbox");
      input.checked = checked;
      input.onchange();
    };
    const options = [
      ["Power-Ups", "Enable power-ups", "powerUps", true],
      ["Timed Scores", "Score correct answers by response time", "timed", true],
      ["Leaderboard", "Show streaks after three correct answers in a row", "streaks", false],
      ["Leaderboard", "Show the top five after each question", "leaderboard", false],
      ["Preview Question", "Preview the prompt before showing the choices", "preview", true],
      ["Podium", "Show the top three on a podium", "podium", false]
    ];
    for (const [tab, label, key, checked] of options) {
      const button = btn(tabs, tab);
      click(hp, button);
      assert.equal(panel.attrs["aria-labelledby"], button.id);
      const expected = { ...settings, [key]: checked };
      change(label, checked);
      assert.deepEqual({ ...settings }, expected);
    }
    for (const [, , key, checked] of options) assert.equal(H.ctx.PGQuiz.load(24)[key], checked);

    const podium = btn(tabs, "Podium");
    podium.onkeydown({ key: "ArrowRight", preventDefault() {} });
    assert.equal(btn(tabs, "Export/Import").attrs["aria-selected"], "true");
    assert(btn(panel, "Export Kahoot-like configuration"));
    assert(btn(panel, "Import Kahoot-like configuration"));
    btn(tabs, "Export/Import").onkeydown({ key: "ArrowRight", preventDefault() {} });
    assert.equal(btn(tabs, "Approve Guests").attrs["aria-selected"], "true");
  });

  await test("a local sudden-death surprise displays the odds and keeps the same turn", async () => {
    const D = sandbox("play.html", {});
    D.load(SHARED.concat(["js/vendor/pako_inflate.min.js", "js/words.js", "js/color.js", "js/view.js", "js/overlays.js", "js/advanced.js", "js/online/quiz-loot.js", "js/online/quiz.js"]));
    const g = D.ctx.Game.create({
      mode: "1v1", customOn: true, custom: { adv: { eggMultiplier: 2 } },
      teams: [{ name: "Red", color: "#e03131", players: ["Red"] }, { name: "Blue", color: "#2f80ed", players: ["Blue"] }]
    });
    g.players.forEach((p) => { p.score = 100; });
    g.turn = g.pos = 1;
    const key = "playgloss-session-v3", sd = { who: 1, vals: [5, null] };
    D.ctx.sessionStorage.setItem(key, JSON.stringify({ v: 3, g, sd }));
    D.load(["js/online/room-controls.js", "js/ui.js"]);
    const $d = (id) => D.page.byId[id];
    D.ctx.Wheel.pick = () => D.ctx.Wheel.slices.find((slice) => slice.id === "egg");
    assert.equal($d("egg").hidden, true);
    assert.equal($d("egg-content").textContent, "");
    click(D.page, $d("spin")); await advance(4300);
    assert.equal($d("egg").hidden, false);
    assert.equal($d("egg-content").textContent, "1 in 73,376");
    click(D.page, $d("egg-ok"));
    assert.equal($d("egg").hidden, true);
    assert.equal($d("egg-content").textContent, "");
    const saved = JSON.parse(D.ctx.sessionStorage.getItem(key));
    assert.equal(saved.g.turn, 1);
    assert.equal(saved.g.over, false);
    assert.deepEqual(saved.g.players.map((p) => p.score), [100, 100]);
    assert.deepEqual(saved.sd, sd);
    assert.equal($d("spin").disabled, false);
  });

  await test("host opens a lobby; the iPad joins, is approved and takes seat 2", async () => {
    click(hp, btn($h("setup-body"), "Online")); await settle();
    click(hp, btn($h("setup-body"), "Host a game")); await settle();
    click(hp, btn($h("setup-body"), "Custom rules: Off")); await settle();
    click(hp, buttons($h("setup-body")).filter((b) => b.textContent === "Host a game").pop()); await settle();
    assert.strictEqual($h("lobby").hidden, false, "lobby is shown");
    assert.strictEqual($h("mtabs").hidden, true, "phone game tabs stay hidden in the host lobby");
    click(hp, buttons($h("lobby-seats")).filter((b) => b.textContent === "Open for guest")[1]); await settle();
    assert(find($h("host-invite"), node => node.className === "room-invite-qr" && !node.hidden && node.width > 0));
    const key = find($h("host-invite"), node => node.attrs["aria-label"] === "Secure invite link").value.split("#")[1]; assert(key, "the lobby shows the join link");
    G = sandbox("join.html", {
      location: { hash: "#" + key, search: "", origin: "http://192.168.0.2:4000", protocol: "http:", host: "192.168.0.2:4000" },
      fetch: (url, o) => {
        const p = /\/(m|p)\/([0-9a-f]+)(?:\?a=(\d+))?/.exec(url);
        if (p[1] === "m") { relay.toHost(p[2], o.body); return Promise.resolve({ ok: true, status: 204 }); }
        return relay.poll(p[2], +p[3]).then((j) => ({ ok: true, status: 200, json: () => Promise.resolve(j) }));
      }
    });
    G.load(SHARED.concat(["js/name-style.js", "js/color.js", "js/view.js", "js/online/proto.js", "js/online/session.js", "js/online/guest.js", "js/online/link.js", "js/online/transport.js", "js/online/room-controls.js", "js/join.js"]));
    gp = G.page;
    $g("join-name").value = "iPad";
    for (const style of ["B", "I", "U"]) click(gp, btn($g("join-name-row"), style));
    $g("guest-custom-color").checked = true;
    $g("guest-custom-color").onchange();
    click(gp, buttons($g("guest-color-picker")).find((b) => b.dataset.c === "#8e44c9"));
    click(gp, $g("join-go")); await advance(100);
    const approve = btn($h("dlg-btns"), "Approve"); assert(approve, "the host is asked to approve");
    click(hp, approve); await advance(300);
    assert(/Seated at seat 2|Waiting for host to start/.test($g("lobby-status").textContent), $g("lobby-status").textContent);
    assert.strictEqual($g("mtabs").hidden, true, "phone game tabs stay hidden in the guest lobby");
    for (const lobby of [$h("lobby-seats"), $g("lobby-seats")]) {
      assert(find(lobby, (e) => e.className === "nm b i u" && e.textContent === "iPad"));
      assert(find(lobby, (e) => e.classList.contains("lobby-color") && e.style["--team"] === "#8e44c9"));
    }
  });

  const startGame = async (hostFirst) => {
    H.ctx.__rq = hostFirst ? [0.95, 0.05] : [0.05, 0.95];
    click(hp, $h("lobby-start")); await settle();
    click(hp, $h("order-go")); await advance(300);
  };
  const cards = () => [].concat($h("cards-0").children, $h("cards-1").children);
  const act = (card, what) => buttons(card).find((b) => b.dataset.act === what);
  const finishQuestionOnGuest = async (i) => { click(gp, $g("q-opts").children[i]); await advance(300); click(gp, $g("q-next")); await advance(400); };
  const finishQuestionOnHost = async (i) => { click(hp, $h("q-opts").children[i]); await advance(100); click(hp, $h("q-next")); await advance(400); };

  await test("guest's turn: the question is on the guest's screen only", async () => {
    await startGame(false);
    for (const seat of [$h("cards-1"), $g("cards-1")]) {
      assert.equal(seat.children[0].style["--team"], "#8e44c9", "both devices show the guest's player color");
      assert(find(seat, (e) => e.className === "nm b i u" && e.textContent === "iPad"));
    }
    assert.strictEqual($h("mtabs").hidden, false, "phone game tabs appear in the host game");
    assert.strictEqual($g("mtabs").hidden, false, "phone game tabs appear in the guest game");
    assert.strictEqual($g("spin").disabled, false, "the guest can spin");
    assert.strictEqual($h("spin").disabled, true, "the host cannot spin for the guest");
    pick("normal");
    click(gp, $g("spin")); await advance(4300);
    assert.strictEqual($h("q").hidden, true, "no question on the host screen");
    assert.strictEqual($h("pu").hidden, true);
    assert.strictEqual($g("q").hidden, false, "question on the guest screen");
    assert.strictEqual($g("q-opts").children.length, 4);
    assert.strictEqual($h("q-opts").children.length, 0, "the host never gets the words");
    assert(/is answering/.test($h("msg").textContent), $h("msg").textContent);
    cards().forEach((c) => { assert(act(c, "draw").disabled && act(c, "resign").disabled, "the host cannot offer a draw or resign for anyone now"); });
    assert.strictEqual($g("q").hidden, false);
  });

  await test("the guest answers, sees the result, continues, and the turn passes on", async () => {
    click(gp, $g("q-opts").children[0]); await advance(300);
    assert.strictEqual($h("q").hidden, true, "still no question on the host");
    assert.strictEqual($g("q-next").hidden, false, "the guest sees the result and a Continue button");
    assert(/Correct|Wrong/.test($g("q-level").textContent), $g("q-level").textContent);
    assert(/Correct|Wrong/.test($h("msg").textContent), "the host sees the result line");
    click(gp, $g("q-next")); await advance(400);
    assert.strictEqual($g("q").hidden, true);
    assert.strictEqual($g("spin").disabled, true, "not the guest's turn any more");
    assert.strictEqual($h("spin").disabled, false, "the host's player can spin");
  });

  await test("host's turn: the host answers, the guest sees no question", async () => {
    pick("easy"); click(hp, $h("spin")); await advance(4300);
    assert.strictEqual($h("q").hidden, false, "question on the host");
    assert.strictEqual($g("q").hidden, true, "not on the guest");
    await finishQuestionOnHost(1);
    assert.strictEqual($g("spin").disabled, false, "the guest's turn again");
  });

  await test("power-ups: the guest chooses on their own screen, the host sees nothing", async () => {
    pick("x10"); click(gp, $g("spin")); await advance(4300);
    assert.strictEqual($g("spin").disabled, true);
    pick("very-easy"); click(hp, $h("spin")); await advance(4300); await finishQuestionOnHost(0);
    pick("hard"); click(gp, $g("spin")); await advance(4300);
    assert.strictEqual($h("pu").hidden, true, "no power-up choice on the host");
    assert.strictEqual($g("pu").hidden, false, "power-up choice on the guest");
    assert(btn($g("pu-btns"), "10x (1)").classList.contains("power-tinted"));
    assert.equal(btn($g("pu-btns"), "2x (1)"), undefined);
    click(gp, btn($g("pu-btns"), "10x (1)")); await advance(300);
    assert.strictEqual(btn($g("pu-btns"), "10x (1)").attrs["aria-pressed"], "true", "10x shows as chosen");
    assert.strictEqual($g("pu").hidden, false, "the choice stays open after choosing");
    click(gp, $g("pu-go")); await advance(300);
    assert.strictEqual($g("pu").hidden, true);
    assert.strictEqual($g("q").hidden, false);
    assert(/10x active/.test($g("q-level").textContent), $g("q-level").textContent);
    assert.strictEqual($h("q").hidden, true);
    await finishQuestionOnGuest(0);
  });

  await test("host offers a draw: Accept appears only on the guest's screen and works there", async () => {
    assert.strictEqual($h("spin").disabled, false, "it is the host's turn");
    const mine = cards().map((c) => act(c, "draw")).filter((b) => !b.disabled); assert.strictEqual(mine.length, 1, "exactly one enabled Offer draw: the host's own player");
    click(hp, mine[0]); await advance(300);
    assert.strictEqual($h("dlg").open, false, "the host has no Accept dialog");
    assert.strictEqual($g("dlg").open, true, "the guest has the dialog");
    assert(btn($g("dlg-btns"), "Accept draw") && btn($g("dlg-btns"), "Decline"));
    assert.strictEqual($h("spin").disabled, true, "nobody can spin while the offer is open");
    click(gp, btn($g("dlg-btns"), "Accept draw")); await advance(400);
    assert(/Draw/.test($h("turn").textContent) && /Draw/.test($g("turn").textContent), $h("turn").textContent + " | " + $g("turn").textContent);
  });

  await test("after the game both go back to the lobby, then a new game: the guest offers a draw, only the host is asked", async () => {
    click(hp, $h("new")); await advance(300);
    assert.strictEqual($h("lobby").hidden, false); assert.strictEqual($g("lobby").hidden, false, "the guest is back in the lobby");
    await startGame(false);
    const mine = [].concat($g("cards-0").children, $g("cards-1").children).map((c) => act(c, "draw")).filter((b) => !b.disabled);
    assert.strictEqual(mine.length, 1, "the guest can offer for their own player only");
    click(gp, mine[0]); await advance(300);
    assert.strictEqual($g("dlg").open, false, "the guest has no Accept dialog for their own offer");
    assert.strictEqual($h("dlg").open, true, "the host is asked");
    assert(btn($h("dlg-btns"), "Accept draw"));
    click(hp, btn($h("dlg-btns"), "Decline")); await advance(400);
    assert.strictEqual($h("dlg").open, false);
    assert(/declined/.test($h("msg").textContent), $h("msg").textContent);
    assert.strictEqual($g("spin").disabled, false, "the guest carries on with their turn");
  });

  await test("the guest resigns on their own turn after a confirmation on their own screen", async () => {
    const resign = [].concat($g("cards-0").children, $g("cards-1").children).map((c) => act(c, "resign")).filter((b) => !b.disabled);
    assert.strictEqual(resign.length, 1);
    click(gp, resign[0]); await advance(200);
    assert.strictEqual($g("dlg").open, true); assert.strictEqual($h("dlg").open, false, "the host is not asked");
    click(gp, btn($g("dlg-btns"), "Resign")); await advance(400);
    assert(/wins/.test($h("turn").textContent) && /wins/.test($g("turn").textContent), $h("turn").textContent + " | " + $g("turn").textContent);
  });

  await test("a LAN guest sees the odds and keeps the same turn with the same score", async () => {
    click(hp, $h("new")); await advance(300);
    await startGame(false);
    const state = () => JSON.parse(H.ctx.sessionStorage.getItem("playgloss-session-v3")).g;
    const before = state();
    assert.strictEqual($g("egg-content").textContent, "");
    pick("egg"); click(gp, $g("spin")); await advance(4300);
    assert.strictEqual($g("egg").hidden, false, "the guest sees the egg");
    assert.strictEqual($g("egg-ok").hidden, false, "with a Continue button");
    assert.match($g("egg-content").textContent, /Congratulations!.*Around 1 in 146,751.*You may take a screenshot of this\./);
    assert.strictEqual($h("egg").hidden, true, "the host does not");
    click(gp, $g("egg-ok")); await advance(400);
    assert.strictEqual($g("egg").hidden, true);
    assert.strictEqual($g("egg-content").textContent, "");
    assert.strictEqual($h("egg-content").textContent, "");
    assert.strictEqual($g("spin").disabled, false, "the guest can spin again");
    assert.strictEqual(state().turn, before.turn);
    assert.deepEqual(state().players, before.players);
  });

  await test("a guest who does not answer in time gets time up and the game carries on", async () => {
    pick("easy"); click(gp, $g("spin")); await advance(4300);
    assert.strictEqual($g("q").hidden, false);
    await advance(16000);
    assert(/Time is up/.test($h("msg").textContent), $h("msg").textContent);
    assert.strictEqual($g("q-next").hidden, false);
    click(gp, $g("q-next")); await advance(400);
    assert.strictEqual($h("spin").disabled, false);
  });

  await test("the host's buttons stay off while a guest's draw offer is open", async () => {
    const offer = cards().map((c) => act(c, "draw")).filter((b) => !b.disabled)[0];
    click(hp, offer); await advance(300);
    assert.strictEqual($h("dlg").open, false); assert.strictEqual($g("dlg").open, true);
    assert.strictEqual(cards().every((c) => act(c, "draw").disabled && act(c, "resign").disabled), true, "all host buttons are off while the offer is open");
    click(gp, btn($g("dlg-btns"), "Decline")); await advance(300);
    assert.strictEqual($g("dlg").open, false); assert(/declined/.test($h("msg").textContent));
  });

  console.log("\n" + count + " tests passed");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });