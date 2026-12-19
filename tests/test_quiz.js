const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
function load(file, name) {
  return new Function(fs.readFileSync(path.join(__dirname, "../web/js", file), "utf8") + "\nreturn " + name)();
}
global.PGPower = require("../web/js/core/power");
global.nacl = require("../web/js/vendor/nacl-fast.min.js");
global.Proto = require("../web/js/online/proto");
global.Filter = load("core/filter.js", "Filter");
global.PGQuiz = require("../web/js/online/quiz");
const Room = require("../web/js/online/quiz-room");
const Link = require("../web/js/online/link");
global.Game = load("core/game.js", "Game");
global.Wheel = load("core/wheel.js", "Wheel");
global.PGAdvanced = require("../web/js/advanced");
const levels = Wheel.slices.slice(0, 8);
global.pako = require("../web/js/vendor/pako_inflate.min");
const words = load("words.js", "Words");
const defaults = PGQuiz.defaults(128);
const weights = Object.fromEntries(levels.map((lv, i) => [lv.id, i === 2 ? 100 : 0]));
const base = { prompt: "Capital of France?", format: "choice", points: 100, multiplier: 2,
  options: ["Paris", "Berlin", "Warsaw"], correct: [0] };
const tick = { ...base, prompt: "Pick the prime numbers", format: "tick", options: ["2", "4", "7"], correct: [0, 2] };
const pairs = { ...base, prompt: "Match the numbers", format: "pairs",
  pairs: [["One", "1"], ["Two", "2"], ["Three", "3"]], multiplier: 3 };

assert.equal(defaults.approve, true);
assert.equal(defaults.tiers, true);
assert.equal(defaults.previewSeconds, 10);
assert.equal(defaults.podium, true);
assert.equal(defaults.timed, false);
assert.equal(defaults.partial, true);
assert.equal(PGQuiz.config({ ...defaults, partial: undefined }, 128).partial, true);
assert.equal(PGQuiz.config({ ...defaults, partial: false }, 128).partial, false);

const custom = { ...defaults, tiers: false, maxPlayers: 2, questions: [base, tick, pairs] };
const ruleSet = { extreme: false, time: "normal", levelColors: {}, weights: PGQuiz.tierWeights() };
assert.equal(Object.values(ruleSet.weights).reduce((sum, n) => sum + Math.round(n * 100), 0), 10000);
const exported = PGQuiz.file("quiz-config", { ...custom, rules: ruleSet });
assert.deepEqual(PGQuiz.readFile(exported, "quiz-config", 128).questions.map(q => q.format), ["choice", "tick", "pairs"]);
assert.throws(() => PGQuiz.readFile(exported, "quiz-config", 1), /Max players/);
const presets = load("market-presets.js", "PGMarketQuizPresets");
assert.deepEqual(presets.map(preset => preset.config.data.mode), ["kahoot", "gold", "fish"]);
for (const { config } of presets) {
  const mode = config.data.mode;
  assert.equal(PGQuiz.readConfig(config, mode, 128).maxPlayers, 128);
  assert.equal(PGQuiz.readConfig(config, mode, 24, true).maxPlayers, 24);
  for (const otherMode of ["kahoot", "gold", "fish"].filter(value => value !== mode)) {
    assert.throws(() => PGQuiz.readConfig(config, otherMode, 128), /Choose a configuration for/);
  }
}
const maxSet = Array.from({ length: 1000 }, () => pairs);
assert.equal(PGQuiz.readFile(PGQuiz.file("quiz-questions", maxSet), "quiz-questions", 2).length, 1000);
assert.throws(() => PGQuiz.readFile(PGQuiz.file("quiz-questions", []), "quiz-questions"), /Question count/);
assert.throws(() => PGQuiz.readFile(PGQuiz.file("quiz-questions", [...maxSet, base]), "quiz-questions"), /Question count/);
assert.throws(() => PGQuiz.question({ ...base, correct: [1, 2] }), /Correct answer count/);
assert.throws(() => PGQuiz.question({ ...tick, correct: [2, 2] }), /once/);
assert.throws(() => PGQuiz.question({ ...pairs, pairs: [["A", "0"], ["B", "0"]] }), /distinct/);
assert.throws(() => PGQuiz.question({ ...base, format: ["choice"] }), /format/);
assert.deepEqual(PGQuiz.grade(PGQuiz.customQuestion(base, Math.random), [0], true, 10000, 20000), { correct: true, points: 150 });
assert.deepEqual(PGQuiz.grade(PGQuiz.customQuestion(tick, Math.random), [2, 0], false, 0, 20000), { correct: true, points: 200 });
const match = PGQuiz.customQuestion(pairs, () => 0);
assert.deepEqual(match.correct.map(i => match.options[i]), ["1", "2", "3"]);
assert.equal(PGQuiz.validAnswer(match, [1, 1, 0]), false);
assert.equal(PGQuiz.grade(match, match.correct.slice().reverse(), false, 0, 20000).correct, false);
const tickQuestion = PGQuiz.customQuestion(tick, Math.random);
assert.deepEqual(PGQuiz.grade(tickQuestion, [0], false, 0, 20000, true), { correct: false, points: 100 });
assert.deepEqual(PGQuiz.grade(tickQuestion, [0], true, 10000, 20000, true), { correct: false, points: 75 });
assert.deepEqual(PGQuiz.grade(tickQuestion, [0, 1], false, 0, 20000, true), { correct: false, points: 0 });
assert.deepEqual(PGQuiz.grade(tickQuestion, [0], false, 0, 20000, false), { correct: false, points: 0 });
const partlyMatched = match.correct.slice();
partlyMatched[0] = match.correct[1];
assert.equal(PGQuiz.grade(match, partlyMatched, false, 0, 20000, true).points, 200);
assert.equal(PGQuiz.grade(match, partlyMatched, false, 0, 20000, false).points, 0);

