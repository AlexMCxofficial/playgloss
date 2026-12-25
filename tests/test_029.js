const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
function load(file, name) {
  return new Function(readFileSync(join(__dirname, "../web/js", file), "utf8") + "\nreturn " + name)();
}
global.PGPower = require("../web/js/core/power");
global.nacl = require("../web/js/vendor/nacl-fast.min.js");
global.Proto = require("../web/js/online/proto");
global.Filter = load("core/filter.js", "Filter");
global.Game = load("core/game.js", "Game");
global.Wheel = load("core/wheel.js", "Wheel");
global.PGAdvanced = require("../web/js/advanced");
global.PGQuiz = require("../web/js/online/quiz");
const Loot = require("../web/js/online/quiz-loot");
const QuizRoom = require("../web/js/online/quiz-room");
const QuizPaced = require("../web/js/online/quiz-paced");
const Session = require("../web/js/online/session");
const question = { prompt: "Pick the feline", format: "choice", points: 20, multiplier: 1, options: ["Cat", "Dog"], correct: [0] };
const teams = [
  { name: "Blue", color: "#336699", players: ["A", "B"] },
  { name: "Red", color: "#993333", players: ["C", "D"] }
];

for (const mode of ["solo", "1v1", "2v2"]) {
  const setup = mode === "solo" ? [{ ...teams[0], players: ["A"] }]
    : mode === "1v1" ? teams.map(team => ({ ...team, players: team.players.slice(0, 1) })) : teams;
  const game = Game.create({ mode, teams: setup, penalty: true });
  assert.equal(Game.answer(game, { points: 8 }, false), -2);
  assert.equal(Game.answer(game, { points: 8 }, false, false), 0);
  assert.equal(Game.answer(game, { points: 8 }, true), 8);
  assert.equal(Session.cleanSnap(game, Filter).players[0].score, 6);
}
assert.deepEqual(Game.penalty({ penalty: true, penaltyPoints: 51 }), { penalty: true, penaltyPoints: 2 });
assert.equal(Game.penalty().penalty, false);

const store = new Map();
global.sessionStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
for (const mode of ["gold", "fish"]) {
  const settings = PGQuiz.defaults(24, mode);
  settings.duration = mode === "gold" ? 150 : 180;
  assert.equal(settings.lateJoin, true);
  assert.equal(settings.powerUps, undefined);
  assert.equal(Loot.total(settings.loot, mode), 10000);
  const legacy = { ...settings, powerUps: true, power: PGPower.clean() };
  const imported = PGQuiz.readFile(PGQuiz.file("quiz-config", legacy), "quiz-config", 24);
  assert.equal(imported.duration, settings.duration);
  assert.equal(imported.powerUps, undefined);
  assert.equal(imported.power, undefined);
  const first = Loot.tables[mode][0][0];
  assert.throws(() => PGQuiz.config({ ...settings, loot: { ...settings.loot, [first]: 0.001 } }, 24), /two decimals/);
  PGQuiz.save(legacy);
}
assert.equal(PGQuiz.load(24, "gold").duration, 150);
assert.equal(PGQuiz.load(24, "fish").duration, 180);
assert.equal(PGQuiz.load(24, "gold").loot.treasure, 0.01);
assert.equal(PGQuiz.load(24, "fish").distractions, false);
assert.equal(PGQuiz.load(24).mode, "kahoot");
assert.equal(PGQuiz.load(24).powerUps, false);
assert.equal(PGQuiz.load(24, "gold").powerUps, undefined);

function roomHarness(mode, overrides = {}, password = "") {
  const settings = { ...PGQuiz.defaults(24, mode), tiers: false, questions: [question], approve: false, ...overrides };
  const Box = mode === "kahoot" ? QuizRoom : QuizPaced;
  const messages = new Map();
  let time = 1000;
  const room = new Box({ settings, power: PGPower.clean(), password, rules: {}, eggRules: { egg: false }, now: () => time, random: () => 0, change() {}, drop() {},
    send(id, text) {
      if (!messages.has(id)) messages.set(id, []);
      messages.get(id).push(text);
    }
  });
  function guest(name, token) {
    const hello = Proto.guestHello(room.key, []);
    room.receive(hello.id, hello.text);
    const inbox = messages.get(hello.id);
    const channel = Proto.guestAnswer(room.key, hello.pair, inbox.shift()).chan;
    const client = {
      id: hello.id,
      join(password) { client.send({ t: "join", name, token, password }); },
      send(message) { room.receive(hello.id, channel.send(message)); },
      read() { return inbox.splice(0).map(text => channel.recv(text)); },
      state() { return client.read().findLast(message => message.t === "state"); }
    };
    return client;
  }
  return { room, guest, advance(ms) { time += ms; } };
}

