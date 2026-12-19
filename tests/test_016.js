"use strict";
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {};
const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const properties = {};
const style = { setProperty(k, v) { properties[k] = v; }, removeProperty(k) { delete properties[k]; } };
const root = { attrs: {}, style, setAttribute(k, v) { this.attrs[k] = v; } };
const ctx = { atob, TextDecoder, pako: require("../web/js/vendor/pako_inflate.min"), localStorage, document: { documentElement: root, querySelector: () => null, addEventListener() {}, getElementById: () => null } };
vm.createContext(ctx);
for (const f of ["web/js/words.js", "web/js/core/power.js", "web/js/core/wheel.js", "web/js/core/game.js", "web/js/online/session.js", "web/js/table.js", "web/js/advanced.js", "web/js/overlays.js", "web/js/theme.js"])
  vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
const { Wheel, Game, Session, PGAdvanced, Overlays, PGTheme, Words } = ctx;
const slice = (id) => Wheel.slices.find((s) => s.id === id);
const std = { weights: { "very-easy": 34.08, easy: 20.44, normal: 13.63, hard: 10.22, "very-hard": 6.81, "extremely-hard": 5.11, "insanely-hard": 3.41, impossible: 1.7, x2: 1.02, x3: 0.68, shield: 2.56, free: 0.34 } };

Words.levels().forEach((id) => { assert.strictEqual(Words.count(id, false), 1400); assert.strictEqual(Words.count(id, true), 1400); });
console.log("ok  every level has 1,400 words (11,200 in all), in Default and in Extreme");

assert.strictEqual(Wheel.weight(slice("very-easy"), false), 500);
assert.strictEqual(Wheel.weight(slice("very-easy"), true), 25);
assert.strictEqual(Wheel.weight(slice("very-easy"), false, std), 34.08);
assert.strictEqual(Wheel.weight(slice("very-easy"), true, std), 1.7);
assert.strictEqual(Wheel.weight(slice("shield"), true, std), 2.56);
const sum = (adv, ex) => Wheel.slices.reduce((t, s) => t + Wheel.percent(s, ex, adv), 0);
assert(Math.abs(sum(std, false) - 100) < 1e-9 && Math.abs(sum(null, true) - 100) < 1e-9);
const onlyVE = { weights: Object.fromEntries(Object.keys(std.weights).map((k) => [k, k === "very-easy" ? 100 : 0])) };
const seen = {}; for (let i = 0; i < 20000; i++) { const r = Wheel.pick(false, onlyVE); seen[r.id] = (seen[r.id] || 0) + 1; }
assert(seen["very-easy"] > 19990 && Object.keys(seen).every((k) => k === "very-easy" || k === "egg"), "100% Very Easy: " + JSON.stringify(seen));
assert.strictEqual(Wheel.pick(true, onlyVE).id === "impossible" || Wheel.pick(true, onlyVE).id === "egg", true);
const noEgg = Object.assign({ egg: false }, std);
for (let i = 0; i < 20000; i++) assert.notStrictEqual(Wheel.pick(false, noEgg).id, "egg");
assert.strictEqual(Wheel.weight(slice("egg"), false, noEgg), 0);
assert(Math.abs(Wheel.percent(slice("egg"), false, std) - Wheel.percent(slice("egg"), false, null)) < 1e-6);
assert(Wheel.slices.includes(Wheel.pick(false, std)));
console.log("ok  odds: standard, Extreme flip, 100% on one level, and the default chance with the egg on or off");