const link = Link.parse("http://192.168.1.23:40000/quiz-join.html#" + "A".repeat(43));
assert.equal(link.page, "quiz-join.html");
assert.equal(Link.appUrl(link), "quiz-join.html?h=192.168.1.23%3A40000#" + "A".repeat(43));

for (const format of Object.keys(PGQuiz.FORMATS)) {
  const ids = Array.from({ length: 128 }, (_, i) => i);
  const set = PGQuiz.assignWords(ids, words, levels[2], { ...defaults, format }, false, Math.random);
  assert.equal(set.size, 128);
  assert.equal(new Set([...set.values()].map(q => q.left ? q.left.join(",") : q.prompt)).size, 128);
  for (const q of set.values()) {
    assert.equal(q.options.length, 4);
    assert.equal(q.points, levels[2].points);
    assert(!Object.hasOwn(PGQuiz.publicQuestion(q, false), "correct"));
    assert(!Object.hasOwn(PGQuiz.publicQuestion(q, true), "options"));
  }
}

const rankingPlayers = Array.from({ length: 6 }, (_, i) => ({
  id: i, name: "Player " + i, score: 60 - i, streak: i < 2 ? 3 : 0, order: i
}));
const ranking = PGQuiz.standings(rankingPlayers, new Map([[0, 2], [1, 1]]), true, () => 0.75);
assert.equal(ranking.rows.length, 5);
assert.equal(ranking.rows[0].move, 1);
assert.equal(ranking.rows[1].move, -1);
assert.equal(ranking.highest.name, "Player 1");
assert.equal(PGQuiz.standings(rankingPlayers, new Map(), false, () => 0).highest, null);
console.log("ok  configuration, 1,000-question import, formats, scoring, links and 128 distinct questions per tier");

function harness(settings, eggRules, random = () => 0.4, power) {
  const out = new Map(), dropped = new Set();
  let time = 1000;
  const room = new Room({ settings, levels, words, rules: { extreme: false, weights }, eggRules, random, power,
    now: () => time, seconds: () => 20, spinMs: 1, change: () => {},
    send(id, value) {
      if (!out.has(id)) out.set(id, []);
      out.get(id).push(value);
    },
    drop(id) { dropped.add(id); }
  });
  function join(name, token, fmt) {
    const guest = Proto.guestHello(room.key, []);
    const sendRaw = (text) => room.receive(guest.id, text);
    sendRaw(guest.text);
    const channel = Proto.guestAnswer(room.key, guest.pair, out.get(guest.id).shift()).chan;
    const send = (msg) => sendRaw(channel.send(msg));
    const read = () => out.get(guest.id).splice(0).map(t => channel.recv(t));
    send({ t: "join", name, token, fmt });
    return { id: guest.id, send, read };
  }
  return { room, join, dropped, advance(ms) { time += ms; } };
}

