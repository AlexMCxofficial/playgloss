var PGQuiz = (function () {
  "use strict";

  var Loot = typeof module !== "undefined" && module.exports ? require("./quiz-loot") : QuizLoot;
  var FORMATS = { choice: "Multiple choice", tick: "Tick box", pairs: "Matching pairs" };
  var STORAGE = "playgloss-quiz-setup", LAUNCH = "playgloss-quiz-launch";
  var MAX_QUESTIONS = 1000, CUSTOM_SECONDS = 20;
  var MAX_PLAYERS = 128, DEFAULT_PLAYERS = 30;
  var toggles = ["approve", "tiers", "partial", "powerUps", "timed", "leaderboard", "streaks", "preview", "podium"];

  function defaults(capacity, mode) {
    var result = { mode: mode || "kahoot", lateJoin: true, penalty: false, penaltyPoints: 2, approve: true, maxPlayers: Math.min(DEFAULT_PLAYERS, capacity), tiers: true, rounds: 10,
      format: "choice", choices: 4, partial: true, timed: false, leaderboard: true, streaks: true,
      preview: false, previewSeconds: 10, podium: true, questions: [] };
    if (Loot.tables[mode]) {
      result.duration = 180;
      result.loot = Loot.defaults(mode);
      result.rules = { extreme: false, time: "normal", levelColors: {}, weights: tierWeights() };
    } else result.powerUps = false;
    if (mode === "fish") result.distractions = false;
    return result;
  }

  function integer(value, min, max, label) {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(label + " must be a whole number from " + min + " to " + max + ".");
    }
    return value;
  }

  function line(value, max, label) {
    if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
      throw new Error(label + " must contain 1–" + max + " characters.");
    }
    return value.trim();
  }

  function unique(values, label) {
    if (new Set(values.map(function (v) { return v.toLowerCase(); })).size !== values.length) {
      throw new Error(label + " must be distinct.");
    }
    return values;
  }

  function hasFormat(format) {
    return typeof format === "string" && Object.prototype.hasOwnProperty.call(FORMATS, format);
  }

  function question(q) {
    if (!q || !hasFormat(q.format)) throw new Error("Choose an answer format.");
    var result = {
      prompt: line(q.prompt, 160, "Question"), format: q.format,
      points: integer(q.points, 1, 1000, "Points"), multiplier: integer(q.multiplier, 1, 3, "Multiplier")
    };
    if (q.format === "pairs") {
      if (!Array.isArray(q.pairs)) throw new Error("Enter the matching pairs.");
      integer(q.pairs.length, 2, 4, "Pair count");
      result.pairs = q.pairs.map(function (p) {
        if (!Array.isArray(p) || p.length !== 2) throw new Error("Each pair needs two entries.");
        return [line(p[0], 80, "Left entry"), line(p[1], 80, "Right entry")];
      });
      unique(result.pairs.map(function (p) { return p[0]; }), "Left entries");
      unique(result.pairs.map(function (p) { return p[1]; }), "Right entries");
      return result;
    }
    if (!Array.isArray(q.options) || !Array.isArray(q.correct)) throw new Error("Enter the choices and mark the correct answer.");
    integer(q.options.length, 2, 4, "Choice count");
    result.options = unique(q.options.map(function (v) { return line(v, 80, "Choice"); }), "Choices");
    integer(q.correct.length, 1, q.format === "choice" ? 1 : q.options.length, "Correct answer count");
    result.correct = q.correct.map(function (v) { return integer(v, 0, q.options.length - 1, "Correct choice index"); });
    if (new Set(result.correct).size !== result.correct.length) throw new Error("Mark each correct answer once.");
    return result;
  }

  function questions(list, minimum) {
    if (!Array.isArray(list)) throw new Error("The question list is missing.");
    integer(list.length, minimum, MAX_QUESTIONS, "Question count");
    return list.map(function (q, index) {
      try { return question(q); }
      catch (err) { throw new Error("Question " + (index + 1) + ". " + err.message); }
    });
  }

  function teams(count, existing = []) {
    var colors = ["#e03131", "#2f80ed", "#289e57", "#ef9424", "#9561de", "#00aabb"];
    return Array.from({ length: count }, (_, i) => existing[i] ||
      { name: "Team " + (i + 1), color: colors[i % colors.length], fmt: "" });
  }

  function fitPlayers(s, capacity) {
    return Math.min(s.maxPlayers, s.teams ? capacity - capacity % 2 : capacity);
  }

  function config(data, capacity) {
    if (!data || typeof data !== "object") throw new Error("The configuration is missing.");
    var mode = data.mode === undefined ? "kahoot" : data.mode;
    if (typeof mode !== "string" || !Object.hasOwn(Loot.modes, mode)) throw new Error("Invalid spectator game mode.");
    var result = defaults(capacity, mode);
    ["lateJoin", "penalty"].concat(mode === "fish" ? ["distractions"] : []).forEach(function (key) {
      if (data[key] === undefined) return;
      if (typeof data[key] !== "boolean") throw new Error("Invalid on/off setting for " + key + ".");
      result[key] = data[key];
    });
    if (data.penaltyPoints !== undefined) result.penaltyPoints = integer(data.penaltyPoints, 1, 50, "Wrong-answer penalty");
    if (Loot.tables[mode]) {
      result.duration = integer(data.duration, 15, 1800, "Duration in seconds");
      result.loot = Loot.clean(data.loot, mode);
      if (mode === "fish" && !result.distractions && result.loot.jelly === 100) {
        throw new Error("Give another catch a nonzero probability when distractions are off.");
      }
    }
    toggles.forEach(function (key) {
      if (key === "powerUps" && mode !== "kahoot") return;
      if ((key === "partial" || key === "powerUps") && data[key] === undefined) return;
      if (typeof data[key] !== "boolean") throw new Error("Invalid on/off setting for " + key + ".");
      result[key] = data[key];
    });
    result.maxPlayers = integer(data.maxPlayers, mode === "kahoot" ? 2 : 1, capacity, "Max players for this room");
    if (mode === "kahoot" && data.teams !== undefined) {
      if (result.maxPlayers % 2) throw new Error("Max players must be even in Team mode.");
      if (!Array.isArray(data.teams)) throw new Error("Invalid teams.");
      integer(data.teams.length, 2, Math.min(64, result.maxPlayers), "Number of teams");
      var names = new Set();
      result.teams = data.teams.map(function (team) {
        var name = typeof team?.name === "string" && team.name.trim();
        if (!name || name.length > 16 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name) || names.has(name.toLowerCase())) throw new Error("Give each team a unique name of up to 16 characters.");
        names.add(name.toLowerCase());
        if (typeof team.color !== "string" || !/^#[0-9a-f]{6}$/i.test(team.color)) throw new Error("Invalid team color.");
        return { name, color: team.color, fmt: typeof team.fmt === "string" && /^[biu]{1,3}$/.test(team.fmt) ? team.fmt : "" };
      });
    }
    result.rounds = integer(data.rounds, 1, MAX_QUESTIONS, "Round count");
    result.choices = integer(data.choices, 2, 4, "Choice or pair count");
    result.previewSeconds = integer(data.previewSeconds, 5, 20, "Preview time");
    if (!hasFormat(data.format)) throw new Error("Invalid answer format.");
    result.format = data.format;
    if (["Science", "Math", "Social", "Geography"].includes(data.subject)) result.subject = data.subject;
    result.questions = questions(data.questions, 0);
    if (data.rules !== undefined) result.rules = wheelRules(data.rules);
    if (mode === "kahoot" && data.power !== undefined) result.power = PGPower.clean(data.power);
    if (data.nameFilterOptions !== undefined) result.nameFilterOptions = Filter.options(data.nameFilterOptions);
    if (data.nameFilters !== undefined) result.nameFilters = Filter.custom(data.nameFilters, result.nameFilterOptions);
    return result;
  }

  function wheelRules(rules) {
    if (!rules || typeof rules.extreme !== "boolean" || !Game.TIMES.some(function (t) { return t[0] === rules.time; })
      || !rules.levelColors || typeof rules.levelColors !== "object" || Array.isArray(rules.levelColors)
      || !rules.weights || typeof rules.weights !== "object") {
      throw new Error("Invalid wheel settings.");
    }
    var weights = {}, total = 0;
    PGAdvanced.LEVEL_IDS.forEach(function (id) {
      var value = rules.weights[id], cents = Math.round(value * 100);
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100 || Math.abs(value * 100 - cents) > 1e-6) {
        throw new Error("Each difficulty probability must be 0–100% with up to two decimals.");
      }
      weights[id] = value;
      total += cents;
    });
    if (total !== 10000) throw new Error("The difficulty probabilities must add up to 100%.");
    return { extreme: rules.extreme, time: rules.time, levelColors: Game.cleanCustom(rules).levelColors, weights };
  }

  function tierWeights() {
    var levels = Wheel.slices.slice(0, 8), sum = levels.reduce(function (total, level) { return total + level.weight; }, 0);
    var allocated = 0, weights = {};
    levels.forEach(function (level, i) {
      var cents = i + 1 === levels.length ? 10000 - allocated : Math.round(level.weight * 10000 / sum);
      weights[level.id] = cents / 100;
      allocated += cents;
    });
    return weights;
  }

  function load(capacity, mode) {
    mode = mode || "kahoot";
    try {
      var s = JSON.parse(sessionStorage.getItem(mode === "kahoot" ? STORAGE : STORAGE + "-" + mode));
      if (s) {
        s.maxPlayers = fitPlayers(s, capacity);
        var saved = config(s, capacity);
        if (saved.mode === mode) return saved;
      }
    } catch (err) {}
    return defaults(capacity, mode);
  }

  function save(s) {
    sessionStorage.setItem(s.mode && s.mode !== "kahoot" ? STORAGE + "-" + s.mode : STORAGE, JSON.stringify(s));
  }

  function file(kind, data) {
    return JSON.stringify({ app: "PlayGloss", kind, version: 1, data });
  }

  function readFile(text, kind, capacity) {
    var value = JSON.parse(text);
    if (kind === "quiz-config") return readConfig(value, null, capacity);
    if (!value || value.app !== "PlayGloss" || value.kind !== kind || value.version !== 1) {
      throw new Error("Choose a PlayGloss question set.");
    }
    return questions(value.data, 1);
  }

  function readConfig(value, mode, capacity, fitCapacity) {
    if (!value || value.app !== "PlayGloss" || value.kind !== "quiz-config" || value.version !== 1) {
      throw new Error("Choose a PlayGloss spectator configuration.");
    }
    if (mode && value.data && (value.data.mode || "kahoot") !== mode) {
      throw new Error("Choose a configuration for " + Loot.modes[mode] + ".");
    }
    var stored = config(value.data, fitCapacity ? MAX_PLAYERS : capacity);
    if (!stored.rules) throw new Error("The wheel settings are missing.");
    if (fitCapacity) {
      stored.maxPlayers = fitPlayers(stored, capacity);
      if (stored.teams?.length > stored.maxPlayers) throw new Error("This room has fewer seats than teams.");
    }
    return stored;
  }

  function deviceCapacity(internet) {
    if (internet) return Promise.resolve(PGAdvanced.enabled() && PGInternet.supported() && PGInternet.endpoint() ? MAX_PLAYERS : 0);
    if (typeof window === "undefined" || !window.__TAURI__ || !window.__TAURI__.core) return Promise.resolve(0);
    return window.__TAURI__.core.invoke("quiz_capacity").then(function (n) {
      return Number.isInteger(n) && n >= 2 && n <= MAX_PLAYERS ? n : 0;
    }).catch(function () { return 0; });
  }

  function enabled(internet) {
    try { return PGAdvanced.enabled() && (internet || localStorage.getItem("online") === "1"); }
    catch (err) { return false; }
  }

  function shuffle(values, random) {
    for (var i = values.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1)), item = values[i];
      values[i] = values[j];
      values[j] = item;
    }
    return values;
  }

  function match(prompt, pairs, points, random) {
    var order = shuffle(pairs.map(function (_, i) { return i; }), random);
    return { prompt, format: "pairs", points,
      left: pairs.map(function (p) { return p[0]; }),
      options: order.map(function (i) { return pairs[i][1]; }),
      correct: pairs.map(function (_, i) { return order.indexOf(i); }) };
  }

  function customQuestion(q, random) {
    var points = q.points * q.multiplier;
    if (q.format === "pairs") return match(q.prompt, q.pairs, points, random);
    return { prompt: q.prompt, format: q.format, points, options: q.options, correct: q.correct };
  }

  function wordQuestion(words, settings, level, random) {
    if (settings.format === "pairs") {
      return match("Match each word to its meaning.", words.map(function (w) { return [w.word, w.meaning]; }), level.points, random);
    }
    var options = shuffle(words.map(function (w) { return w.meaning; }).concat(
      words[0].wrong.filter(function (meaning) {
        return words.every(function (w) { return w.meaning !== meaning; });
      }).slice(0, settings.choices - words.length)
    ), random);
    return { prompt: words.length === 1 ? "What does “" + words[0].word + "” mean?"
      : "Select the meanings of “" + words[0].word + "” and “" + words[1].word + "”.",
      format: settings.format, points: level.points, options,
      correct: words.map(function (word) { return options.indexOf(word.meaning); }) };
  }

  function assignWords(ids, bank, level, settings, extreme, random) {
    var pool = shuffle(Array.from({ length: bank.count(level.id, extreme) }, function (_, i) { return i; }), random);
    var count = settings.format === "pairs" ? settings.choices : settings.format === "tick" && settings.choices > 2 ? 2 : 1;
    if (pool.length < count) throw new Error("This tier does not have enough words for every player.");
    var assigned = new Map(), offset = 0;
    ids.forEach(function (id) {
      if (pool.length - offset < count) { pool = shuffle(pool, random); offset = 0; }
      var words = [];
      while (words.length < count && offset < pool.length) {
        var candidate = bank.get(level.id, extreme, pool[offset++]);
        if (words.every(function (w) { return w.meaning !== candidate.meaning; })) words.push(candidate);
      }
      if (words.length !== count) throw new Error("This tier does not have enough distinct meanings.");
      assigned.set(id, wordQuestion(words, settings, level, random));
    });
    return assigned;
  }

  function drawWord(bank, level, settings, extreme, random, previous) {
    var size = bank.count(level.id, extreme), ids = [], words = [];
    var count = settings.format === "pairs" ? settings.choices : settings.format === "tick" && settings.choices > 2 ? 2 : 1;
    var start = Math.floor(random() * size), last = previous && previous.level === level.id ? previous.ids : [];
    for (var i = 0; i < size && words.length < count; i++) {
      var index = (start + i) % size, word = bank.get(level.id, extreme, index);
      if (!last.includes(index) && words.every(function (old) { return old.meaning !== word.meaning; })) {
        ids.push(index);
        words.push(word);
      }
    }
    if (words.length !== count) return assignWords([0], bank, level, settings, extreme, random).get(0);
    var q = wordQuestion(words, settings, level, random);
    q.wordIds = { level: level.id, ids };
    return q;
  }

  function publicQuestion(q, preview) {
    var p = { prompt: q.prompt, format: q.format, points: q.points };
    if (q.left) p.left = q.left;
    if (!preview) p.options = q.options;
    return p;
  }

  function validAnswer(q, answer) {
    if (!q || !Array.isArray(answer) || !answer.length || answer.length > q.options.length) return false;
    if (q.format === "choice" && answer.length !== 1) return false;
    if (q.format === "pairs" && answer.length !== q.left.length) return false;
    return new Set(answer).size === answer.length && answer.every(function (i) {
      return Number.isInteger(i) && i >= 0 && i < q.options.length;
    });
  }

  function grade(q, answer, timed, elapsed, duration, partial) {
    var correct = !!answer && answer.length === q.correct.length && q.correct.every(function (i, k) {
      return q.format === "pairs" ? answer[k] === i : answer.indexOf(i) >= 0;
    });
    var share = correct ? 1 : 0;
    if (!correct && partial !== false && answer && q.format === "pairs") {
      share = q.correct.filter(function (i, k) { return answer[k] === i; }).length / q.correct.length;
    } else if (!correct && partial !== false && answer && q.format === "tick") {
      var hits = answer.filter(function (i) { return q.correct.indexOf(i) >= 0; }).length;
      var mistakes = answer.length - hits;
      share = Math.max(0, hits - mistakes) / q.correct.length;
    }
    var used = Math.max(0, Math.min(1, elapsed / duration));
    return { correct, points: Math.round(q.points * share * (timed ? 1 - used / 2 : 1)) };
  }

  function standings(players, previous, streaks, random, limit) {
    var ordered = Array.from(players).sort(function (a, b) { return b.score - a.score || (b.quizPoints || 0) - (a.quizPoints || 0) || a.order - b.order; });
    var ranks = new Map(), rows = ordered.map(function (p, i) {
      var rank = i + 1, old = previous.get(p.id);
      ranks.set(p.id, rank);
      var row = { name: p.name, rank, score: p.score, streak: streaks ? p.streak : 0,
        move: old == null ? 0 : Math.sign(old - rank) };
      if (p.fmt) row.fmt = p.fmt;
      if (p.contributors) Object.assign(row, { color: p.color, contributors: p.contributors });
      return row;
    });
    var max = streaks ? Math.max(0, ...ordered.map(function (p) { return p.streak; })) : 0;
    var tied = max >= 3 ? ordered.filter(function (p) { return p.streak === max; }) : [];
    var leader = tied.length ? tied[Math.floor(random() * tied.length)] : null;
    var highest = leader ? { name: leader.name, streak: max } : null;
    if (leader && leader.fmt) highest.fmt = leader.fmt;
    return { rows: rows.slice(0, limit === undefined ? 5 : limit), ranks, highest };
  }

  return { FORMATS, LAUNCH, MAX_QUESTIONS, CUSTOM_SECONDS, MAX_PLAYERS,
    teams, fitPlayers, defaults, config, load, save, question, file, readFile, readConfig,
    deviceCapacity, enabled, tierWeights, customQuestion, assignWords,
    drawWord, publicQuestion, validAnswer, grade, standings };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGQuiz;