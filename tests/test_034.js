const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = path => fs.readFileSync("web/" + path, "utf8");
const load = (name, context) => vm.runInNewContext(read("js/" + name + ".js"), context);
const events = {}, prefs = new Map(), root = { style: { setProperty() {}, removeProperty() {} }, setAttribute() {} };
const context = {
  document: {
    documentElement: root, addEventListener(k, f) { events[k] = f; },
    getElementById: () => ({ setAttribute() {}, addEventListener() {} }), querySelector: () => null
  },
  window: { matchMedia: () => ({ addEventListener() {} }), addEventListener() {} },
  localStorage: { getItem: k => prefs.get(k) ?? null, setItem: (k, v) => prefs.set(k, String(v)), removeItem: k => prefs.delete(k) }
};
load("docsprefs", context);
const docs = context.PGDocs;
assert(docs.fields.every(docs.show));
for (const field of docs.fields) docs.setShow(field, false);
load("docsprefs", context);
assert(!docs.fields.some(context.PGDocs.show));
assert(context.PGDocs.open());
load("theme", context);
context.PGTheme.set({ glass: "tinted", tint: "#32abfe", transparency: 200, reduce: true });
load("theme", context);
const theme = context.PGTheme;
assert(theme.reduced());
context.clearTimeout = clearTimeout;
load("core/power", context);
load("core/wheel", context);
for (const quiz of [true, false]) assert.equal(context.Wheel.spin({ style: {} }, 2, 8, quiz), 0);
assert.equal(theme.get().glass, "tinted");
assert.equal(theme.get().tint, "#32abfe");
assert.equal(theme.get().transparency, 99);
events.DOMContentLoaded();
const clicks = [];
const input = { matches: () => true, closest: () => ({ querySelector: s => ({ click: () => clicks.push(s) }) }) };
function key(key, extra) {
  let prevented = false;
  events.keydown({ key, target: input, ctrlKey: true, preventDefault() { prevented = true; }, ...extra });
  return prevented;
}
for (const k of "biu") assert(key(k));
key("b", { repeat: true });
assert(!key("i", { altKey: true }));
assert(!key("u", { target: { matches: () => false } }));
assert.deepEqual(clicks, [".fmt.b", ".fmt.i", ".fmt.u"]);
assert(key("e"));
assert.equal(theme.get().scheme, "extreme");
assert(key("E", { ctrlKey: false, metaKey: true }));
assert.equal(theme.get().scheme, "playgloss");
for (const file of ["index", "settings", "docs", "join", "play"]) {
  assert(read(file + ".html").includes("PlayGloss has no ads, accounts or analytics."));
}

async function privacy() {
  const { openRoom } = await import("../online/signaling.mjs");
  const options = { turnSecret: "secret", turnUrls: [" turns:relay.example:443 ", "stun:other.example"] };
  const servers = openRoom("test", options, Date.now()).response.data.iceServers;
  assert.deepEqual(servers.map(s => s.urls), [["turns:relay.example:443"]]);
  const routes = [], warnings = [];
  let decision = "", rememberConsent = true, prompts = 0, deletes = 0, iceServers = [];
  const consents = new Map();
  class Peer {
    constructor(config) { this.config = config; routes.push(config); }
    getConfiguration() { return this.config; }
    createDataChannel() { throw new Error("stop after configuration"); }
    close() {}
  }
  const rtc = {
    AbortController, RTCPeerConnection: Peer, setTimeout, clearTimeout, URL, URLSearchParams,
    localStorage: { getItem: key => consents.get(key), setItem: (key, value) => consents.set(key, value) },
    location: { href: "https://play.example/" }, window: {}, Proto: { b64e: () => "key" },
    fetch: async (_, request) => {
      if (request.method === "DELETE") deletes++;
      return { ok: true, json: async () => ({ iceServers, roomId: "test", secret: "secret" }) };
    },
    document: { body: { append() {} }, createElement: () => ({
      setAttribute() {},
      querySelector() {
        let pressed = "false";
        return this.remember = { getAttribute: () => pressed, setAttribute: (_, value) => pressed = String(value) };
      },
      showModal() {
        warnings.push(this.innerHTML);
        prompts++;
        if (rememberConsent) this.remember.onclick();
        this.returnValue = decision;
        queueMicrotask(() => this.onclose());
      },
      remove() {}
    }) }
  };
  load("online/rtc", rtc);
  const guest = rtc.PGInternet.guest({ server: "https://signal.example", room: "test" });
  const host = () => rtc.PGInternet.host({ server: "https://signal.example", page: "join.html" });
  await assert.rejects(host(), /cancelled/);
  iceServers = [{ urls: "stun:example.org" }];
  await assert.rejects(guest.connect("one"), /cancelled/);
  assert.match(warnings[0], /share the invite.*public IP address before you approve/);
  assert.match(warnings[1], /host could see your public IP address before approving/);
  assert(warnings.slice(0, 2).every(warning => /autofocus>Cancel/.test(warning)));
  assert.equal(routes.length, 0);
  assert.equal(deletes, 2);
  assert.equal(consents.size, 0);
  decision = "direct";
  await assert.rejects(guest.connect("two"), /stop after/);
  assert.equal(routes[0].iceTransportPolicy, "all");
  assert.match(warnings[2], /Do not show this again/);
  assert.equal(consents.size, 1);
  await assert.rejects(guest.connect("remembered"), /stop after/);
  assert.equal(prompts, 3);
  decision = "";
  await assert.rejects(host(), /cancelled/);
  const otherGuest = rtc.PGInternet.guest({ server: "https://other.example", room: "test" });
  await assert.rejects(otherGuest.connect("other"), /cancelled/);
  assert.equal(prompts, 5);
  assert.equal(consents.size, 1);
  iceServers.push(...servers);
  await assert.rejects(guest.connect("three"), /stop after/);
  assert.equal(routes[2].iceTransportPolicy, "relay");
  assert.equal(routes[2].iceServers.length, 1);
  assert.equal(routes[2].iceServers[0].urls[0], "turns:relay.example:443");
  assert.equal(prompts, 5);
  await (await host()).stop();
  assert.equal(prompts, 5);
}
privacy().then(() => console.log("ok  relay policy, direct consent, keyboard shortcuts, settings and privacy text"));