assert.equal(defaults.powerUps, false);
const teamSetup = { ...custom, rules: ruleSet, approve: false, maxPlayers: 8, teams: PGQuiz.teams(2), questions: [base] };
teamSetup.teams[0] = { name: "Oranges", color: "#ffaa00", fmt: "biu" };
assert.deepEqual(PGQuiz.readFile(PGQuiz.file("quiz-config", teamSetup), "quiz-config", 128).teams, teamSetup.teams);
assert.equal(PGQuiz.config({ ...teamSetup, maxPlayers: 128, teams: PGQuiz.teams(64) }, 128).teams.length, 64);
for (const count of [1, 65]) assert.throws(() => PGQuiz.config({ ...teamSetup, maxPlayers: 128, teams: PGQuiz.teams(count) }, 128));
assert.throws(() => PGQuiz.config({ ...teamSetup, maxPlayers: 7 }, 128), /even/);
assert.throws(() => PGQuiz.config({ ...teamSetup, teams: Array(2).fill(teamSetup.teams[0]) }, 128), /unique/);
const teamMatch = harness(teamSetup);
const guests = Array.from({ length: 8 }, (_, i) => teamMatch.join("Guest " + i));
const [welcome, assigned] = guests[0].read();
assert.deepEqual(assigned.team, teamSetup.teams[0]);
guests[0] = teamMatch.join("Guest 0", welcome.token);
const rejoined = guests[0].read().at(-1);
assert.deepEqual(rejoined.team, assigned.team);
assert.deepEqual(rejoined.teammates, [true, false, true, false, true, false, true, false]);
assert.deepEqual(Array.from(teamMatch.room.players.values(), p => p.team), [0, 1, 0, 1, 0, 1, 0, 1]);
teamMatch.room.start();
teamMatch.room.next();
guests.forEach((guest, i) => guest.send({ t: "answer", round: 1, answer: [i % 2] }));
const result = guests[0].read().at(-1);
assert.equal(result.teamScore, 800);
assert.equal(result.score, 200);
teamMatch.room.next();
const board = guests[0].read().at(-1);
assert.equal(board.rows.length, 2);
assert.equal(board.rows[0].score, 800);
assert.equal(board.rows[0].fmt, "biu");
assert.equal(board.rows[0].color, "#ffaa00");
assert.deepEqual(board.rows[0].contributors.map(p => [p.name, p.score]), [["Guest 0", 200], ["Guest 2", 200], ["Guest 4", 200]]);
teamMatch.room.next();
assert.deepEqual(guests[0].read().at(-1).rows, board.rows);
teamMatch.room.stop();

