const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const make = vm.runInNewContext(fs.readFileSync("web/js/reading.js", "utf8") + "\nreadingSet");
const pages = [...fs.readFileSync("web/docs.html", "utf8").matchAll(/data-doc="([^"]+)"/g)].map(m => m[1]);
const sets = new Set();
for (let i = 1; i <= 10; i++) {
  const prompts = pages.map(id => {
    const fixed = make(id, i, () => false);
    assert(fixed.length >= 2);
    assert.equal(new Set(fixed.map(q => q.prompt)).size, fixed.length);
    assert.deepEqual(make(id, i, () => false), fixed);
    for (const q of make(id, i, () => true)) {
      assert.equal(q.choices.length, 4);
      assert.equal(new Set(q.choices).size, 4);
      assert(q.choices.every(Boolean));
      assert(fixed.some(f => f.prompt === q.prompt && f.answer === q.answer && q.choices.includes(f.answer)));
    }
    return fixed.map(q => q.prompt).sort();
  });
  sets.add(JSON.stringify(prompts));
}
assert.equal(sets.size, 10);
console.log("ok  10 distinct sets cover all " + pages.length + " sections");
