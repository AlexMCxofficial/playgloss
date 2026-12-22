"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { once, EventEmitter } = require("node:events");
global.nacl = require("../web/js/vendor/nacl-fast.min.js");
const Proto = require("../web/js/online/proto.js");

async function checkModes(api) {
  global.Proto = Proto;
  global.Filter = vm.runInNewContext(fs.readFileSync("web/js/core/filter.js", "utf8") + "\nFilter");
  global.PGPower = require("../web/js/core/power");
  global.Wheel = vm.runInNewContext(fs.readFileSync("web/js/core/wheel.js", "utf8") + "\nWheel", { PGPower });
  global.PGQuiz = require("../web/js/online/quiz");
  const Session = require("../web/js/online/session");
  const server = api.defaultEndpoint;
  for (const mode of ["traditional", "kahoot", "team", "gold", "fish"]) {
    const traditional = mode === "traditional", events = new EventEmitter();
    let host, guest;
    const wire = { send: (id, text) => host.send(id, text), drop: id => host.drop(id) };
    const settings = PGQuiz.defaults(12, mode === "team" ? "kahoot" : mode);
    if (mode === "team") settings.teams = PGQuiz.teams(2);
    const Room = require(["gold", "fish"].includes(mode) ? "../web/js/online/quiz-paced" : "../web/js/online/quiz-room");
    const game = traditional ? new Session.Host({ ...wire, Proto, Filter, K: Proto.newKey(), rnd: () => nacl.randomBytes(12),
      onEvent: e => { if (e.t === "request") events.emit("approve", e.id); } })
      : new Room({ ...wire, settings, rules: {}, change() {} });
    if (traditional) game.setSeats([{ name: "Host" }, { name: "Player", open: true }]);
    const key = traditional ? game.o.K : game.key;
    host = await api.host({ server, key, limit: 12, page: traditional ? "join.html" : "quiz-join.html",
      receive: (id, text) => game.receive(id, text) });
    const room = new URL(host.invite).searchParams.get("room");
    if (traditional) {
      const client = new Session.Guest({ Proto, Filter, K: key,
        sendConnect: (data, id) => guest.connect(id, data), send: data => guest.send(data),
        onEvent: e => events.emit(e.t, e) });
      guest = api.guest({ room, server }, key, data => client.receive(data), () => {});
      const approval = once(events, "approve"), lobby = once(events, "lobby");
      client.join("Mia");
      game.approve((await approval)[0], -1);
      await lobby;
      const seated = once(events, "seated");
      client.take(1, "Mia");
      assert.equal((await seated)[0].seat, 1);
    } else {
      const hello = Proto.guestHello(key, []);
      let channel;
      guest = api.guest({ room, server }, key, text => {
        if (!channel) {
          channel = Proto.guestAnswer(key, hello.pair, text).chan;
          guest.send(channel.send({ t: "join", name: "Mia" }));
        } else {
          const msg = channel.recv(text);
          events.emit(msg.t, msg);
        }
      }, () => {});
      const waiting = once(events, "waiting"), state = once(events, "state");
      await guest.connect(hello.id, hello.text);
      await waiting;
      game.approve([...game.pending.keys()][0]);
      const [snapshot] = await state;
      assert.equal(snapshot.mode, settings.mode);
      assert.equal(!!snapshot.team, mode === "team");
      assert.deepEqual(snapshot.names, ["Mia"]);
      const delivered = once(events, "chat");
      await guest.send(channel.send({ t: "chat", text: "Hi from " + mode }));
      assert.equal((await delivered)[0].item.text, "Hi from " + mode);
      game.stop();
    }
    guest.close();
    host.stop();
    console.log("ok  relay lobby and approval", mode);
  }
}