assert.strictEqual(JSON.stringify(Game.cleanAdv(std).weights), JSON.stringify(std.weights));
assert.strictEqual(Game.cleanAdv({ weights: Object.assign({}, std.weights, { easy: 20.45 }) }), null);
assert.strictEqual(Game.cleanAdv({ weights: Object.assign({}, std.weights, { easy: 20.444 }) }), null);
assert.strictEqual(Game.cleanAdv({ weights: Object.assign({}, std.weights, { easy: "20.44" }) }), null);
assert.strictEqual(Game.cleanAdv({ weights: Object.assign({}, std.weights, { easy: -1, normal: 34.07 }) }), null);
assert.strictEqual(Game.cleanAdv({ weights: { easy: 100 } }), null);
assert.strictEqual(Game.cleanAdv("x"), null);
assert.strictEqual(JSON.stringify(Game.cleanAdv({ egg: false, questions: "custom", junk: 1 })), JSON.stringify({ egg: false, questions: "custom" }));
const cc = Game.cleanCustom({ hearts: 4, adv: { egg: false, weights: std.weights } });
assert.strictEqual(cc.adv.egg, false); assert.strictEqual(cc.adv.weights.impossible, 1.7);
assert.strictEqual(JSON.stringify(Game.cleanCustom({ hearts: 4 })), JSON.stringify({ hearts: 4, targetScore: 100, time: "normal", levelColors: {} }));
const team = (name, players) => ({ name, color: "#e03131", players, pfmt: players.map(() => "") });
const g = Game.create({ mode: "1v1", customOn: true, teams: [team("A", ["A"]), team("B", ["B"])], custom: { adv: { egg: false } } });
assert.strictEqual(g.custom.adv.egg, false);
const plain = Game.create({ mode: "1v1", teams: [team("A", ["A"]), team("B", ["B"])], custom: { adv: { egg: false } } });
assert.strictEqual(plain.custom.adv, undefined);
assert.strictEqual(Session.cleanCustom({ adv: { egg: false, weights: std.weights } }).adv, undefined);
console.log("ok  a game keeps only exact odds (two decimals, total 100), and only in Custom games");

const sumCents = (w) => Object.values(w).reduce((t, v) => t + Math.round(v * 100), 0);
assert.strictEqual(sumCents(PGAdvanced.DEFAULT_WEIGHTS), 10000);
assert.strictEqual(PGAdvanced.checkWeights(PGAdvanced.DEFAULT_WEIGHTS).ok, true);
assert.strictEqual(PGAdvanced.get().weights["very-easy"], 34.08);
assert.strictEqual(PGAdvanced.enabled(), false); assert.strictEqual(PGAdvanced.forGame(), null);
PGAdvanced.setEnabled(true);
assert.strictEqual(PGAdvanced.forGame(), null);
const bad = Object.assign({}, std.weights, { easy: 25 });
assert.strictEqual(PGAdvanced.set({ weights: bad }).ok, false);
assert.strictEqual(PGAdvanced.get().weights.easy, 20.44);
assert.match(PGAdvanced.set({ weights: bad }).error, /105\.00%|add up/);
const mine = Object.assign({}, std.weights, { easy: 10.44, normal: 23.63 });
assert.strictEqual(PGAdvanced.set({ weights: mine }).ok, true);
assert.strictEqual(PGAdvanced.forGame().weights.normal, 23.63);
assert.strictEqual(JSON.parse(store["adv-weights"]).normal, 23.63);
PGAdvanced.set({ eggEnabled: false });
assert.strictEqual(PGAdvanced.forGame().egg, false);
PGAdvanced.setEnabled(false);
assert.strictEqual(PGAdvanced.forGame(), null);
assert.strictEqual(PGAdvanced.resetWeights().ok, true); PGAdvanced.set({ eggEnabled: true });
console.log("ok  odds must total exactly 100%, bad ones are refused without saving, Advanced Mode off means the standard game");