for (const mode of Object.keys(Loot.modes)) {
  const { room, guest, advance } = roomHarness(mode);
  const a = guest("Mia"), b = guest("Lee"), c = guest("Kim");
  a.join(); b.join(); c.join();
  const token = c.read()[0].token;
  for (let i = 0; i < 4; i++) a.send({ t: "unknown", round: 0 });
  assert(room.peers.has(a.id));
  room.receive(a.id, "bad");
  assert.match(a.read().at(-1).why, /invalid/);
  assert(!room.players.has(a.id));
  for (let i = 0; i < 29; i++) b.send({ t: "answer", round: 0, answer: [0] });
  advance(1000);
  for (let i = 0; i < 3; i++) b.send({ t: "answer", round: 0, answer: [0] });
  assert(room.peers.has(b.id));
  b.send({ t: "answer", round: 0, answer: [0] });
  assert.match(b.read().at(-1).why, /Too many messages/);
  assert.equal(room.players.size, 1);
  room.lost(c.id);
  assert(room.players.get(c.id).away);
  const back = guest("Kim", token);
  back.join();
  room.lost(c.id);
  assert.equal(room.players.get(c.id).peer.id, back.id);
  room.stop();
}

for (const mode of Object.keys(Loot.modes)) {
  assert.equal(PGQuiz.defaults(128, mode).maxPlayers, 30);
  assert.equal(PGQuiz.defaults(24, mode).maxPlayers, 24);
  const settings = PGQuiz.config({ ...PGQuiz.defaults(128, mode), maxPlayers: 128 }, 128);
  assert.throws(() => PGQuiz.config({ ...settings, maxPlayers: 129 }, 128), /Max players/);
  const { room, guest } = roomHarness(mode, { maxPlayers: settings.maxPlayers });
  for (let i = 0; i < 128; i++) {
    const player = guest("Player " + i);
    player.join();
    assert.equal(player.read()[0].t, "joined");
  }
  assert.equal(room.players.size, 128);
  const extra = guest("Another player");
  extra.join();
  assert.match(extra.read()[0].why, /room is full/);
  room.stop();
}

{
  const { room, guest } = roomHarness("kahoot", { penalty: true, penaltyPoints: 50 }, "blue door");
  const a = guest("Mia"), b = guest("Lee");
  a.join(); assert.equal(a.read()[0].t, "password");
  a.join("wrong"); assert.equal(a.read()[0].incorrect, true);
  a.join("blue door");
  const token = a.read()[0].token;
  b.join("blue door"); b.read();
  room.start();
  room.next();
  const late = guest("Pat"); late.join("blue door");
  assert.equal(late.state().phase, "ready");
  late.send({ t: "answer", round: 1, answer: [0] });
  assert.equal(room.answers.size, 0);
  room.setLocked(true);
  const locked = guest("Kim"); locked.join("blue door");
  assert.match(locked.read()[0].why, /locked/);
  const resumed = guest("Mia", token); resumed.join();
  assert.equal(resumed.read().at(-1).phase, "question");
  resumed.send({ t: "answer", round: 1, answer: [1] });
  b.send({ t: "answer", round: 1, answer: [0] });
  assert.equal(room.phase, "reveal");
  assert.equal(resumed.state().score, -50);
  room.stop();
}