const h = harness(custom);
const a = h.join("Alice", null, "biu"), b = h.join("Bob", null, "invalid");
assert.equal(a.read()[0].t, "waiting");
assert.equal(b.read()[0].t, "waiting");
const refused = h.join("Casey");
assert.match(refused.read()[0].why, /full/);
h.room.approve(a.id);
h.room.approve(b.id);
const [joined, lobby] = a.read();
assert.equal(joined.t, "joined");
assert.deepEqual(lobby.nameFormats, ["biu"]);
assert.deepEqual(b.read().at(-1).nameFormats, ["biu", ""]);
const resumed = h.join("Alice", joined.token);
assert.equal(resumed.read()[0].token, joined.token);
assert.match(a.read()[0].why, /rejoined/);
assert(h.dropped.has(a.id));
h.room.start();
for (let round = 1; round <= 3; round++) {
  h.room.next();
  assert.equal(h.room.phase, "question");
  assert.equal(h.room.round, round);
  const state = resumed.read().at(-1);
  assert.equal(state.question.prompt, custom.questions[round - 1].prompt);
  assert(!Object.hasOwn(state.question, "correct"));
  const correct = h.room.questions.get(a.id).correct;
  resumed.send({ t: "answer", round: round + 1, answer: correct });
  assert.equal(h.room.answers.size, 0);
  resumed.send({ t: "answer", round, answer: correct });
  resumed.send({ t: "answer", round, answer: correct });
  assert.equal(h.room.answers.size, 1);
  assert.equal(resumed.read()[0].t, "recorded");
  b.send({ t: "answer", round, answer: round === 1 ? [1] : correct });
  const reveal = resumed.read().at(-1);
  assert.equal(reveal.phase, "reveal");
  assert.equal(h.room.leaders.rows.find(row => row.name === "Alice").fmt, "biu");
  assert.equal(h.room.leaders.rows.find(row => row.name === "Bob").fmt, undefined);
  assert.equal(reveal.result.ok, true);
  assert.deepEqual(reveal.result.correct, correct);
  assert.equal(reveal.distribution.assigned, 2);
  assert.equal(reveal.distribution.summary.correct, round === 1 ? 1 : 2);
  if (round === 3) assert(reveal.distribution.matches.every((row, i) => row[correct[i]] === 2));
  h.room.next();
  const leaders = resumed.read().at(-1);
  assert.equal(leaders.phase, "leaderboard");
  if (round === 3) {
    assert.equal(leaders.rows[0].score, 700);
    assert.equal(leaders.rows[0].streak, 3);
    assert.equal(leaders.highest.name, "Alice");
  }
}
h.room.next();
assert.equal(resumed.read().at(-1).phase, "podium");
h.room.stop();
assert.match(resumed.read().at(-1).why, /closed/);
console.log("ok  encrypted admission, capacity, resume, fixed order, reveal, leaderboard, streak and podium");

const u = harness({ ...defaults, approve: false, rounds: 1, preview: true, leaderboard: false, podium: false });
const p = u.join("Lee"), q = u.join("Sam");
u.room.remove(u.room.players.get(q.id));
assert.match(q.read().at(-1).why, /removed/);
const third = u.join("Ari");
u.room.start();
u.room.next();
assert.equal(u.room.phase, "spinning");
assert.equal(u.room.level.id, "normal");
u.room.preview();
assert.equal(u.room.phase, "preview");
assert.equal(u.room.deadline - u.room.now(), 10000);
const own = p.read().at(-1), other = third.read().at(-1);
assert.notEqual(own.question.prompt, other.question.prompt);
assert(!Object.hasOwn(own.question, "options"));
u.room.openQuestion();
u.advance(20000);
p.send({ t: "answer", round: 1, answer: u.room.questions.get(p.id).correct });
assert.equal(p.read().at(-1).result.answer, null);
u.room.next();
assert.equal(u.room.phase, "finished");
u.room.stop();
console.log("ok  automatic admission, removal, shared tier, timed preview, deadline and optional end screens");