assert.strictEqual(PGAdvanced.unlockHiddenRate(), false);
PGAdvanced.setEnabled(true);
PGAdvanced.setHiddenRate(true);
assert.strictEqual(PGAdvanced.hiddenRateEnabled(), false);
assert.strictEqual(PGAdvanced.unlockHiddenRate(), true);
assert.strictEqual(PGAdvanced.hiddenRateEnabled(), false);
PGAdvanced.setHiddenRate(true);
assert.strictEqual(PGAdvanced.get().eggMultiplier, 1);
assert.strictEqual(PGAdvanced.forGame().eggMultiplier, 1);
store["adv-egg-multiplier"] = "0";
assert.strictEqual(PGAdvanced.get().eggMultiplier, 1);
assert.strictEqual(PGAdvanced.set({ eggMultiplier: 0 }).ok, false);
assert.strictEqual(PGAdvanced.set({ eggMultiplier: 1001 }).ok, false);
assert.strictEqual(PGAdvanced.set({ eggMultiplier: 1.5 }).ok, false);
assert.strictEqual(PGAdvanced.set({ eggMultiplier: 1000 }).ok, true);
const boosted = PGAdvanced.forGame();
assert.strictEqual(Game.cleanAdv(boosted).eggMultiplier, 1000);
assert.strictEqual(Game.cleanAdv({ eggMultiplier: 1001 }), null);
const baseChance = Wheel.percent(slice("egg"), false);
for (const [multiplier, odds] of [[1, 146751], [2, 73376], [1000, 147]]) {
  const rules = { eggMultiplier: multiplier };
  assert(Math.abs(Wheel.percent(slice("egg"), false, rules) - baseChance * multiplier) < 1e-12);
  assert(Math.abs(Wheel.percent(slice("egg"), true, { ...rules, ...std }) - baseChance * multiplier) < 1e-12);
  assert.strictEqual(Wheel.eggOdds(rules), odds);
}
assert.strictEqual(Wheel.weight(slice("egg"), false, { ...boosted, egg: false }), 0);
assert.strictEqual(Game.value(slice("egg")), 0);
assert.strictEqual(Session.cleanExtras({ egg: { odds: 147 } }).egg.odds, 147);
assert.strictEqual(Session.cleanExtras({ egg: { odds: "147" } }).egg.odds, undefined);
assert.strictEqual(PGAdvanced.exportData().eggMultiplier, 1000);
assert.strictEqual(PGAdvanced.importData({ eggMultiplier: 0 }).ok, true);
assert.strictEqual(PGAdvanced.get().eggMultiplier, 1);
PGAdvanced.set({ eggMultiplier: 1000 });
PGAdvanced.setEnabled(false);
assert.strictEqual(PGAdvanced.forGame(), null);
PGAdvanced.setHiddenRate(false);
assert.strictEqual(PGAdvanced.hiddenRateEnabled(), true);
PGAdvanced.setEnabled(true);
assert.strictEqual(PGAdvanced.forGame().eggMultiplier, 1000);
PGAdvanced.setHiddenRate(false);
assert.strictEqual(PGAdvanced.forGame(), null);
assert.strictEqual(PGAdvanced.get().eggMultiplier, 1000);
PGAdvanced.setEnabled(false);
console.log("ok  hidden-rate gates, multiplier bounds, wheel odds and LAN result");

const q1 = { word: "apple", meaning: "a fruit, round", wrong: ["a tool", "a car", "a lake"], choices: 4 };
const q2 = { word: "quick", meaning: 'said "fast"', wrong: ["not moving"], choices: 2 };
const q3 = { word: "=SUM(A1)", meaning: "+a formula\nwith a line break"  , wrong: ["x", "y"], choices: 3 };
assert.strictEqual(PGAdvanced.set({ customQuestions: [q1, q2, q3] }).ok, true);
const csv = PGAdvanced.exportWordlist();
assert(csv.startsWith("word,meaning,wrong1,wrong2,wrong3,choices\r\n"));
assert(/\r\n'=SUM\(A1\),'\+a formula with a line break,x,y,,3\r\n/.test(csv), "formulas are marked so a spreadsheet does not run them: " + JSON.stringify(csv));
PGAdvanced.set({ customQuestions: [] });
const back = PGAdvanced.importWordlist(csv);
assert.strictEqual(back.ok, true); assert.strictEqual(back.count, 3);
const got = PGAdvanced.get().customQuestions;
assert.strictEqual(got[0].meaning, "a fruit, round"); assert.strictEqual(got[1].meaning, 'said "fast"');
assert.strictEqual(got[1].wrong.length, 1); assert.strictEqual(got[2].word, "=SUM(A1)"); assert.strictEqual(got[2].meaning, "+a formula with a line break");
const keep = PGAdvanced.get().customQuestions.length;
for (const [text, why] of [
  ["word,meaning,wrong1,wrong2,wrong3,choices\nonly,one", "short line"],
  ["a,b,c,d,e,f\nx,y,z,,,2", "wrong header"],
  ["word,meaning,wrong1,wrong2,wrong3,choices\nx,y,z,,,3", "3 choices need 2 wrong"],
  ["word,meaning,wrong1,wrong2,wrong3,choices\nx,y,y,,,2", "wrong equals right"],
  ["word,meaning,wrong1,wrong2,wrong3,choices\nx,y,z,,,2.5", "fractional choices"],
  ["word,meaning,wrong1,wrong2,wrong3,choices\nx,y,z,,,5", "5 choices"],
  ["word,meaning,wrong1,wrong2,wrong3,choices\n,y,z,,,2", "no word"],
  ["word,meaning,wrong1,wrong2,wrong3,choices\n", "only a header"]
]) { assert.strictEqual(PGAdvanced.importWordlist(text).ok, false, why); }
assert.strictEqual(PGAdvanced.get().customQuestions.length, keep);
assert.strictEqual(PGAdvanced.importWordlist("word,meaning,wrong1,wrong2,wrong3,choices\r\nx,y,z,,,2").ok, true);
assert.strictEqual(PGAdvanced.set({ customQuestions: new Array(1001).fill(q1) }).ok, false);
const dirty = PGAdvanced.cleanQuestion({ word: "w\u0000\u0007ord", meaning: "m", wrong: ["a"], choices: 2 });
assert.strictEqual(dirty.q.word, "w ord");
store["adv-custom-questions"] = JSON.stringify([{ word: "x", meaning: "y", wrong: [], choices: 4 }]);
vm.runInContext(fs.readFileSync("web/js/advanced.js", "utf8").replace("var PGAdvanced", "var PGAdvanced2"), ctx);
assert.strictEqual(ctx.PGAdvanced2.get().customQuestions.length, 0);
console.log("ok  questions: 2 to 4 choices, CSV round trip (commas, quotes, line breaks, formulas), bad files change nothing");