{
  const h = roomHarness("gold", { penalty: true, penaltyPoints: 2, duration: 30, powerUps: true });
  const a = h.guest("Ari"); a.join();
  h.room.start();
  const b = h.guest("Bo"); b.join();
  const lateQuestion = b.state();
  assert.equal(lateQuestion.stage, "question");
  assert.equal(lateQuestion.power, undefined);
  assert.equal(h.room.power, null);
  a.send({ t: "answer", round: 1, answer: [1], power: "shield" });
  const wrong = a.state();
  assert.equal(wrong.score, -2);
  assert.equal(wrong.stage, "incorrect");
  assert.equal(wrong.waitMs, 3000);
  assert.deepEqual(wrong.result, { answer: [1], correct: [0] });
  h.advance(2999);
  a.send({ t: "continue", round: 1 });
  a.send({ t: "answer", round: 2, answer: [0] });
  assert.equal(a.state(), undefined);
  h.advance(1);
  a.send({ t: "continue", round: 1 });
  assert.equal(a.state().stage, "question");
  a.send({ t: "answer", round: 2, answer: [0] });
  const chest = a.state();
  assert.equal(chest.stage, "chest");
  assert.equal(chest.chests, undefined);
  const player = h.room.players.get(a.id), other = h.room.players.get(b.id);
  const reward = id => Loot.tables.gold.find(item => item[0] === id);
  function open(id) {
    player.pace.stage = "chest";
    player.pace.chests = [reward(id), reward("nothing"), reward("nothing")];
    a.send({ t: "chest", round: player.pace.attempt, index: 0 });
    return a.state();
  }
  const rewardState = open("gold50");
  assert.equal(rewardState.score, 48);
  assert.equal(rewardState.stage, "gold-result");
  assert.deepEqual(rewardState.chests, ["50 Gold", "Nothing", "Nothing"]);
  assert.equal(rewardState.chosen, 0);
  assert.equal(rewardState.question, undefined);
  a.send({ t: "chest", round: 2, index: 1 });
  assert.equal(a.state(), undefined);
  assert.equal(player.score, 48);
  a.send({ t: "continue", round: 2 });
  const next = a.state();
  assert.equal(next.stage, "question");
  assert.equal(next.round, 3);
  assert.equal(next.feedback, "");
  assert.equal(next.chests, undefined);
  assert.equal(open("double").score, 96);
  assert.equal(open("triple").score, 288);
  assert.equal(open("lose25").score, 216);
  assert.equal(h.room.dragonsGold, 72);
  assert.equal(open("treasure").score, 288);
  assert.equal(h.room.dragonsGold, 0);
  other.score = 100;
  const take = open("take25");
  assert.equal(take.stage, "target");
  assert.deepEqual(take.chests, ["Take 25%", "Nothing", "Nothing"]);
  assert.equal(take.chosen, 0);
  assert.equal(take.targets.length, 1);
  const target = take.targets[0].id;
  assert.notEqual(target, b.id);
  a.send({ t: "target", round: player.pace.attempt, id: player.order });
  assert.equal(player.pace.stage, "target");
  a.send({ t: "target", round: player.pace.attempt, id: target });
  assert.equal(a.state().score, 313);
  assert.equal(other.score, 75);
  assert.equal(open("swap").stage, "target");
  a.send({ t: "target", round: player.pace.attempt, id: target });
  assert.equal(a.state().score, 75);
  assert.equal(other.score, 313);
  h.advance(30000);
  a.send({ t: "answer", round: player.pace.attempt, answer: [0] });
  assert.equal(a.state().phase, "podium");
  h.room.stop();
}

{
  const fishLoot = Object.fromEntries(Object.keys(Loot.defaults("fish")).map(id => [id, id === "frenzy" ? 100 : 0]));
  const h = roomHarness("fish", { loot: fishLoot, lateJoin: false });
  const a = h.guest("Ari"); a.join();
  h.room.start();
  const late = h.guest("Pat"); late.join();
  assert.match(late.read()[0].why, /started/);
  function catchOne(attempt) {
    a.send({ t: "cast", round: attempt });
    assert.equal(a.state().stage, "bite");
    a.send({ t: "reel", round: attempt });
    assert.equal(a.read().length, 0);
    h.advance(1000);
    a.send({ t: "reel", round: attempt });
    assert.equal(a.state().stage, "question");
    a.send({ t: "answer", round: attempt + 1, answer: [0] });
    const result = a.state();
    assert.equal(result.fishId, "frenzy", "catch artwork uses the loot id");
    return result;
  }
  assert.equal(catchOne(0).score, 20);
  assert.equal(catchOne(1).score, 60);
  catchOne(2);
  assert.equal(catchOne(3).lure, "Copper");
  a.send({ t: "cast", round: 4 });
  h.advance(1000);
  a.send({ t: "reel", round: 4 });
  a.send({ t: "answer", round: 5, answer: [1] });
  const missed = a.state();
  assert.equal(missed.stage, "incorrect");
  assert.match(missed.feedback, /fish got away/);
  a.send({ t: "cast", round: 5 });
  assert.equal(a.state(), undefined);
  h.advance(3000);
  a.send({ t: "continue", round: 5 });
  const emptyCast = a.state();
  assert.equal(emptyCast.stage, "cast");
  assert.equal(emptyCast.fishId, undefined, "a missed fish never shows previous catch art");
  h.room.stop();
}

