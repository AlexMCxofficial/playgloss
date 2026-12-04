// Profile payload bounds, name filtering, and room-wide moderation. Run: node tests/test_profiles.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function load(file, symbol) {
  return new Function(fs.readFileSync(path.join(__dirname, "../web/js", file), "utf8") + "\nreturn " + symbol)();
}

global.PGPower = require("../web/js/core/power");
global.nacl = require("../web/js/vendor/nacl-fast.min.js");
global.Proto = require("../web/js/online/proto");
global.Filter = load("core/filter.js", "Filter");
global.Wheel = load("core/wheel.js", "Wheel");
global.Game = load("core/game.js", "Game");
global.PGAdvanced = require("../web/js/advanced");
global.PGQuiz = require("../web/js/online/quiz");
const Profile = require("../web/js/profile");
const Session = require("../web/js/online/session");
const QuizRoom = require("../web/js/online/quiz-room");

// Valid JPEG thumbnails generated from solid colors.
const jpeg = "data:image/jpeg;base64,";
const avatar = jpeg + "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgACADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAYH/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AgAnGgAAAAAAP/9k=";
const banner = jpeg + "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgAEADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAUG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AigNGhAAAAAAAAAAAAAAP/9k=";
const art = { avatar, banner, shape: "square" };
assert.deepEqual(Profile.sanitize(art), art);
assert.equal(Profile.sanitize({ avatar: banner }), null);
assert.equal(Profile.sanitize({ avatar: avatar + "a".repeat(1400), banner: "data:image/svg+xml;base64,AAAA" }), null);
assert.equal(Profile.sanitize({ banner, shape: "roundish" }).shape, "circle");
assert.deepEqual(Profile.sanitizeQuiz(art), art);

const wideBanner = jpeg +
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/" +
  "2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCACgAUADASIAAhEBAxEB/8QA" +
  "FQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAEG/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/a" +
  "AAwDAQACEQMRAD8AmgGsQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB//9k=";

// Insert an application segment to exercise the LAN limits with valid, near-max previews.
function padJpeg(src, limit) {
  const bytes = Buffer.from(src.slice(jpeg.length), "base64");
  const segment = Buffer.alloc(Math.floor((limit - jpeg.length) / 4) * 3 - bytes.length);
  segment.writeUInt16BE(0xffef);
  segment.writeUInt16BE(segment.length - 2, 2);
  return jpeg + Buffer.concat([bytes.subarray(0, 2), segment, bytes.subarray(2)]).toString("base64");
}
const quizArt = { avatar: padJpeg(avatar, 1400), banner: padJpeg(wideBanner, 4400), shape: "circle" };
assert.equal(Profile.sanitize({ banner: wideBanner }), null);
assert.equal(Profile.sanitizeQuiz({ banner: wideBanner }).banner, wideBanner);
assert.equal(Profile.sanitizeQuiz({ banner: padJpeg(wideBanner, 4410) }), null);
assert.deepEqual(Profile.sanitizeQuiz(quizArt), quizArt);

const terms = ["ไม่อนุญาต", "réservé", "[test]", "Straße", "τέλος", "  不可以  ", " ＲÉSERVÉ "];
const nameFilterOptions = { symbolSwaps: true, ignoreSeparators: true };
const names = Filter.forTerms(terms);
for (const value of ["ทีมไม่อนุญาต", "RÉSERVÉ 7", "[test]x", "STRASSE", "ΤΈΛΟΣ", "不可以123", "s t f u"]) assert(names.bad(value), value);
for (const value of ["reserve", "test", "ทีมสีฟ้า", "テスト"]) assert(!names.bad(value), value);
assert.equal(Filter.custom(terms).length, 6);
const config = { ...PGQuiz.defaults(24), nameFilters: terms.concat("Frick"), nameFilterOptions, rules: {
  extreme: false, time: "normal", levelColors: {}, weights: PGQuiz.tierWeights()
} };
const importedConfig = PGQuiz.readFile(PGQuiz.file("quiz-config", config), "quiz-config", 24);
assert.deepEqual(importedConfig.nameFilters, Filter.custom(terms.concat("Frick")));
assert.deepEqual(importedConfig.nameFilterOptions, Filter.options(nameFilterOptions));

