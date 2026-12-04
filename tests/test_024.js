// Regression checks for shared scoring, LAN power-ups and the media loop. Run: node tests/test_024.js
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const settings = new Map();
const context = vm.createContext({
  localStorage: {
    getItem: key => settings.get(key) ?? null,
    setItem: (key, value) => settings.set(key, value),
    removeItem: key => settings.delete(key)
  }
});
for (const file of ["core/power", "core/wheel", "core/game", "advanced", "online/session"]) {
  vm.runInContext(fs.readFileSync("web/js/" + file + ".js", "utf8"), context);
}
const { PGPower, Wheel, Game, PGAdvanced, Session } = context;
const rules = PGPower.clean({ enabled: ["x4", "x10", "shield", "free", "free-50", "x200"], shield: 0.01, colors: { x10: "#123ABC" } });
const game = Game.create({ mode: "solo", teams: [{ name: "Red", color: "#123abc", players: ["Red"] }], power: rules });
Game.grant(game, "x10");
Game.arm(game, "x10");
assert.equal(Game.answer(game, { points: 15 }, true), 150);
Game.grant(game, "shield");
Game.arm(game, "shield");
assert.equal(Game.answer(game, { points: 1 }, false), 0.0001);
Game.grant(game, "free");
assert.equal(game.players[0].score, 155.0001);
Game.grant(game, "free-50");
Game.grant(game, "x2");
assert.equal(game.players[0].score, 205.0001);
assert.equal(game.players[0].inv.x2, 0);
assert.equal(Game.value({ id: "free-50" }, rules), 50);
assert.equal(Wheel.getSlices({}, rules).find(s => s.id === "x10").color, "#123abc");
assert.equal(Wheel.getSlices({}, rules).find(s => s.id === "free").label, "Free 5");
assert.equal(Wheel.active(rules).length, Wheel.slices.length + 1);
const egg = Wheel.slices.find(s => s.id === "egg");
assert(Math.abs(Wheel.percent(egg, false, null, rules) - 100 * Wheel.eggChance()) < 1e-10);

Game.grant(game, "x4");
Game.arm(game, "x4");
const copy = Session.cleanSnap(game, { bad: () => false });
assert.equal(copy.players[0].inv.x4, 1);
assert.equal(copy.players[0].armed, "x4");
assert.equal(Wheel.getSlices({}, rules).find(s => s.id === "free-50").label, "Free 50");
assert(!copy.power.enabled.includes("x2"));
assert(copy.power.enabled.includes("free-50"));
assert.equal(Session.checkAction({ t: "do", a: "arm", p: "x10" }).p, "x10");
assert.equal(Session.checkAction({ t: "do", a: "arm", p: "x11" }), null);

PGAdvanced.setEnabled(true);
const weights = { ...PGAdvanced.DEFAULT_WEIGHTS, "very-easy": 24.08, x4: 7, x10: 3 };
assert.equal(PGAdvanced.set({ weights }).ok, true);
const adv = PGAdvanced.forGame(rules);
assert.equal(adv.weights.x10, 3);
assert.equal(adv.weights.x2, 0);
assert.equal(adv.weights["very-easy"], 25.78);
assert.equal(Wheel.percent(Wheel.slices.find(s => s.id === "x2"), false, adv, rules), 0);
const freeOnly = PGPower.clean({ enabled: ["free-6"] });
const freeOdds = { ...PGAdvanced.DEFAULT_WEIGHTS, "very-easy": 0, easy: 0, normal: 0, hard: 0,
  "very-hard": 0, "extremely-hard": 0, "insanely-hard": 0, impossible: 0, x2: 0, x3: 0, shield: 0, free: 0, "free-6": 100 };
assert(PGAdvanced.checkWeights(freeOdds).ok);
assert.equal(Wheel.pick(false, { weights: freeOdds, egg: false }, freeOnly).id, "free-6");
assert(!Wheel.active(PGPower.clean({ enabled: [] })).some(s => PGPower.ids.includes(s.id)));
assert.equal(PGAdvanced.gameWeights(PGPower.clean())["very-easy"], 34.08);
assert.equal(PGAdvanced.importData({ eggMultiplier: 1000 }, true).ok, true);
assert.equal(PGAdvanced.forEgg().eggMultiplier, 1000);
PGAdvanced.reset();
assert.equal(PGAdvanced.forEgg().eggMultiplier, undefined);

const Media = require("../web/js/media");
const { GifWriter, GifReader } = require("../web/js/vendor/omggif");
(async () => {
  const original = new Uint8Array(512);
  const gif = new GifWriter(original, 1, 1, { palette: [0, 0xffffff] });
  for (let i = 0; i < 4; i++) gif.addFrame(0, 0, 1, 1, [i % 2], { delay: 400 });
  const clipped = await Media.clipGif(new Blob([original.subarray(0, gif.end())]));
  const result = new GifReader(new Uint8Array(await clipped.blob.arrayBuffer()));
  assert.equal(result.numFrames(), 4);
  assert.equal(result.frameInfo(3).delay, 300);
  assert.equal(clipped.duration, 15);
  assert.equal(result.loopCount(), 0);
  console.log("ok 0.2.4 power-up scoring, game snapshots, odds, preset odds and GIF clipping");
})().catch(error => { console.error(error); process.exitCode = 1; });