for (const tiers of [true, false]) {
  const test = harness({ ...custom, approve: false, tiers, rounds: 1 }, { eggMultiplier: 1000 }, () => 0.00679);
  const first = test.join("Terry"), second = test.join("Robin");
  assert.equal(first.read().at(-1).eggOdds, undefined);
  test.room.start();
  assert.equal(first.read().at(-1).eggOdds, undefined);
  assert.equal(test.room.surpriseOdds(), null);
  test.room.next();
  if (tiers) {
    const spin = first.read().at(-1);
    assert.equal(spin.level, "?");
    assert.equal(spin.eggOdds, undefined);
    test.room.land();
  }
  const surprise = first.read().at(-1);
  assert.equal(surprise.phase, "egg");
  assert.equal(surprise.eggOdds, 147);
  assert.equal(surprise.score, 0);
  assert.equal(surprise.question, undefined);
  assert.equal(test.room.timer, null);
  assert.equal(second.read().at(-1).eggOdds, 147);
  test.room.continueEgg();
  assert.equal(test.room.surpriseOdds(), null);
  if (tiers) {
    const spin = first.read().at(-1);
    assert.equal(spin.level, undefined);
    assert.equal(spin.eggOdds, undefined);
    test.room.land();
  }
  const question = first.read().at(-1);
  assert.equal(question.phase, "question");
  assert.equal(question.eggOdds, undefined);
  const answer = test.room.questions.get(first.id);
  const wrong = test.room.questions.get(second.id);
  first.send({ t: "answer", round: 1, answer: answer.correct });
  second.send({ t: "answer", round: 1, answer: [(wrong.correct[0] + 1) % wrong.options.length] });
  const reveal = first.read().at(-1);
  assert.equal(reveal.result.points, answer.points);
  assert.equal(reveal.eggOdds, undefined);
  assert.equal(second.read().at(-1).result.points, 0);
  test.room.stop();
}
const disabledEgg = harness(defaults, { egg: false }, () => 0);
assert.equal(disabledEgg.room.eggChance, 0);
assert.equal(disabledEgg.room.eggSlice, null);
const defaultEgg = harness(defaults, {}, () => 0);
assert(defaultEgg.room.eggSlice);
assert.equal(defaultEgg.room.eggChance, Wheel.eggChance({ eggMultiplier: 1 }));
assert.equal(defaultEgg.room.surpriseOdds(), null);
const defaultFirst = defaultEgg.join("Mika"), defaultSecond = defaultEgg.join("Drew");
defaultEgg.room.approve(defaultFirst.id);
defaultEgg.room.approve(defaultSecond.id);
defaultEgg.room.start();
defaultEgg.room.next();
defaultEgg.room.land();
assert.equal(defaultFirst.read().at(-1).eggOdds, 146751);
defaultEgg.room.stop();
console.log("ok  spectator rooms display the odds and resume the round with regular scoring");

for (const partial of [true, false]) {
  const scoring = harness({ ...custom, approve: false, leaderboard: false, questions: [tick], partial });
  const first = scoring.join("Mia"), second = scoring.join("Zoe");
  first.read();
  second.read();
  scoring.room.start();
  scoring.room.next();
  first.read();
  second.read();
  first.send({ t: "answer", round: 1, answer: [0] });
  second.send({ t: "answer", round: 1, answer: [0, 2] });
  const revealed = first.read().at(-1);
  assert.equal(revealed.result.points, partial ? 100 : 0);
  assert.equal(scoring.room.roundSummary().partial, partial ? 1 : 0);
  assert.equal(revealed.distribution.summary.correct, 1);
  assert.equal(scoring.room.players.get(first.id).streak, 0);
  scoring.room.stop();
}
console.log("ok  partial scoring reaches player results and aggregate host statistics");

const powered = harness({ ...custom, powerUps: true, approve: false, leaderboard: false }, { egg: false }, () => 0.95,
  { enabled: ["x2", "x10", "shield", "free-50"], shield: 0.01, colors: { x2: "#123456" } });
const one = powered.join("Alex"), two = powered.join("Jamie");
powered.room.start();
powered.room.next();
const boost = one.read().at(-1);
assert.deepEqual(boost.powerOptions, [{ id: "x2", count: 1 }]);
assert.equal(boost.power.colors.x2, "#123456");
one.send({ t: "answer", round: 1, answer: [0], power: "x2" });
two.send({ t: "answer", round: 1, answer: [0], power: "x10" });
assert.equal(one.read().at(-1).result.points, 400);
assert.equal(two.read().at(-1).result.points, 200);
powered.room.next();
assert.equal(one.read().at(-1).powerOptions.some(option => option.id === "shield"), true);
one.send({ t: "answer", round: 2, answer: [1], power: "shield" });
two.send({ t: "answer", round: 2, answer: [1] });
assert.equal(one.read().at(-1).result.points, 0.02);
assert.equal(two.read().at(-1).result.points, 0);
powered.room.next();
const free = one.read().at(-1);
assert.equal(free.reward, "free-50");
assert.equal(free.score, 450.02);
powered.room.stop();
console.log("ok  encrypted Kahoot-like power-ups, inventory, forged selection, and Free points");