{
  const key = Proto.newKey(), guests = new Map(), requests = [];
  const host = new Session.Host({ K: key, Proto, Filter: Filter.forTerms(importedConfig.nameFilters, importedConfig.nameFilterOptions), profiles: Profile, profile: art,
    send(id, text) { assert(text.length <= 20000); guests.get(id).guest.receive(text); },
    onEvent(e) { if (e.t === "request") requests.push(e); },
    onAction() {}, drop() {}, rnd: () => nacl.randomBytes(12)
  });
  host.setSeats([{ name: "Host" }, { name: "Second", open: true }]);
  function join(id, name, token) {
    const messages = [], guest = new Session.Guest({ K: key, Proto,
      send(text) { assert(text.length <= 8192); host.receive(id, text); },
      onEvent(e) { messages.push(e); }
    });
    const connection = { guest, last: type => messages.findLast(e => e.t === type) };
    guests.set(id, connection);
    guest.join(name, token, art);
    return connection;
  }
  const blocked = join("bad", "ไม่อนุญาต");
  assert.equal(blocked.guest.state, "refused");
  assert.equal(join("bad2", "F.R1ck").guest.state, "refused");
  assert.equal(requests.length, 0);
  const ok = join("guest", "Mina");
  assert.deepEqual(requests[0].profile, art);
  host.hideArt("guest", true);
  host.approve("guest", 1);
  assert.deepEqual(ok.last("profiles").art, [art, null]);
  ok.guest.take(1, "[test]");
  assert.match(ok.last("err").why, /not allowed/);
  assert.equal(host.name(1), "Mina");
  host.hideArt("guest", false);
  assert.deepEqual(ok.last("profiles").art, [art, art]);
  host.setPhase("game");
  host.hideArt("guest", true);
  assert.deepEqual(ok.last("profiles").art, [art, null]);
  const returned = join("resumed", "Mina", ok.guest.token);
  assert.deepEqual(returned.last("profiles").art, [art, null]);
  assert.equal(returned.guest.token, ok.guest.token);
}

{
  const out = new Map();
  const room = new QuizRoom({ settings: { ...config, maxPlayers: 128 }, levels: Wheel.slices.slice(0, 8), rules: config.rules, profiles: Profile,
    change() {}, drop() {}, send(id, text) {
      assert(text.length <= 24 * 1024);
      if (!out.has(id)) out.set(id, []);
      out.get(id).push(text);
    }
  });
  function join(name, token) {
    const hello = Proto.guestHello(room.key, []);
    room.receive(hello.id, hello.text);
    const channel = Proto.guestAnswer(room.key, hello.pair, out.get(hello.id).shift()).chan;
    const request = channel.send({ t: "join", name, token, profile: quizArt });
    assert(request.length <= 8192);
    room.receive(hello.id, request);
    return { id: hello.id, read: () => out.get(hello.id).splice(0).map(text => channel.recv(text)) };
  }
  assert.match(join("ＲÉSERVÉ").read()[0].why, /suitable name/);
  assert.match(join("F.R1ck").read()[0].why, /suitable name/);
  // Fill the room with differently named players whose preview shows in the roster.
  for (let i = 1; i < 128; i++) {
    const name = "Player " + i;
    room.players.set(name, { id: name, name, profile: quizArt, score: 0 });
  }
  const guest = join("Mina");
  assert.equal(guest.read()[0].t, "waiting");
  assert.deepEqual(room.pending.get(guest.id).profile, quizArt);
  room.approve(guest.id, true);
  const joined = guest.read();
  assert.equal(joined[0].t, "joined");
  assert.equal(joined.find(e => e.t === "state").names.length, 128);
  assert.equal(joined.filter(e => e.t === "profiles").length, 43);
  assert.equal(joined.filter(e => e.t === "profiles").flatMap(e => e.art).length, 127);
  assert.deepEqual(joined.find(e => e.t === "profiles").art[0], ["Player 1", quizArt]);
  const player = room.players.get(guest.id);
  assert.equal(room.art(player.name), null);
  room.broadcast();
  assert.deepEqual(guest.read().map(e => e.t), ["state"]);
  const prior = room.players.get("Player 1");
  room.remove(prior);
  room.players.set("Replaced", { id: "Replaced", name: "Replaced", profile: art });
  room.broadcast();
  const update = guest.read();
  assert.deepEqual(update[0].removed, ["Player 1"]);
  assert.deepEqual(update[1].art, [["Replaced", art]]);
  room.phase = "leaderboard";
  room.leaders = { rows: [{ name: player.name, rank: 1 }], highest: null };
  room.hideArt(player, false);
  assert.deepEqual(guest.read()[0].art, [[player.name, quizArt]]);
  room.phase = "podium";
  room.hideArt(player, true);
  assert.deepEqual(guest.read()[0].art, [[player.name, null]]);
  const resumed = join(player.name, joined[0].token);
  assert.equal(resumed.read().some(e => e.t === "profiles"), false);
  room.stop();
}
console.log("ok  profile bounds, multilingual custom filters, room moderation, reconnection and 128-player transfer");
