var Game = (function () {
  var Power = PGPower;
  var HEARTS = 3, TARGET = 100;
  var LEVELS = ["very-easy", "easy", "normal", "hard", "very-hard", "extremely-hard", "insanely-hard", "impossible"];
  var TIMES = [["very-easy", "Very Easy", 2], ["easy", "Easy", 1.5], ["normal", "Normal", 1], ["hard", "Hard", .75],
    ["very-hard", "Very Hard", .6], ["extremely-hard", "Extremely Hard", .5], ["insanely-hard", "Insanely Hard", .4], ["impossible", "Impossible", .25]];
  var cur = function (g) { return g.players[g.turn]; };

  function cleanCustom(c) {
    c = c && typeof c === "object" ? c : {};
    var n = function (v, lo, hi, step, d) { v = Math.round(Number(v) / step) * step; return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    var colors = {};
    if (c.levelColors && typeof c.levelColors === "object") LEVELS.forEach(function (id) {
      var v = c.levelColors[id];
      if (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v)) colors[id] = v.toLowerCase();
    });
    var time = TIMES.some(function (t) { return t[0] === c.time; }) ? c.time : "normal";
    var out = { hearts:n(c.hearts, 1, 10, 1, HEARTS), targetScore:n(c.targetScore, 100, 1000, 50, TARGET), time, levelColors:colors };
    var adv = cleanAdv(c.adv);
    if (adv) out.adv = adv;
    return out;
  }
  var ADV_IDS = LEVELS.concat(["x2", "x3", "shield", "free"]);
  function cleanAdv(a) {
    if (!a || typeof a !== "object") return null;
    var out = {}, any = false;
    if (a.weights && typeof a.weights === "object") {
      var w = {}, sum = 0, ok = true;
      ADV_IDS.concat(Power.ids.filter(function (id) { return !Power.defaults.includes(id) && a.weights[id] !== undefined; })).forEach(function (id) {
        var v = a.weights[id], cents = typeof v === "number" ? Math.round(v * 100) : NaN;
        if (!isFinite(cents) || cents < 0 || cents > 10000 || Math.abs(v * 100 - cents) > 1e-6) { ok = false; return; }
        w[id] = cents / 100; sum += cents;
      });
      if (ok && sum === 10000) { out.weights = w; any = true; }
    }
    if (a.egg === false) { out.egg = false; any = true; }
    if (Number.isInteger(a.eggMultiplier) && a.eggMultiplier > 0 && a.eggMultiplier <= 1000) {
      out.eggMultiplier = a.eggMultiplier; any = true;
    }
    if (["custom", "Science", "Math", "Social", "Geography"].includes(a.questions)) { out.questions = a.questions; any = true; }
    return any ? out : null;
  }
  function seconds(g, lv) {
    var t = TIMES.filter(function (x) { return x[0] === (g.custom && g.custom.time); })[0];
    return Math.max(3, Math.round(lv.time * (t ? t[2] : 1)));
  }
  var targetOf = function (g) { return g.custom && g.custom.targetScore ? g.custom.targetScore : TARGET; };
  var heartsOf = function (g) { return g.custom && g.custom.hearts ? g.custom.hearts : HEARTS; };

  function penalty(rules) {
    var amount = rules && rules.penaltyPoints;
    return { penalty: !!rules && rules.penalty === true,
      penaltyPoints: Number.isInteger(amount) && amount >= 1 && amount <= 50 ? amount : 2 };
  }

  function create(cfg, order) {
    var customOn = cfg.mode === "custom" || !!cfg.customOn, mode = cfg.mode === "custom" ? "2v2" : cfg.mode;
    var custom = customOn ? cleanCustom(cfg.custom) : { hearts:HEARTS, targetScore:TARGET, time:"normal", levelColors:{} };
    var g = { mode, customOn, teams:[], players:[], order:[], pos:0, turn:0, turns:0,
      offered:false, over:false, winner:null, reason:"", extreme:!!cfg.extreme, inf:!!cfg.infinite, custom };
    Object.assign(g, penalty(cfg));
    if (cfg.power) g.power = Power.clean(cfg.power);
    cfg.teams.forEach(function (t, ti) {
      var ids = t.players.map(function (name, k) {
        g.players.push({ name, fmt:(t.pfmt && t.pfmt[k]) || "", team:ti, score:0, inv:{ x2:0, x3:0, shield:0 }, armed:null, out:false });
        if (cfg.infinite) g.players[g.players.length - 1].hearts = custom.hearts;
        return g.players.length - 1;
      });
      g.teams.push({ name:t.name, fmt:t.fmt || "", color:t.color, players:ids, out:false });
    });
    g.order = order || g.players.map(function (p, i) { return i; });
    g.turn = g.order[0];
    return g;
  }

  function teamScore(g, t) {
    return Number(Power.format(g.teams[t].players.reduce(function (s, i) { return s + g.players[i].score; }, 0)));
  }
  function rep(g, t) {
    for (var k = 0; k < g.order.length; k++) {
      var i = g.order[k];
      if (g.players[i].team === t && !g.players[i].out) return i;
    }
    return -1;
  }

  function advance(g) {
    var n = g.order.length;
    for (var k = 1; k <= n; k++) {
      var raw = g.pos + k, pos = raw % n;
      if (!g.players[g.order[pos]].out) { g.pos = pos; g.turn = g.order[pos]; return raw >= n; }
    }
    return false;
  }
  function roundEnd(g) {
    var target = targetOf(g);
    var a = teamScore(g, 0), b = teamScore(g, 1);
    if (Math.max(a, b) < target) return "next";
    if (a === b) return "sudden";
    g.over = true; g.winner = a > b ? 0 : 1; g.reason = "higher score at " + target + " or more";
    return "win";
  }

  function grant(g, id) {
    var p = cur(g);
    if (!Power.enabled(g.power).includes(id)) return;
    var points = Power.freePoints(id, g.power);
    if (points) addPoints(p, points);
    else if (Power.armed.includes(id)) p.inv[id] = (p.inv[id] || 0) + 1;
  }
  function arm(g, id) {
    var p = cur(g);
    if (!Power.armed.includes(id) || !Power.enabled(g.power).includes(id) || !(p.inv[id] > 0)) return;
    p.armed = p.armed === id ? null : id;
  }
  function addPoints(player, points) {
    player.score = Number(Power.format(player.score + points));
  }
  function answer(g, lv, ok, submitted) {
    var p = cur(g), m = p.armed, pts = 0;
    if (m) { p.inv[m]--; p.armed = null; }
    if (ok) pts = lv.points * Power.multiplier(m);
    else if (m === "shield") pts = Number(Power.format(lv.points * (g.power ? g.power.shield : 50) / 100));
    if (!ok && submitted !== false && g.penalty) pts -= penalty(g).penaltyPoints;
    addPoints(p, pts);
    if (!ok && g.inf && p.hearts > 0) p.hearts--;
    return pts;
  }
  function infElim(g) {
    var p = cur(g), t = g.teams[p.team];
    if (p.hearts > 0 || p.out) return "";
    p.out = true; p.dead = true;
    t.out = t.players.every(function (i) { return g.players[i].out; });
    if (g.mode === "solo") {
      g.over = true; g.winner = 0;
      g.reason = "ran out of hearts with " + fmtN(p.score) + " " + (p.score === 1 ? "point" : "points") + " after " + g.turns + " " + (g.turns === 1 ? "turn" : "turns");
      return "win";
    }
    return infCheck(g);
  }
  function infCheck(g) {
    var a = g.teams[0].out, b = g.teams[1].out, sa = teamScore(g, 0), sb = teamScore(g, 1);
    if (!a && !b) return "";
    if (a && b) {
      g.over = true; g.winner = sa === sb ? null : sa > sb ? 0 : 1;
      g.reason = sa === sb ? "same score when the hearts ran out" : "higher score when the hearts ran out";
      return "win";
    }
    var live = a ? 1 : 0, dead = 1 - live;
    if (teamScore(g, live) > teamScore(g, dead)) {
      g.over = true; g.winner = live; g.reason = g.teams[dead].name + " ran out of hearts and " + g.teams[live].name + " is ahead";
      return "win";
    }
    return "";
  }
  function fmtN(n) { return Power.format(n); }

  function endTurn(g) {
    g.turns++; g.offered = false;
    if (g.inf) {
      var r = infElim(g);
      if (r) return r;
      if (g.mode === "solo") return "next";
      advance(g);
      return g.teams.some(function (t) { return t.out; }) ? (infCheck(g) || "next") : "next";
    }
    if (g.mode === "solo") {
      var target = targetOf(g);
      if (cur(g).score < target) return "next";
      g.over = true; g.winner = 0; g.reason = "reached " + target + " points in " + g.turns + " turns";
      return "win";
    }
    return advance(g) ? roundEnd(g) : "next";
  }
  function resign(g) {
    var p = cur(g), t = g.teams[p.team];
    p.out = true; g.offered = false;
    t.out = t.players.every(function (i) { return g.players[i].out; });
    if (g.mode === "solo") {
      g.over = true; g.winner = 0; g.reason = p.name + " resigned";
      return "win";
    }
    if (t.out && !g.inf) {
      g.over = true; g.winner = 1 - p.team;
      g.reason = t.players.length > 1 ? t.name + " has no players left" : p.name + " resigned";
      return "win";
    }
    if (g.inf) {
      if (infCheck(g)) return "win";
      advance(g);
      return g.teams.some(function (team) { return team.out; }) ? (infCheck(g) || "next") : "next";
    }
    return advance(g) ? roundEnd(g) : "next";
  }
  function draw(g) { g.over = true; g.winner = null; g.reason = "draw agreed"; }
  function value(s, power) { return s.points !== undefined ? s.points : Power.freePoints(s.id, power); }

  function drawFirst(teams, rnd) {
    rnd = rnd || function () { return Math.floor(Math.random() * 10); };
    var log = [], round = 0, a, b;
    do {
      round++; a = rnd(); b = rnd();
      log.push("Draw " + round + ": " + teams[0].name + " " + a + " | " + teams[1].name + " " + b);
      if (a === b) log.push("The numbers are equal, so both draw again.");
    } while (a === b);
    var order = a > b ? [0, 1] : [1, 0];
    log.push(teams[order[0]].name + " has the higher number, so " + teams[order[0]].name + " goes first.");
    log.push("Play order: " + teams[order[0]].name + ", " + teams[order[1]].name + ".");
    return { order, log };
  }

  function drawOrder(teams, rnd) {
    rnd = rnd || function () { return Math.floor(Math.random() * 10); };
    var log = [], round = 0, nums, sums, first, order = [];
    for (;;) {
      round++;
      nums = teams.map(function (t) { return [rnd(), rnd()]; });
      sums = nums.map(function (a) { return a[0] + a[1]; });
      log.push("Draw " + round + ": " + teams.map(function (t, i) {
        return t.players[0] + " " + nums[i][0] + ", " + t.players[1] + " " + nums[i][1] + " (" + t.name + " " + sums[i] + ")";
      }).join(" | "));
      if (sums[0] !== sums[1]) break;
      log.push("The team totals are tied, so everyone draws again.");
    }
    first = sums[0] > sums[1] ? 0 : 1;
    log.push(teams[first].name + " has the higher total, so " + teams[first].name + " goes first.");
    [first, 1 - first].forEach(function (ti) {
      var t = teams[ti], v = nums[ti].slice();
      while (v[0] === v[1]) {
        log.push(t.name + ": " + t.players[0] + " and " + t.players[1] + " both drew " + v[0] + ", so they draw again.");
        v = [rnd(), rnd()];
        log.push(t.name + ": " + t.players[0] + " " + v[0] + ", " + t.players[1] + " " + v[1] + ".");
      }
      (v[0] > v[1] ? [0, 1] : [1, 0]).forEach(function (k) { order.push(ti * 2 + k); });
    });
    log.push("Play order: " + order.map(function (i) { return teams[i >> 1].players[i & 1]; }).join(", ") + ".");
    return { order, log };
  }

  return { create, teamScore, rep, grant, arm, answer, penalty,
    endTurn, resign, draw, value, drawOrder, drawFirst,
    cleanCustom, cleanAdv, ADV_IDS, seconds, targetOf, heartsOf, TIMES, LEVELS };
})();
