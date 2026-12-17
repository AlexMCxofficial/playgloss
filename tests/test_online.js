const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { registerHooks } = require("node:module");
const Link = require("../web/js/online/link");

async function main() {
  const { createSignalingServer } = await import("../online/server.mjs");
  const id = "a".repeat(32), key = "A".repeat(43);
  const svc = "https://signaling.example.org";
  const baseInvite = "https://play.example.org/quiz-join.html";
  const invite = baseInvite + "?room=" + id + "&server=" + encodeURIComponent(svc) + "#" + key;
  assert.deepEqual(Link.parse(invite), { room: id, server: svc, page: "quiz-join.html", key, url: invite });
  assert.equal(Link.appUrl(Link.parse(invite)), invite.slice(invite.indexOf("quiz-join.html")));
  assert.equal(Link.parse(invite.replace("https%3A", "http%3A")), null);
  assert.equal(Link.parse(invite.replace("?room", "?h=192.168.1.2%3A4000&room")), null);
  assert.equal(Link.signaling("https://user:password@example.org"), "");
  assert.equal(Link.signaling("http://localhost:8787"), "http://localhost:8787");

  const server = createSignalingServer({ stunUrls: [], turnUrls: ["turn:turn.example.org"], turnSecret: "test-secret" });
  const handle = server.listeners("request")[0];
  async function invokeNode(url, method, secret, signal, expected = 200, origin) {
    const req = Object.assign(Readable.from(signal ? [Buffer.from(JSON.stringify({ signal }))] : []),
      { url, method, headers: secret ? { authorization: "Bearer " + secret } : {} });
    if (origin) req.headers.origin = origin;
    const headers = new Map();
    let status, result;
    const response = {
      setHeader: (name, value) => headers.set(name, value),
      writeHead: code => { status = code; return response; },
      end: body => { result = body === undefined ? null : JSON.parse(body); }
    };
    await handle(req, response);
    assert.equal(status, expected);
    assert.equal(headers.get("Cache-Control"), "no-store");
    assert.equal(headers.get("Access-Control-Allow-Origin"), expected === 403 ? undefined : origin);
    assert.equal(headers.get("Vary"), "Origin");
    return result;
  }
  async function exercise(invoke) {
    const base = "/v1/rooms";
    await invoke(base, "OPTIONS", null, null, 204, "https://playgloss.pages.dev");
    await invoke(base, "OPTIONS", null, null, 204, "tauri://localhost");
    await invoke(base, "POST", null, null, 403, "https://playgloss.pages.dev.example.org");
    await invoke(base, "POST", null, null, 403, "null");
    assert.equal((await invoke("/", "GET")).status, "ok");
    await invoke(base, "OPTIONS", null, null, 204);
    const host = await invoke(base, "POST", null, null, 201);
    const room = base + "/" + host.roomId, path = room + "/" + id;
    assert.equal(host.iceServers[0].urls[0], "turn:turn.example.org");
    assert(host.iceServers[0].credential);
    const guest = await invoke(path, "POST", null, null, 201);
    assert.notEqual(guest.secret, host.secret);
    await invoke(path, "POST", null, null, 409);
    assert.deepEqual(await invoke(room, "GET", host.secret), { offers: [] });
    await invoke(path, "POST", guest.secret, "x".repeat(65536), 413);
    await invoke(path, "POST", guest.secret, "sealed-offer");
    assert.deepEqual(await invoke(room, "GET", host.secret), { offers: [{ id, offer: "sealed-offer" }] });
    await invoke(path, "GET", "unrelated", null, 403);
    await invoke(path, "POST", host.secret, "sealed-answer");
    assert.deepEqual(await invoke(path, "GET", guest.secret), { answer: "sealed-answer" });
    assert.deepEqual(await invoke(room, "GET", host.secret), { offers: [] });
    await invoke(path, "DELETE", guest.secret);
    await invoke(path, "GET", guest.secret, null, 404);
    await invoke(room, "DELETE", host.secret);
    await invoke(path, "POST", null, null, 404);
  }

  const peerPath = (room, index) => room + "/" + index.toString(16).padStart(32, "0");

  async function exerciseClassroom(invoke) {
    const host = await invoke("/v1/rooms", "POST", null, null, 201);
    const room = "/v1/rooms/" + host.roomId;
    const guests = [];
    for (let i = 0; i < 128; i++) {
      const path = peerPath(room, i);
      const guest = await invoke(path, "POST", null, null, 201);
      await invoke(path, "POST", guest.secret, "offer-" + i);
      guests.push({ path, secret: guest.secret });
    }
    const { offers } = await invoke(room, "GET", host.secret);
    assert.equal(offers.length, 128);
    for (const [i, { path, secret }] of guests.entries()) {
      await invoke(path, "POST", host.secret, "answer-" + i);
      assert.deepEqual(await invoke(path, "GET", secret), { answer: "answer-" + i });
    }
    assert.deepEqual(await invoke(room, "GET", host.secret), { offers: [] });
    await invoke(peerPath(room, 128), "POST", null, null, 201);
    await invoke(room, "DELETE", host.secret);
    await invoke(guests[0].path, "GET", guests[0].secret, null, 404);
    await invoke(guests[127].path, "GET", guests[127].secret, null, 404);
  }

  try {
    await exercise(invokeNode);
    await exerciseClassroom(invokeNode);
  } finally { server.close(); }

  const hook = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== "cloudflare:workers") return next(specifier, context);
      const source = "export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }";
      return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(source) };
    }
  });
  let worker, SignalingRoom;
  try { ({ default: worker, SignalingRoom } = await import("../online/worker.mjs")); }
  finally { hook.deregister(); }

  const stores = new Map();
  const env = {
    PLAYGLOSS_STUN_URLS: "",
    PLAYGLOSS_TURN_URLS: "turn:turn.example.org",
    PLAYGLOSS_TURN_SECRET: "test-secret",
    ROOMS: {
      getByName(name) {
        if (!stores.has(name)) {
          const records = new Map();
          const storage = {
            async get(key) { return structuredClone(records.get(key)); },
            async put(key, value) { records.set(key, structuredClone(value)); },
            async list({ prefix }) {
              return new Map(Array.from(records).filter(([key]) => key.startsWith(prefix))
                .map(([key, value]) => [key, structuredClone(value)]));
            },
            async delete(keys) {
              assert([].concat(keys).length <= 128, "Durable Objects limit bulk deletes to 128 keys");
              for (const key of [].concat(keys)) records.delete(key);
            },
            async setAlarm(date) { storage.alarm = date; },
            async transaction(run) { return run(storage); }
          };
          stores.set(name, storage);
        }
        return new SignalingRoom({ storage: stores.get(name) }, env);
      }
    }
  };
  async function invokeWorker(path, method, secret, signal, expected = 200, origin) {
    const headers = secret ? { Authorization: "Bearer " + secret } : {};
    if (origin) headers.Origin = origin;
    const body = signal ? JSON.stringify({ signal }) : undefined;
    const response = await worker.fetch(new Request(svc + path, { method, headers, body }), env);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), expected === 403 ? null : origin || null);
    assert.equal(response.status, expected, method + " " + path);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return expected === 204 ? null : response.json();
  }
  await invokeWorker("/v2/relay", "GET", null, null, 403, "https://example.org");
  await exercise(invokeWorker);
  await exerciseClassroom(invokeWorker);
  const lease = await invokeWorker("/v1/rooms", "POST", null, null, 201);
  const storage = stores.get(lease.roomId);
  const object = env.ROOMS.getByName(lease.roomId);
  const room = "/v1/rooms/" + lease.roomId;
  for (let i = 0; i < 128; i++) await invokeWorker(peerPath(room, i), "POST", null, null, 201);
  assert(storage.alarm > Date.now());
  await object.alarm();
  assert(await storage.get("room"));
  await storage.put("room", { secret: lease.secret, expires: Date.now() - 1 });
  await object.alarm();
  assert.equal(await storage.get("room"), undefined);
  assert.equal((await storage.list({ prefix: "peer:" })).size, 0);
  await invokeWorker(room, "GET", lease.secret, null, 404);

  console.log("ok  internet invites, 128-player Node and Worker signaling, TURN configuration, and expired-room cleanup");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