PGAdvanced.set({ customQuestions: [q1, q2], questionsMode: "custom" });
const lv = { id: "easy" }, gg = { custom: { adv: { questions: "custom" } } };
const asked = new Set();
for (let i = 0; i < 6; i++) { const p = Overlays.pick(lv, false, gg); asked.add(p.word); assert.strictEqual(p.opts[p.right].t, p.word === "apple" ? q1.meaning : q2.meaning); assert.strictEqual(p.opts.length, p.word === "apple" ? 4 : 2); }
assert.strictEqual(asked.size, 2);
const std1 = Overlays.pick(lv, false, { custom: {} });
assert.strictEqual(std1.opts.length, 4); assert(!asked.has(std1.word));
console.log("ok  Custom questions (2 and 4 choices) are asked instead of the built-in words, and only when the game says so");

const T = PGTheme;
T.set({ fontFamily: "jetbrains-mono", fontSize: 2 }); assert.strictEqual(T.get().fontFamily, "jetbrains-mono"); assert.strictEqual(T.get().fontSize, 1.5);
T.set({ fontSize: 0.1 }); assert.strictEqual(T.get().fontSize, 0.75);
T.set({ fontFamily: "comic-sans" }); assert.strictEqual(T.get().fontFamily, "jetbrains-mono");
T.set({ bgBlur: 99 }); assert.strictEqual(T.get().bgBlur, 10);
T.set({ bgBlur: -3 }); assert.strictEqual(T.get().bgBlur, 0);
T.set({ bgType: "color", bgColor: "red" }); assert.strictEqual(T.get().bgColor, "#000000");
T.set({ bgColor: "#336699" }); assert.strictEqual(root.attrs["data-bg"], "color");
T.set({ bgType: "image" }); assert.strictEqual(T.get().bgType, "scheme");
T.set({ bgType: "image", bgImage: 'data:image/png;base64,AAAA");background:url(//evil' }); assert.strictEqual(T.get().bgImage, null);
T.set({ bgImage: "javascript:alert(1)" }); assert.strictEqual(T.get().bgImage, null);
const pic = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
T.set({ bgType: "image", bgImage: pic, bgFit: "contain" }); assert.strictEqual(T.get().bgType, "image"); assert.strictEqual(root.attrs["data-bg"], "image");
T.set({ bgImage: null }); assert.strictEqual(T.get().bgType, "scheme"); assert.strictEqual(store["bg-image"], undefined);
assert.strictEqual(T.get().bgImage, null);
console.log("ok  fonts and background: values are clamped, bad colors and pictures are refused, no picture means the scheme background");