{
  function traditional(lateJoin) {
    const events = [], out = new Map(), key = Proto.newKey();
    const room = new Session.Host({
      Proto, Filter, K: key, password: "harbor", lateJoin,
      send(id, text) { out.get(id).receive(text); }, drop() {}, onEvent(e) { events.push(e); },
      rnd: () => nacl.randomBytes(12)
    });
    room.setSeats([{ name: "Host", open: false }, { name: "Guest", open: true }]);
    room.setPhase("game");
    function join(name, token) {
      const messages = [];
      const client = new Session.Guest({
        Proto, K: key, onEvent(e) { messages.push(e); },
        sendConnect(text, id) { out.set(id, client); room.receive(id, text); },
        send(text) { room.receive(client.hello.id, text); }
      });
      client.join(name, token);
      return { client, messages, id: client.hello.id };
    }
    return { room, events, join };
  }
  const h = traditional(true), guest = h.join("Kim");
  assert.equal(guest.messages.at(-1).t, "password");
  assert(!h.events.some(event => event.t === "request"));
  guest.client.password("bad");
  assert.equal(guest.messages.at(-1).incorrect, true);
  guest.client.password("harbor");
  assert.equal(h.events.at(-1).t, "request");
  h.room.approve(guest.id, 1);
  assert.equal(guest.client.seat, 1);
  h.room.setLocked(true);
  assert.match(h.join("Lee").messages.at(-1).why, /locked/);
  assert.equal(h.join("Kim", guest.client.token).client.seat, 1);
  assert.match(traditional(false).join("Lee").messages.at(-1).why, /started/);
}
console.log("ok  0.2.9 penalties, encrypted passwords, locks, late joins, loot, lures, deadlines and 128 seats in every spectator mode");
{
  const { room, guest, advance } = roomHarness("castle", { castles: [0, 2] });
  assert.throws(() => PGQuiz.config({ ...room.settings, castles: [1, 1] }, 24), /castle/);
  const a = guest("Mia"), b = guest("Lee");
  a.join(); b.join(); room.start();
  assert.equal(a.state().streak, 0);
  function answer(round, value = 0) {
    a.send({ t: "answer", round, answer: [value] });
    return a.state();
  }
  assert.equal(answer(1).streak, 1);
  assert.equal(answer(2, 1).streak, 0);
  advance(3000);
  a.send({ t: "continue", round: 2 });
  for (const round of [5, 8]) {
    answer(round - 2); answer(round - 1);
    assert.equal(answer(round).waitMs, 3000);
    advance(2999);
    a.send({ t: "continue", round });
    assert.equal(a.state(), undefined);
    advance(1);
    a.send({ t: "continue", round });
    assert.equal(a.state().stage, "map");
    a.send({ t: "claim", index: 48, round });
    assert.equal(a.state().stage, "map");
    a.send({ t: "claim", index: round === 5 ? 1 : 2, round });
  }
  assert.equal(room.phase, "podium");
  assert.equal(b.state().map.winner, 0);
  room.stop();
}

{
  const { room, guest } = roomHarness("terminal");
  const a = guest("Mia"), b = guest("Lee");
  a.join(); b.join(); room.start();
  const choices = b.state().choices;
  assert.equal(new Set(choices).size, 3);
  for (const p of [a,b]) p.send({ t: "password", index: 1, round: 0 });
  b.send({ t: "answer", answer: [0], round: 1 });
  b.send({ t: "chest", index: 0, round: 1 });
  assert.equal(b.state().score, 5);
  room.settings.loot = { bit: 0, chip: 0, block: 0, cache: 0, hack: 100 };
  for (const round of [1,2,3]) {
    room.settings.distractions = round < 3;
    a.send({ t: "answer", round, answer: [0] });
    a.send({ t: "chest", round, index: 1 });
    const id = a.state().targets[0].id;
    a.send({ t: "target", round, id });
    const guess = a.state();
    assert.equal(guess.choices.filter(word => word === choices[1]).length, 1);
    const index = guess.choices.findIndex(word => (word === choices[1]) === (round !== 1));
    a.send({ t: "guess", round, index });
    assert.equal(a.state().score, round - 1);
    assert.equal(b.read().some(m => m.t === "pace-distraction"), round === 2);
    a.send({ t: "guess", round, index });
    assert.equal(a.state(), undefined);
    a.send({ t: "continue", round });
  }
  assert.equal(room.players.get(b.id).score, 3);
  room.stop();
}
console.log("ok  Castle streaks and territory, Terminal passwords, transfers and distractions");