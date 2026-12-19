var assert = require("assert"), Link = require("../web/js/online/link.js");
var K = "A".repeat(43);
assert(Link.parse("http://100.64.0.1:49152/join.html#" + K));
assert(Link.parse("http://100.127.255.254:49152/join.html#" + K));
assert(!Link.parse("http://100.128.0.1:49152/join.html#" + K));
assert(!Link.parse("http://100.63.255.254:49152/join.html#" + K));
var good = Link.parse("http://192.168.1.23:49152/join.html#" + K);
assert(good && good.host === "192.168.1.23:49152" && good.key === K);
assert.strictEqual(Link.parse("  192.168.1.23:49152/join.html#" + K + " \n").host, "192.168.1.23:49152");
assert(Link.parse("HTTP://10.0.0.5:50000/JOIN.HTML#" + K));
assert(Link.parse("http://172.16.0.2:40000/join.html#" + K) && Link.parse("http://172.31.255.2:40000/join.html#" + K));
assert(Link.parse("http://169.254.3.4:40000/join.html#" + K));
["http://8.8.8.8:49152/join.html#", "http://172.32.0.1:49152/join.html#", "http://127.0.0.1:49152/join.html#",
 "http://192.168.1.2:80/join.html#", "http://192.168.1.2:70000/join.html#", "http://192.168.001.2:49152/join.html#",
 "http://192.168.1.256:49152/join.html#", "https://192.168.1.2:49152/join.html#", "http://example.com:49152/join.html#",
 "http://192.168.1.2:49152@evil.com/join.html#", "http://192.168.1.2:49152/other.html#", "javascript:alert(1)//#"
].forEach(function (p) { assert.strictEqual(Link.parse(p + K), null, p); });
assert.strictEqual(Link.parse("http://192.168.1.2:49152/join.html#" + "A".repeat(42)), null);
assert.strictEqual(Link.parse("http://192.168.1.2:49152/join.html#" + "A".repeat(44)), null);
assert.strictEqual(Link.parse("http://192.168.1.2:49152/join.html"), null);
assert.strictEqual(Link.parse(null), null);
assert.strictEqual(Link.appUrl(good), "join.html?h=192.168.1.23%3A49152#" + K);
assert(Link.hostOk("192.168.1.23:49152") && !Link.hostOk("8.8.8.8:49152") && !Link.hostOk(""));
console.log("link tests: ok");
(async function () {
  const decoder = require("../web/js/vendor/jsqr.min");
  const source = require("node:fs").readFileSync("web/js/online/lean-qr.js");
  const qr = await import("data:text/javascript;base64," + source.toString("base64"));
  for (const text of [good.url, "https://example.org/", "https://example.org/quiz-join.html?room=" +
      "a".repeat(32) + "&server=https%3A%2F%2Fexample.org#" + K]) {
    const code = qr.generate(text, {minCorrectionLevel: qr.correction.M});
    const pixels = new Uint8ClampedArray(800 * 480 * 4).fill(255);
    for (let y = 0; y < 480; y++) for (let x = 0; x < 800; x++) {
      const i = Math.floor((x-380)/5), j = Math.floor((y-80)/5);
      const inside = i >= -4 && j >= -4 && i < code.size+4 && j < code.size+4;
      const black = inside ? i>=0 && j>=0 && i<code.size && j<code.size && code.get(i,j) : (x+y)%61<20;
      const at = (y * 800 + x) * 4;
      if (black) pixels.fill(inside ? 0 : 90, at, at+3);
    }
    const result = decoder(pixels, 800, 480);
    assert.equal(result.data, text);
    assert.equal(!!Link.parse(result.data), text !== "https://example.org/");
  }
  console.log("ok  off-centre QR images, LAN and internet invites and unrelated link rejection");
})().catch(err => { console.error(err); process.exitCode = 1; });
