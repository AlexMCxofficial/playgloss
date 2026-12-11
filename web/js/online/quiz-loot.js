// Original PlayGloss loot tables. Probabilities are stored as percentages. MIT License (see LICENSE).
var QuizLoot = (function () {
  "use strict";

  var modes = { kahoot: "Kahoot-like", gold: "Gold Hunt", fish: "Fish Catching" };
  var tables = {
    gold: [
      ["nothing", "Nothing", 11], ["gold5", "5 Gold", 15, 5], ["gold10", "10 Gold", 14.5, 10],
      ["gold15", "15 Gold", 13, 15], ["gold20", "20 Gold", 11, 20], ["gold25", "25 Gold", 8.5, 25],
      ["gold50", "50 Gold", 4.5, 50], ["double", "Double Gold", 5], ["triple", "Triple Gold", 2.5],
      ["take10", "Take 10%", 3.5], ["take25", "Take 25%", 2.5], ["swap", "Swap", 2.2],
      ["lose10", "Lose 10% to the Dragon", 4], ["lose25", "Lose 25% to the Dragon", 2.79],
      ["treasure", "Dragon’s Treasure", 0.01]
    ],
    fish: [
      ["sprat", "Silver Sprat", 44, 2], ["sunfin", "Honey Sunfin", 25, 5], ["perch", "Glass Perch", 14, 10],
      ["ray", "Lantern Ray", 8, 20], ["koi", "Moon Koi", 4.5, 40], ["grouper", "Tidepool Grouper", 2.5, 75],
      ["frenzy", "Fishing Frenzy", 1, 20], ["jelly", "Drifting Jellyfish", 0.8, 8],
      ["coelacanth", "Starfall Coelacanth", 0.2, 150]
    ]
  };

  function defaults(mode) {
    return Object.fromEntries(tables[mode].map(function (item) { return [item[0], item[2]]; }));
  }

  function total(weights, mode) {
    return tables[mode].reduce(function (sum, item) {
      var value = weights && weights[item[0]], units = Math.round(value * 100);
      if (typeof value !== "number" || value < 0 || value > 100 || !(Math.abs(value * 100 - units) < 1e-6)) return NaN;
      return sum + units;
    }, 0);
  }

  function clean(weights, mode) {
    if (total(weights, mode) !== 10000) throw new Error("Loot probabilities must add up to 100% with up to two decimals per item.");
    return Object.fromEntries(tables[mode].map(function (item) { return [item[0], weights[item[0]]]; }));
  }

  function pick(mode, weights, random, distractions) {
    var items = tables[mode].filter(function (item) { return item[0] !== "jelly" || distractions; });
    var sum = items.reduce(function (n, item) { return n + Math.round(weights[item[0]] * 100); }, 0);
    if (!sum) return tables.fish[0];
    var draw = Math.floor(random() * sum);
    return items.find(function (item) {
      draw -= Math.round(weights[item[0]] * 100);
      return draw < 0;
    });
  }

  return { modes: modes, tables: tables, defaults: defaults, total: total, clean: clean, pick: pick };
})();
if (typeof module !== "undefined" && module.exports) module.exports = QuizLoot;
