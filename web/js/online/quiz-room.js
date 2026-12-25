var QuizRoom = (function () {
  "use strict";
  var NameStyle = typeof module !== "undefined" && module.exports ? require("../name-style") : PGNameStyle;

  function Room(o) {
    this.o = o;
    this.settings = o.settings;
    this.power = o.power && this.settings.powerUps && (this.settings.mode == null || this.settings.mode === "kahoot")
      ? PGPower.clean(o.power) : null;
    this.nameFilter = Filter.forTerms(this.settings.nameFilters, this.settings.nameFilterOptions);
    this.key = Proto.newKey();
    this.peers = new Map();
    this.players = new Map();
    this.chats = new Map();
    this.chatId = 0;
    this.tokens = new Map();
    this.pending = new Map();
    this.phase = "lobby";
    this.round = 0;
    this.total = this.settings.tiers ? this.settings.rounds : this.settings.questions.length;
    this.timer = null;
    this.lobbyTimer = null;
    this.questions = new Map();
    this.answers = new Map();
    this.previous = new Map();
    this.order = 0;
    this.closed = false;
    this.locked = false;
    this.random = o.random || Math.random;
    this.now = o.now || Date.now;
    this.eggChance = Wheel.eggChance(o.eggRules);
    this.eggSlice = this.eggChance ? Wheel.slices[Wheel.slices.length - 1] : null;
    this.hitEgg = false;
  }

  Room.prototype.tell = function (peer, message) {
    if (peer) this.o.send(peer.id, peer.channel.send(message));
  };

  Room.prototype.drop = function (peer, why) {
    this.tell(peer, { t: "closed", why });
    this.detach(peer);
    this.o.drop(peer.id);
  };

  Room.prototype.detach = function (peer) {
    this.peers.delete(peer.id);
    this.pending.delete(peer.id);
    if (peer.player) {
      peer.player.peer = null;
      peer.player.away = true;
    }
  };

  Room.prototype.lost = function (id) {
    var peer = this.peers.get(id);
    if (!peer) return;
    this.detach(peer);
    this.lobbyChanged();
  };

  Room.prototype.rejectPeer = function (peer, why) {
    if (peer.player && this.phase === "lobby") {
      this.players.delete(peer.player.id);
      this.tokens.delete(peer.player.token);
    }
    this.drop(peer, why);
    this.lobbyChanged();
  };

  Room.prototype.receive = function (id, text) {
    if (this.closed) return;
    var peer = this.peers.get(id), now = this.now();
    if (!peer) {
      var hello = Proto.hostReadHello(this.key, text);
      if (!hello) return this.o.drop(id);
      if (this.peers.size >= this.settings.maxPlayers * 2 + 8) {
        this.o.send(id, Proto.hostRefuse(this.key, "The room is busy. Try again shortly."));
        this.o.drop(id);
        return;
      }
      var accepted = Proto.hostAccept(this.key, hello);
      this.peers.set(id, { id, channel: accepted.chan, created: now, updated: now, budget: 30, strikes: 0 });
      this.o.send(id, accepted.text);
      return;
    }
    peer.budget = Math.min(30, peer.budget + Math.max(0, now - peer.updated) * 0.003);
    peer.updated = now;
    if (peer.budget < 1) return this.rejectPeer(peer, "Too many messages.");
    peer.budget--;
    var msg = peer.channel.recv(text);
    if (msg) {
      if (msg.t === "join" && !peer.player && !this.pending.has(id)) return this.join(peer, msg);
      if (msg.t === "leave") return this.rejectPeer(peer, "You left the room.");
      if (peer.player && msg.t === "chat") return this.chat(peer.player, msg);
      if (peer.player && this.play(peer.player, msg)) return;
    }
    if (++peer.strikes >= 5) this.rejectPeer(peer, "Too many invalid messages.");
  };

  Room.prototype.mute = function (player) {
    if (this.players.get(player.id) !== player) return;
    player.muted = !player.muted;
    this.tell(player.peer, { t: "chat", muted: player.muted });
    this.o.change();
  };

  Room.prototype.chat = function (player, msg) {
    if (this.closed) return;
    var team = msg.team ?? -1, teams = this.settings.teams;
    var reply = event => player ? this.tell(player.peer, event) : this.o.chat?.(event);
    var reject = error => reply({ t: "chat", error });
    if (team !== -1 && (!teams || !Number.isInteger(team) || team < 0 || team >= teams.length ||
        (player && player.team !== team))) return reject("Channel unavailable.");
    var log = this.chats.get(team) || [];
    var author = player ? player.order : -1;
    var entry = msg.id == null ? null : log.find(m => m.id === msg.id);
    if (msg.id != null && (!entry || (player && entry.author !== author))) return reject("Message unavailable.");
    if (msg.remove === true) {
      if (!entry) return;
      log.splice(log.indexOf(entry), 1);
    } else {
      if (player?.muted) return reject("The host muted you.");
      var text = typeof msg.text === "string" ? msg.text.trim() : "";
      if (!text || text.length > 280 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text)) return reject("Enter 1–280 characters.");
      if (this.nameFilter.bad(text)) return reject("Blocked by the room filter.");
      if (player && !entry) {
        if (this.now() < player.nextPost) return reject("Wait a moment before sending again.");
        player.nextPost = this.now() + 750;
      }
      if (!entry) {
        entry = { id: ++this.chatId, author, name: player ? player.name : "Host" };
        this.chats.set(team, log);
        log.push(entry);
        if (log.length > 50) log.shift();
      } else entry.edited = player ? "edited" : "edited by host";
      entry.text = text;
      entry.fmt = NameStyle.clean(msg.fmt);
    }
    var event = { t: "chat", team, item: msg.remove === true ? { id: entry.id } : entry };
    this.players.forEach(p => {
      if (team === -1 || p.team === team) this.tell(p.peer, { ...event, ack: p === player });
    });
    this.o.chat?.({ ...event, ack: !player });
  };

  Room.prototype.play = function (player, message) {
    if (message.t !== "answer" || !Number.isInteger(message.round)) return false;
    return this.answer(player, message.round, message.answer, message.power) !== false;
  };

  Room.prototype.admissionError = function () {
    if (this.locked) return "The host has locked the room.";
    if (this.phase === "podium" || this.phase === "finished") return "The game has finished.";
    if (this.phase !== "lobby" && this.settings.lateJoin === false) return "The game has already started.";
    return "";
  };

  Room.prototype.setLocked = function (locked) {
    this.locked = locked;
    var me = this;
    if (locked) this.pending.forEach(function (peer) { me.drop(peer, "The host has locked the room."); });
    this.lobbyChanged();
  };

  Room.prototype.join = function (peer, msg) {
    var existing = this.tokens.get(msg.token);
    if (existing) {
      if (existing.peer) this.drop(existing.peer, "This player rejoined on another connection.");
      this.connect(peer, existing);
      this.lobbyChanged();
      return;
    }
    var unavailable = this.admissionError();
    if (unavailable) return this.drop(peer, unavailable);
    if (this.o.password && msg.password !== this.o.password) {
      peer.passwordTries = (peer.passwordTries || 0) + (msg.password === undefined ? 0 : 1);
      if (peer.passwordTries >= 5) return this.drop(peer, "Too many incorrect password attempts.");
      return this.tell(peer, { t: "password", incorrect: msg.password !== undefined });
    }
    var name = typeof msg.name === "string" ? msg.name.trim().replace(/\s+/g, " ") : "";
    if (!name || name.length > 16 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name) || this.nameFilter.bad(name)) {
      return this.drop(peer, "Enter a suitable name of 1–16 characters.");
    }
    if (this.players.size + this.pending.size >= this.settings.maxPlayers) return this.drop(peer, "The room is full.");
    var lower = name.toLowerCase();
    if (Array.from(this.players.values()).some(function (p) { return p.name.toLowerCase() === lower; })
      || Array.from(this.pending.values()).some(function (p) { return p.name.toLowerCase() === lower; })) {
      return this.drop(peer, "That player name is in use.");
    }
    peer.name = name;
    peer.fmt = NameStyle.clean(msg.fmt);
    peer.profile = this.o.profiles ? this.o.profiles.sanitizeQuiz(msg.profile) : null;
    this.pending.set(peer.id, peer);
    if (this.settings.approve) {
      this.tell(peer, { t: "waiting" });
      this.o.change();
    } else this.approve(peer.id);
  };

  Room.prototype.connect = function (peer, player) {
    peer.player = player;
    peer.artSent = new Map();
    player.peer = peer;
    player.away = false;
    this.tell(peer, { t: "joined", token: player.token, name: player.name, author: player.order, team: player.team, muted: !!player.muted });
    this.sendState(player);
  };

  Room.prototype.approve = function (id, hideArt) {
    var peer = this.pending.get(id);
    if (!peer) return;
    var unavailable = this.admissionError();
    if (unavailable) { this.drop(peer, unavailable); this.lobbyChanged(); return; }
    this.pending.delete(id);
    var player = { id, name: peer.name, fmt: peer.fmt, token: Proto.hexId(), score: 0, streak: 0, inventory: {}, order: this.order++, away: false,
      profile: peer.profile, artHidden: !!hideArt };
    peer.profile = null;
    if (this.settings.teams) {
      var sizes = this.settings.teams.map(() => 0);
      this.players.forEach(p => sizes[p.team]++);
      player.team = sizes.indexOf(Math.min(...sizes));
    }
    this.players.set(id, player);
    this.tokens.set(player.token, player);
    this.connect(peer, player);
    this.lobbyChanged();
  };

  Room.prototype.refuse = function (id) {
    var peer = this.pending.get(id);
    if (!peer) return;
    this.drop(peer, "The host declined your request.");
    this.lobbyChanged();
  };

  Room.prototype.remove = function (player) {
    if (this.phase !== "lobby" || !this.players.has(player.id)) return;
    this.tokens.delete(player.token);
    this.players.delete(player.id);
    if (player.peer) this.drop(player.peer, "You were removed from the room.");
    this.lobbyChanged();
  };

  Room.prototype.hideArt = function (player, hide) {
    if (!this.players.has(player.id) || !player.profile) return;
    player.artHidden = !!hide;
    if (this.phase === "lobby") this.lobbyChanged();
    else if (this.phase === "leaderboard" || this.phase === "podium") this.broadcast();
  };

  Room.prototype.art = function (name) {
    for (var player of this.players.values()) {
      if (player.name === name) return player.artHidden ? null : player.profile;
    }
    return null;
  };

  Room.prototype.sendArt = function (peer, names) {
    var visible = new Map(), changes = [], removed = [];
    this.players.forEach(function (p) { if (!p.artHidden && p.profile) visible.set(p.name, p.profile); });
    if (this.phase === "lobby") peer.artSent.forEach(function (_, name) {
      if (!visible.has(name)) { removed.push(name); peer.artSent.delete(name); }
    });
    names.forEach(function (name) {
      var art = visible.get(name), old = peer.artSent.get(name);
      if (art === old || !art && !old) return;
      changes.push([name, art]);
      if (art) peer.artSent.set(name, art);
      else peer.artSent.delete(name);
    });
    if (removed.length) this.tell(peer, { t: "profiles", removed });
    for (var i = 0; i < changes.length; i += 3) this.tell(peer, { t: "profiles", art: changes.slice(i, i + 3) });
  };

  Room.prototype.expire = function (peers) {
    var me = this, changed = false;
    var idle = new Map(peers.map(function (p) { return [p.id, p.idle]; }));
    this.peers.forEach(function (peer) {
      var absent = !idle.has(peer.id) || idle.get(peer.id) >= 35;
      if (peer.player) {
        if (peer.player.away !== absent) {
          peer.player.away = absent;
          changed = true;
        }
      } else if ((me.now() - peer.created) >= 35000 && (absent || !me.pending.has(peer.id))) {
        me.drop(peer, "The join request expired.");
        changed = true;
      }
    });
    if (changed) this.lobbyChanged();
  };

  Room.prototype.lobbyChanged = function () {
    this.o.change();
    if (this.phase !== "lobby" || this.lobbyTimer) return;
    var me = this;
    this.lobbyTimer = setTimeout(function () {
      me.lobbyTimer = null;
      if (!me.closed && me.phase === "lobby") me.broadcast();
    }, 200);
  };

  Room.prototype.sendState = function (player) {
    if (!player.peer) return;
    var phase = this.phase, q = this.questions.get(player.id);
    var state = { t: "state", phase, round: this.round, total: this.total, score: player.score,
      mode: this.settings.mode || "kahoot" };
    if (this.settings.teams) {
      state.team = this.settings.teams[player.team];
      var total = 0;
      this.players.forEach(p => { if (p.team === player.team) total += p.score; });
      state.teamScore = this.owners ? this.territory(player.team) : Number(PGPower.format(total));
      if (this.owners && (phase === "podium" || phase === "finished")) state.map = this.map(player.team);
    }
    if (phase === "lobby") {
      var roster = Array.from(this.players.values());
      if (state.team) state.teammates = roster.map(p => p.team === player.team);
      state.names = roster.map(function (p) { return p.name; });
      var formats = roster.map(function (p) { return p.fmt; });
      if (formats.some(Boolean)) state.nameFormats = formats;
    } else if (!q && ["spinning", "egg", "preview", "question", "reveal"].includes(phase)) {
      state.phase = "ready";
    } else if (phase === "spinning") {
      if (this.hitEgg) state.level = this.eggSlice.label;
    } else if (phase === "egg") {
      state.eggOdds = this.surpriseOdds();
    } else if (q && (phase === "preview" || phase === "question" || phase === "reveal")) {
      state.question = PGQuiz.publicQuestion(q, phase === "preview");
      state.leftMs = Math.max(0, this.deadline - this.now());
      state.submitted = this.answers.has(player.id);
      if (this.power && phase === "question" && !state.submitted) {
        state.power = this.power;
        state.powerOptions = PGPower.armed.filter(function (id) { return player.inventory[id] > 0; })
          .map(function (id) { return { id, count: player.inventory[id] }; });
        state.reward = this.reward;
      }
      if (phase === "reveal") {
        var a = this.answers.get(player.id);
        state.result = { answer: a ? a.answer : null, correct: q.correct,
          ok: !!(a && a.correct), partial: !!(a && a.partial), power: a && a.power, points: a ? a.points : 0 };
        state.distribution = this.distribution(player.id);
      }
    } else if (phase === "leaderboard") {
      state.rows = this.leaders.rows;
      state.highest = this.leaders.highest;
    } else if (phase === "podium") {
      state.rows = this.leaders.rows.slice(0, 3);
    }
    if (state.names) this.sendArt(player.peer, state.names);
    else if (state.rows && !state.team) this.sendArt(player.peer, state.rows.map(function (row) { return row.name; }));
    this.tell(player.peer, state);
  };

  Room.prototype.broadcast = function () {
    var me = this;
    this.players.forEach(function (player) { me.sendState(player); });
  };

  Room.prototype.setPhase = function (phase, fn, ms) {
    clearTimeout(this.timer);
    this.phase = phase;
    if (phase === "podium" || phase === "finished") {
      var me = this;
      this.pending.forEach(function (peer) { me.drop(peer, "The game has finished."); });
    }
    this.timer = fn ? setTimeout(fn.bind(this), ms) : null;
    this.broadcast();
    this.o.change();
  };

  Room.prototype.minimumPlayers = 2;

  Room.prototype.canStart = function () {
    if (this.phase !== "lobby") return false;
    var present = Array.from(this.players.values()).filter(p => !p.away);
    return this.settings.teams ? new Set(present.map(p => p.team)).size >= 2 : present.length >= this.minimumPlayers;
  };

  Room.prototype.start = function () {
    if (!this.canStart()) return;
    this.setPhase("ready");
    if (this.settings.lateJoin === false) {
      var me = this;
      this.pending.forEach(function (peer) { me.drop(peer, "The game has started."); });
      this.o.change();
    }
  };

  Room.prototype.pickLevel = function () {
    var levels = this.o.levels, run = this.o.rules;
    var weights = levels.map(function (lv, i) {
      var id = run.extreme ? levels[levels.length - 1 - i].id : lv.id;
      return run.weights[id];
    });
    var r = this.random() * weights.reduce(function (a, b) { return a + b; }, 0);
    for (var i = 0; i < levels.length; i++) {
      r -= weights[i];
      if (r < 0) return levels[i];
    }
    for (var j = levels.length - 1; j >= 0; j--) if (weights[j] > 0) return levels[j];
    throw new Error("At least one difficulty tier needs a nonzero probability.");
  };

  Room.prototype.next = function () {
    if (this.phase !== "ready" && this.phase !== "leaderboard" && this.phase !== "reveal") return;
    if (this.phase === "reveal" && this.settings.leaderboard) return this.setPhase("leaderboard");
    if (this.round === this.total) return this.setPhase(this.settings.podium ? "podium" : "finished");
    var ids = Array.from(this.players.keys());
    this.hitEgg = this.eggChance > 0 && this.random() < this.eggChance;
    if (this.settings.tiers) {
      this.level = this.pickLevel();
      this.questions = PGQuiz.assignWords(ids, this.o.words, this.level, this.settings, this.o.rules.extreme, this.random);
      this.duration = this.o.seconds(this.level) * 1000;
    } else {
      this.level = null;
      var q = PGQuiz.customQuestion(this.settings.questions[this.round], this.random);
      this.questions = new Map(ids.map(function (id) { return [id, q]; }));
      this.duration = PGQuiz.CUSTOM_SECONDS * 1000;
    }
    this.round++;
    this.answers.clear();
    if (this.level) this.setPhase("spinning", this.land, this.o.spinMs);
    else this.land();
  };

  Room.prototype.land = function () {
    if (this.hitEgg) this.setPhase("egg");
    else this.preview();
  };

  Room.prototype.surpriseOdds = function () {
    return this.phase === "egg" ? Wheel.eggOdds(this.o.eggRules) : null;
  };

  Room.prototype.continueEgg = function () {
    if (this.phase !== "egg") return;
    this.hitEgg = false;
    if (this.level) this.setPhase("spinning", this.land, this.o.spinMs);
    else this.preview();
  };

  Room.prototype.preview = function () {
    if (!this.settings.preview) return this.openQuestion();
    var delay = this.settings.previewSeconds * 1000;
    this.deadline = this.now() + delay;
    this.setPhase("preview", this.openQuestion, delay);
  };

  Room.prototype.openQuestion = function () {
    if (this.power) {
      var power = this.power;
      var possible = power.enabled, starter = ["x2", "shield"][this.round - 1];
      var reward = this.reward = possible.includes(starter) ? starter : possible[Math.floor(this.random() * possible.length)];
      var points = PGPower.freePoints(reward, power);
      this.players.forEach(function (player) {
        if (points) player.score = Number(PGPower.format(player.score + points));
        else if (reward) player.inventory[reward] = (player.inventory[reward] || 0) + 1;
      });
    }
    this.opened = this.now();
    this.deadline = this.opened + this.duration;
    this.setPhase("question", this.reveal, this.duration);
  };

  Room.prototype.answer = function (player, round, answer, powerId) {
    if (this.phase !== "question" || round !== this.round || this.answers.has(player.id)) return;
    var now = this.now();
    if (now >= this.deadline) return this.reveal();
    var q = this.questions.get(player.id);
    if (!q) return;
    if (!PGQuiz.validAnswer(q, answer)) return false;
    var grade = PGQuiz.grade(q, answer, this.settings.timed, now - this.opened, this.duration, this.settings.partial);
    grade.partial = !grade.correct && grade.points > 0;
    grade.power = this.usePower(player, q, grade, powerId, now - this.opened, this.duration);
    if (!grade.correct && this.settings.penalty) grade.points -= this.settings.penaltyPoints;
    this.answers.set(player.id, { answer, correct: grade.correct, partial: grade.partial, power: grade.power, points: grade.points });
    if (this.answers.size === this.questions.size) this.reveal();
    else {
      this.tell(player.peer, { t: "recorded", round: this.round });
      this.o.change();
    }
  };

  Room.prototype.usePower = function (player, q, grade, powerId, elapsed, duration) {
    var usedPower = null;
    if (this.power && this.power.enabled.includes(powerId) && PGPower.armed.includes(powerId) && player.inventory[powerId] > 0) {
      player.inventory[powerId]--;
      usedPower = powerId;
      if (grade.correct) grade.points *= PGPower.multiplier(powerId);
      else if (powerId === "shield") {
        var full = PGQuiz.grade(q, q.correct, this.settings.timed, elapsed, duration, false);
        grade.points = Math.max(grade.points, Number(PGPower.format(full.points * this.power.shield / 100)));
      }
    }
    return usedPower;
  };

  Room.prototype.reveal = function () {
    if (this.phase !== "question") return;
    var me = this;
    this.players.forEach(function (player) {
      var a = me.answers.get(player.id);
      if (a) player.score = Number(PGPower.format(player.score + a.points));
      player.streak = a && a.correct ? player.streak + 1 : 0;
    });
    var entries = this.players.values();
    if (this.settings.teams) {
      var teams = this.settings.teams.map((team, id) => ({ ...team, id, order: id, score: 0, streak: 0, contributors: [] }));
      this.players.forEach(function (p) {
        var team = teams[p.team];
        team.score += p.score;
        team.streak = Math.max(team.streak, p.streak);
        team.contributors.push({ name: p.name, fmt: p.fmt, score: p.score });
      });
      entries = teams.filter(team => team.contributors.length);
      entries.forEach(function (team) {
        team.score = Number(PGPower.format(team.score));
        team.contributors = team.contributors.sort((a, b) => b.score - a.score).slice(0, 3);
      });
    }
    this.leaders = PGQuiz.standings(entries, this.previous, this.settings.streaks, this.random);
    this.previous = this.leaders.ranks;
    this.setPhase("reveal");
  };

  Room.prototype.roundSummary = function () {
    var summary = { correct: 0, partial: 0, incorrect: 0, unanswered: 0 };
    var me = this;
    this.questions.forEach(function (_, id) {
      var answer = me.answers.get(id);
      summary[!answer ? "unanswered" : answer.correct ? "correct" : answer.partial ? "partial" : "incorrect"]++;
    });
    return summary;
  };

  Room.prototype.distribution = function (id) {
    var me = this, q = this.questions.get(id), counts = q.options.map(function () { return 0; });
    var matches = q.format === "pairs" ? q.left.map(function () { return counts.slice(); }) : null;
    var summary = { correct: 0, partial: 0, incorrect: 0, unanswered: 0 };
    var assigned = 0;
    this.questions.forEach(function (other, playerId) {
      var a = me.answers.get(playerId);
      summary[!a ? "unanswered" : a.correct ? "correct" : a.partial ? "partial" : "incorrect"]++;
      if (other !== q) return;
      assigned++;
      if (a) a.answer.forEach(function (i, k) {
        if (matches) matches[k][i]++;
        else counts[i]++;
      });
    });
    return { counts, matches, assigned, summary };
  };

  Room.prototype.stop = function () {
    if (this.closed) return;
    this.closed = true;
    this.chats.clear();
    this.o.chat?.({ closed: true });
    clearTimeout(this.timer);
    clearTimeout(this.lobbyTimer);
    var me = this;
    this.peers.forEach(function (peer) { me.tell(peer, { t: "closed", why: "The host closed the room." }); });
  };

  return Room;
})();
if (typeof module !== "undefined" && module.exports) module.exports = QuizRoom;