store["bg-image"] = "data:image/svg+xml;base64,PHN2Zz4="; store["bg-color"] = "javascript"; store["font-size"] = "NaN"; store["bg-type"] = "image"; store["bg-blur"] = "abc";
vm.runInContext(fs.readFileSync("web/js/theme.js", "utf8").replace("var PGTheme", "var PGTheme2"), ctx);
const g2 = ctx.PGTheme2.get();
assert.strictEqual(g2.bgImage, null); assert.strictEqual(g2.bgType, "scheme"); assert.strictEqual(g2.bgColor, "#000000"); assert.strictEqual(g2.fontSize, 1); assert.strictEqual(g2.bgBlur, 0);
console.log("ok  damaged saved settings are ignored on load");

const images = [];
ctx.Image = class { constructor() { images.push(this); } };
ctx.document.createElement = () => ({ getContext() {
  let pixels;
  return { clearRect() {}, drawImage(image) { pixels = image.pixels; }, getImageData() { return { data: pixels }; } };
} });
function decode(image, pixels) { image.pixels = pixels; image.onload(); }
T.set({ scheme: "yaru", theme: "image", fontFamily: "lato", bgImage: pic, bgType: "image" });
assert.strictEqual(store["font-family"], "lato");
assert.match(properties["--font-family"], /PlayGloss Lato/);
assert.strictEqual(root.attrs["data-scheme"], "yaru");
const legacy = images.at(-1);
decode(legacy, [240, 20, 20, 255]);
assert.strictEqual(root.attrs["data-scheme"], "image");
const red = [properties["--bg"], properties["--accent"]];
T.set({ compress: false });
const full = images.at(-1);
full.naturalWidth = 2;
full.naturalHeight = 1;
decode(full, [255, 255, 0, 255, 255, 0, 255, 255]);
assert.equal(properties["--accent"], "#ff8080");
assert.equal(store["theme-compress"], "0");
T.set({ compress: true });

store["playgloss-wallpaper"] = "abc";
T.setWallpaperPoster("data:image/png;base64,AAAA");
const outdated = images.at(-1);
T.setWallpaperPoster("data:image/png;base64,AAAB");
decode(images.at(-1), [20, 20, 240, 255, 240, 20, 20, 0]);
const blue = [properties["--bg"], properties["--accent"]];
red.forEach((value, i) => assert.notStrictEqual(value, blue[i]));
decode(outdated, [240, 20, 20, 255]);
assert.deepStrictEqual([properties["--bg"], properties["--accent"]], blue);
T.force("extreme");
assert.strictEqual(root.attrs["data-scheme"], "extreme");
T.force(null);
decode(images.at(-1), [20, 20, 240, 255]);
assert.strictEqual(root.attrs["data-scheme"], "image");
vm.runInContext(fs.readFileSync("web/js/modes.js", "utf8"), ctx);
ctx.PGMode.set({ mode: "extreme" });
assert.strictEqual(root.attrs["data-scheme"], "extreme");
ctx.PGMode.set({ mode: "default" });
assert.strictEqual(T.get().theme, "image");
T.set({ theme: "light" });
assert.strictEqual(root.attrs["data-scheme"], "yaru");
assert.strictEqual(properties["--bg"], undefined);
assert.strictEqual(properties["--accent"], undefined);
console.log("ok  wallpaper palette, theme precedence and Lato selection");
vm.runInContext(fs.readFileSync("web/js/subjects.js", "utf8"), ctx);
PGAdvanced.setEnabled(true);
for (const subject of PGAdvanced.subjects) {
  PGAdvanced.set({ questionsMode: subject });
  const preset = PGAdvanced.exportData();
  PGAdvanced.set({ questionsMode: "default" });
  assert(PGAdvanced.importData(preset).ok);
  const custom = Game.cleanCustom({adv: PGAdvanced.forGame()});
  assert.equal(custom.adv.questions, subject);
  const q = Overlays.pick(lv, false, {custom});
  const bank = ctx.subjectWords(subject);
  assert(Array.from({length:bank.count(lv.id)}, (_,i) => bank.word(lv.id,false,i)).includes(q.word));
}
console.log("ok  Traditional subject selection and configuration round trip");
