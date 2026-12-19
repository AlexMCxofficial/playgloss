var assert = require("assert"), fs = require("fs"), path = require("path");
var root = path.join(__dirname, "..");
var read = function (p) { return fs.readFileSync(path.join(root, p), "utf8"); };

// GitHub Releases must remain the default; SourceForge is an opt-in alternative.
var home = read("web/index.html");
var downloads = Array.from(home.matchAll(/<a class="btn" href="([^"]+)">Download\s/g));
assert.strictEqual(downloads.length, 1, "there must be one primary Download button");
assert.strictEqual(downloads[0][1], "https://github.com/AlexMCxofficial/playgloss/releases");
assert(home.includes('<a href="https://sourceforge.net/projects/playgloss/">SourceForge (alternative download)</a>'),
  "SourceForge must be available as a secondary link");
console.log("ok  GitHub Releases is the primary download and SourceForge is optional");

var lan = read("native/src-tauri/src/lan.rs"), block = /const ASSETS: \[&str; (\d+)\] = \[([\s\S]*?)\];/.exec(lan);
var served = block[2].match(/"[^"]+"/g).map(function (s) { return s.slice(1, -1); });
assert.strictEqual(served.length, Number(block[1]), "ASSETS length must match its declared size");

var join = read("web/join.html") + read("web/quiz-join.html"), needs = ["/join.html", "/quiz-join.html"];
join.replace(/<script src="([^"]+)"/g, function (m, p) { if (p !== "js/pwa.js") needs.push("/" + p); });
join.replace(/<link rel="stylesheet" href="([^"]+)"/g, function (m, p) { needs.push("/" + p); });
needs.push("/img/heart.png");
needs.forEach(function (p) { assert(served.indexOf(p) >= 0, "guests cannot download " + p + " (add it to ASSETS in lan.rs)"); });
console.log("ok  guest page files are all on the host's whitelist (" + needs.length + " checked)");

var sw = read("web/sw.js"), files = new Function(sw.replace(/self\.addEventListener[\s\S]*$/, "") + ";return FILES")();
files.forEach(function (f) { if (f !== "./") assert(fs.existsSync(path.join(root, "web", f)), "sw.js lists a missing file: " + f); });
console.log("ok  every file in the offline cache exists (" + files.length + " checked)");

var Loot = require("../web/js/online/quiz-loot");
var catches = Loot.tables.fish.map(function (item) { return "img/fish/" + item[0] + ".webp"; });
["img/quiz-chest.webp", "img/quiz-chest-open.webp", "img/quiz-fish.webp", "img/quiz-ripples.webp"].concat(catches).forEach(function (file) {
  assert(files.includes(file), file + " must be available offline");
  assert(served.includes("/" + file), "LAN guests cannot download " + file);
});

var lato = [400, 700, 900].map(function (weight) { return "fonts/lato-latin-" + weight + "-normal.woff2"; });
lato.forEach(function (file) {
  assert.strictEqual(read("web/" + file).slice(0, 4), "wOF2", file + " must be a WOFF2 font");
  assert(files.includes(file), file + " must be available offline");
  assert(served.includes("/" + file), "LAN guests cannot download " + file);
});

var audio = fs.readdirSync(path.join(root, "web/audio")).filter(function (name) { return name.endsWith(".wav"); });
assert(audio.includes("splash_screen.wav"), "the startup sound must ship with the app");
audio.forEach(function (name) {
  var file = "audio/" + name, wav = fs.readFileSync(path.join(root, "web", file));
  assert.strictEqual(wav.toString("ascii", 0, 4), "RIFF", file + " must be a WAV file");
  assert.strictEqual(wav.toString("ascii", 8, 12), "WAVE", file + " must be a WAV file");
  assert(files.includes(file), file + " must play offline");
  if (name !== "splash_screen.wav") assert(served.includes("/" + file), "LAN guests cannot download " + file);
});
console.log("ok  sound files are WAVs and are available offline and to LAN guests (" + audio.length + " checked)");

var W = new Function("pako", read("web/js/words.js") + ";return Words")(require("../web/js/vendor/pako_inflate.min"));
var ids = W.levels(), seen = {};
assert.strictEqual(ids.length, 8, "eight levels");
ids.forEach(function (id) {
  assert.strictEqual(W.count(id, false), 1400, id + " should have 1400 words");
  assert.strictEqual(W.count(id, true), 1400, id + " should have 1400 words in Extreme too");
  for (var k = 0; k < 1400; k++) {
    var w = W.get(id, false, k);
    assert(!seen[w.word], "word used twice: " + w.word); seen[w.word] = 1;
    assert(w.meaning && w.wrong.length === 3, "bad entry: " + w.word);
    assert(w.wrong.every(function (x) { return x && x !== w.meaning; }) && new Set(w.wrong).size === 3, "wrong meanings must differ from the right one and from each other: " + w.word);
  }
});
console.log("ok  every level has 1,400 words, no word is used twice and every question has 3 different wrong meanings");