async function test() {
  const { forward, disconnect, upgrade } = await import("../online/relay.mjs");
  const rooms = new Map(), urls = [], frames = [];
  let failed = false, rtc = 0;
  class Socket {
    constructor(url) {
      urls.push(url);
      const room = new URL(url).pathname.split("/")[3];
      if (failed || (room && !rooms.has(room))) {
        queueMicrotask(() => this.onerror());
        return;
      }
      const id = room || Proto.hexId();
      if (!room) {
        const peers = new Map();
        rooms.set(id, {
          peers, getTags: ws => [ws.tag],
          getWebSockets: tag => [...peers.values()].filter(ws => !tag || tag === ws.tag)
        });
      }
      this.ctx = rooms.get(id);
      this.ws = { tag: room ? Proto.hexId() : "host", readyState: 1,
        send: data => queueMicrotask(() => this.onmessage({ data })),
        close: () => this.close() };
      this.ctx.peers.set(this.ws.tag, this.ws);
      this.bufferedAmount = 0;
      this.readyState = 1;
      this.ws.send("ready:" + id);
    }
    send(data) {
      frames.push(data);
      forward(this.ctx, this.ws, data);
    }
    close() {
      if (!this.ws || this.readyState === 3) return;
      this.ws.readyState = this.readyState = 3;
      this.ctx.peers.delete(this.ws.tag);
      disconnect(this.ctx, this.ws);
      queueMicrotask(() => this.onclose());
    }
  }
  let destination;
  await upgrade(new Request("https://example.org/v2/relay", { headers: {
    Upgrade: "websocket", "CF-Connecting-IP": "192.0.2.1", Cookie: "secret", "X-Forwarded-For": "192.0.2.1"
  }}), { ROOMS: { getByName: () => ({ fetch: (...args) => { destination = args; } }) } }, () => "a".repeat(32));
  assert.deepEqual(destination, ["https://room.internal/host/" + "a".repeat(32), { headers: { Upgrade: "websocket" } }]);

  const base = process.env.PLAYGLOSS_TEST_RELAY;
  const ctx = { URL, URLSearchParams, window: {}, location: { href: "https://play.example/" },
    Proto, setTimeout, clearTimeout, RTCPeerConnection: class { constructor() { rtc++; } },
    WebSocket: base ? class extends WebSocket {
      constructor(url) {
        urls.push(url);
        super(base + new URL(url).pathname, { headers: { Origin: "https://playgloss.pages.dev" } });
      }
      send(data) { frames.push(data); super.send(data); }
    } : Socket };
  vm.runInNewContext(fs.readFileSync("web/js/online/rtc.js", "utf8"), ctx);
  const api = ctx.PGInternet, server = api.defaultEndpoint, key = Proto.newKey();
  const events = new EventEmitter(), other = [];
  const host = await api.host({ server, key, page: "join.html", limit: 12,
    receive: (...args) => events.emit("host", ...args), lost: id => events.emit("lost", id) });
  const second = await api.host({ server, key, page: "quiz-join.html", limit: 128,
    receive: (...args) => other.push(args) });
  const room = new URL(host.invite).searchParams.get("room");
  assert.equal(new URL(host.invite).hash, "#" + Proto.b64e(key));
  assert.notEqual(new URL(second.invite).searchParams.get("room"), room);
  const guest = api.guest({ room, server }, key, text => events.emit("guest", text), msg => events.emit("closed", msg));
  let previous;
  for (let i = 0; i < 2; i++) {
    const hello = Proto.guestHello(key, ["PrivateName"]);
    const incoming = once(events, "host");
    await guest.connect(hello.id, hello.text);
    const [id, sealed] = await incoming;
    assert.notEqual(previous, id);
    previous = id;
    assert.equal(sealed, hello.text);
    const answer = Proto.hostAccept(key, Proto.hostReadHello(key, sealed));
    const reply = once(events, "guest");
    host.send(id, answer.text);
    const client = Proto.guestAnswer(key, hello.pair, (await reply)[0]);
    const next = once(events, "host");
    await guest.send(client.chan.send({ t: "privateMove" }));
    assert.equal(answer.chan.recv((await next)[1]).t, "privateMove");
    const snap = once(events, "guest");
    host.send(id, answer.chan.send({ t: "privateState" }));
    assert.equal(client.chan.recv((await snap)[0]).t, "privateState");
    if (!i) {
      const lost = once(events, "lost");
      guest.close();
      assert.equal((await lost)[0], id);
    }
  }
  assert.equal(other.length, 0);
  assert.equal(second.status().length, 0);
  assert(!urls.concat(frames).some(x => x.includes(Proto.b64e(key)) || /PrivateName|privateMove|privateState/.test(x)));
  const closed = once(events, "closed");
  host.stop();
  assert.match((await closed)[0], /relay is unavailable/);
  second.stop();
  await checkModes(api);
  ctx.window.__TAURI__ = {};
  const privateServer = "wss://player.tailnet.ts.net";
  const privateHost = await api.host({ server: privateServer, key, page: "join.html", limit: 12,
    receive: (...args) => events.emit("privateHost", ...args) });
  const privateInvite = new URL(privateHost.invite);
  assert.equal(privateInvite.origin, "https://playgloss.pages.dev");
  assert.equal(privateInvite.searchParams.get("server"), privateServer);
  const privateGuest = api.guest({ room: privateInvite.searchParams.get("room"), server: privateServer }, key, () => {}, () => {});
  const privateHello = Proto.guestHello(key, []);
  const privateIncoming = once(events, "privateHost");
  await privateGuest.connect(privateHello.id, privateHello.text);
  assert.equal((await privateIncoming)[1], privateHello.text);
  assert(urls.includes(privateServer + "/v2/relay"));
  privateGuest.close();
  privateHost.stop();
  failed = true;
  ctx.WebSocket = Socket;
  await assert.rejects(api.host({ server }), /quota/);
  await assert.rejects(guest.connect("id", "hello"), /quota/);
  assert.equal(rtc, 0);
  console.log("ok  encrypted relay, IP header removal, isolation, rejoin, closure and quota failure without WebRTC");
}
const timeout = setTimeout(() => { throw Error("Relay timeout"); }, 60000);
test().then(() => clearTimeout(timeout)).catch(err => { console.error(err); process.exit(1); });