const freeRoom = harness({ ...custom, powerUps: true, approve: false, leaderboard: false }, { egg: false }, () => 0.25,
  { enabled: ["free-6"], colors: { "free-6": "#123456" } });
const guest1 = freeRoom.join("Dana"), guest2 = freeRoom.join("Riley");
freeRoom.room.start();
freeRoom.room.next();
for (const guest of [guest1, guest2]) {
  const state = guest.read().at(-1);
  assert.equal(state.reward, "free-6");
  assert.equal(state.power.colors["free-6"], "#123456");
  assert.deepEqual(state.powerOptions, []);
  assert.equal(state.score, 6);
}
freeRoom.room.stop();
console.log("ok  shared custom Free 6 in a room with all default power-ups removed");
global.Words = words;
const subjectWords = load("subjects.js", "subjectWords");
for (const subject of PGAdvanced.subjects) {
  const bank = subjectWords(subject), seen = new Set();
  assert.equal(PGQuiz.config({ ...defaults, subject }, 128).subject, subject);
  assert.deepEqual(levels.map(l => bank.count(l.id)), [500,300,200,150,100,75,50,25]);
  for (const { id } of levels) {
    for (let k = 0; k < bank.count(id); k++) {
      const w = bank.get(id, false, k);
      assert.equal(w.word, bank.word(id, true, k));
      assert.ok(w.word && w.meaning && w.wrong.every(Boolean));
      assert.equal(new Set([w.meaning, ...w.wrong]).size, 4);
      seen.add(w.word.toLowerCase());
    }
  }
  assert.equal(seen.size, 1400);
  const big = PGQuiz.assignWords(Array.from({length:128}, (_, i) => i), bank, levels[7],
    { format: "pairs", choices: 4 }, false, Math.random);
  assert.equal(big.size, 128);
  for (const q of big.values()) assert.equal(new Set(q.options).size, 4);
}
console.log("ok  four subject banks, tier proportions and large rooms");

{
  const {room, join} = harness({...teamSetup, nameFilters: ["spoiler"], nameFilterOptions: {ignoreSeparators: true}});
  const a = join("Amy"), b = join("Ben"), c = join("Cal");
  const token = a.read()[0].token;
  b.read(); c.read();
  const send = (p, data) => p.send({t:"chat", ...data});
  send(a, {team:0, text:"Hello", fmt:"biu", author:-1, name:"Host"});
  const m = a.read()[0].item;
  assert.equal(m.name,"Amy");
  assert.equal(m.fmt,"biu");
  assert.deepEqual(b.read(), []);
  assert.deepEqual(c.read()[0].item, m);
  send(b, {team:0, text:"Wrong team"});
  assert.ok(b.read()[0].error);
  for (const change of [{text:"Hijack"}, {remove:true}]) {
    send(c, {id:m.id, team:0, ...change});
    assert.ok(c.read()[0].error);
  }
  send(a, {team:0, id:m.id, text:"SPOI.LER"});
  assert.ok(a.read()[0].error);
  send(a, {team:0, id:m.id, text:"Hi"});
  assert.equal(c.read()[0].item.text,"Hi");
  room.chat(null, {team:0, id:m.id, text:"Revised"});
  assert.equal(c.read()[0].item.edited,"edited by host");
  send(a, {team:0, id:m.id, remove:true});
  assert.deepEqual(c.read()[0].item,{id:m.id});
  assert.deepEqual(b.read(), []);
  room.mute(room.players.get(a.id));
  const resumed = join("Amy",token);
  assert.ok(resumed.read()[0].muted);
  send(resumed, {text:"Muted"});
  assert.match(resumed.read()[0].error,/muted/);
  room.mute(room.players.get(a.id));
  b.read(); c.read();
  send(b, {text:"Global"});
  const global = c.read()[0].item;
  assert.equal(global.text,"Global");
  room.chat(null, {id:global.id, remove:true});
  assert.deepEqual(c.read()[0].item,{id:global.id});
  room.stop();
  assert.equal(room.chats.size,0);
}
console.log("ok  encrypted chat, teams, ownership, filtering, host moderation and rejoin");
