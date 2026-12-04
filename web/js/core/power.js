// Shared power-up definitions for the wheel, quizzes and LAN messages. MIT License.
var PGPower = (function () {
  "use strict";
  var defaults = ["x2", "x3", "shield", "free"];
  var multipliers = Array.from({ length: 9 }, function (_, i) { return "x" + (i + 2); });
  var free = Array.from({ length: 50 }, function (_, i) { return i === 4 ? "free" : "free-" + (i + 1); });
  var armed = multipliers.concat("shield"), ids = armed.concat(free);
  var color = /^#[0-9a-f]{6}$/i;

  function clean(value) {
    value = value && typeof value === "object" ? value : {};
    // Games saved by the first 0.2.4 build used "extra" and a single adjustable Free reward.
    var selected = Array.isArray(value.enabled) ? value.enabled : defaults.concat(Array.isArray(value.extra) ? value.extra : []);
    var colors = {};
    ids.forEach(function (id) {
      var c = value.colors && value.colors[id];
      if (typeof c === "string" && color.test(c)) colors[id] = c.toLowerCase();
    });
    return {
      enabled: ids.filter(function (id) { return selected.includes(id); }),
      shield: Number.isFinite(value.shield) ? Math.max(0.01, Math.min(100, Math.round(value.shield * 100) / 100)) : 50,
      colors: colors
    };
  }
  function enabled(rules) { return rules && Array.isArray(rules.enabled) ? rules.enabled : clean(rules).enabled; }
  function freePoints(id, rules) {
    if (id === "free") return rules && !Array.isArray(rules.enabled) && Number.isInteger(rules.free) && rules.free >= 1 && rules.free <= 50 ? rules.free : 5;
    return free.includes(id) ? Number(id.slice(5)) : 0;
  }
  function label(id, rules) {
    if (id === "shield") return "Shield";
    var points = freePoints(id, rules);
    return points ? "Free " + points : id.slice(1) + "x";
  }
  function multiplier(id) { return multipliers.includes(id) ? Number(id.slice(1)) : 1; }
  function format(points) { return String(Math.round(points * 1e6) / 1e6); }
  function tint(button, id, rules) {
    if (rules && rules.colors && rules.colors[id]) {
      button.classList.add("power-tinted");
      button.style.setProperty("--power-color", rules.colors[id]);
    }
    return button;
  }
  return { defaults: defaults, multipliers: multipliers, armed: armed, ids: ids, clean: clean, enabled: enabled,
    free: free, freePoints: freePoints, label: label, multiplier: multiplier, format: format, tint: tint };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGPower;
