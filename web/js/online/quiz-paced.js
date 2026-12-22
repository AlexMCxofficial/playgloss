var QuizPaced = (function () {
  "use strict";

  var Room = typeof module !== "undefined" && module.exports ? require("./quiz-room") : QuizRoom;
  var Loot = typeof module !== "undefined" && module.exports ? require("./quiz-loot") : QuizLoot;
  var lures = ["Cork", "Copper", "Glass", "Moon"];
  var INCORRECT_WAIT_MS = 3000;

  function Pace(options) {
    Room.call(this, options);
    this.mode = this.settings.mode;
    this.dragonsGold = 0;
    this.frenzyUntil = 0;
    this.feed = [];
    this.feedTimer = null;
    this.notices = [];
  }
  Pace.prototype = Object.create(Room.prototype);
  Pace.prototype.constructor = Pace;
  Pace.prototype.minimumPlayers = 1;

  Pace.prototype.start = function () {
    if (!this.canStart()) return;
    this.deadline = this.now() + this.settings.duration * 1000;
    if (this.settings.lateJoin === false) {
      var room = this;
      this.pending.forEach(function (peer) { room.drop(peer, "The game has started."); });
    }
    this.setPhase("paced", this.finish, this.settings.duration * 1000);
  };

  Pace.prototype.finish = function () {
    if (this.phase !== "paced") return;
    clearTimeout(this.feedTimer);
    this.feedTimer = null;
    this.leaders = this.rankings();
    this.setPhase(this.settings.podium ? "podium" : "finished");
  };

  Pace.prototype.rankings = function () {
    var ranks = PGQuiz.standings(this.players.values(), this.previous, false, this.random, this.settings.maxPlayers);
    this.previous = ranks.ranks;
    return ranks;
  };

  Pace.prototype.stop = function () {
    clearTimeout(this.feedTimer);
    Room.prototype.stop.call(this);
  };

  Pace.prototype.sendState = function (player) {
    if (this.phase !== "paced") return Room.prototype.sendState.call(this, player);
    if (!player.peer) return;
    if (!player.pace) {
      player.pace = { attempt: 0, stage: "cast", catches: 0, lure: 0 };
      if (this.mode === "gold") this.deal(player);
    }
    var pace = player.pace;
    var state = { t: "state", phase: "paced", mode: this.mode, round: pace.attempt, stage: pace.stage,
      score: player.score, leftMs: Math.max(0, this.deadline - this.now()), feedback: pace.feedback,
      frenzyMs: Math.max(0, this.frenzyUntil - this.now()) };
    if (this.mode === "fish") {
      state.lure = lures[pace.lure];
      if (pace.stage === "bite") state.biteMs = Math.max(0, pace.biteAt - this.now());
      if (pace.stage === "cast" && pace.feedback) state.fishId = pace.fishId;
    }
    if (pace.stage === "question" || pace.stage === "incorrect") {
      state.question = PGQuiz.publicQuestion(pace.question, false);
    }
    if (pace.stage === "incorrect") {
      state.result = { answer: pace.answer, correct: pace.question.correct };
      state.waitMs = Math.max(0, pace.continueAt - this.now());
    }
    if (pace.stage === "chest" || (pace.stage === "cast" && pace.feedback)) {
      state.correctChoice = pace.question.format === "choice" ? pace.question.options[pace.question.correct[0]] : "";
    }
    if (pace.stage === "target" || pace.stage === "gold-result") {
      state.chests = pace.chests.map(function (loot) { return loot[1]; });
      state.chosen = pace.chosen;
    }
    if (pace.stage === "target") {
      state.targets = Array.from(this.players.values()).filter(function (other) {
        return other.id !== player.id && other.peer && !other.away;
      }).map(function (other) { return { id: other.order, name: other.name }; });
    }
    this.tell(player.peer, state);
    if (this.feed.length && player.peer.lastFeed !== this.feed) {
      player.peer.lastFeed = this.feed;
      this.tell(player.peer, { t: "pace-feed", feed: this.feed, frenzyMs: state.frenzyMs });
    }
  };

  Pace.prototype.deal = function (player) {
    var pace = player.pace, level = this.settings.tiers ? this.pickLevel() : null;
    pace.question = level ? PGQuiz.drawWord(this.o.words, level, this.settings, this.o.rules.extreme, this.random, pace.lastWords)
      : PGQuiz.customQuestion(this.settings.questions[pace.attempt % this.settings.questions.length], this.random);
    pace.lastWords = pace.question.wordIds;
    pace.attempt++;
    pace.stage = "question";
    pace.feedback = "";
    pace.opened = this.now();
    pace.seconds = level ? this.o.seconds(level) : PGQuiz.CUSTOM_SECONDS;
  };

  Pace.prototype.play = function (player, message) {
    var actions = this.mode === "fish" ? ["cast", "reel"] : ["chest", "target"];
    if (!Number.isInteger(message.round) ||
        (message.t !== "answer" && message.t !== "continue" && !actions.includes(message.t))) return false;
    if (this.phase !== "paced" || !player.pace || player.pace.attempt !== message.round) return true;
    if (this.now() >= this.deadline) { this.finish(); return true; }
    var pace = player.pace;
    if (message.t === "answer" && pace.stage === "question") {
      if (!PGQuiz.validAnswer(pace.question, message.answer)) return false;
      this.answerPaced(player, message);
    } else if (message.t === "continue" && pace.stage === "incorrect" && this.now() >= pace.continueAt) {
      pace.answer = null;
      pace.feedback = "";
      if (this.mode === "fish") pace.stage = "cast";
      else this.deal(player);
    } else if (message.t === "continue" && pace.stage === "gold-result") {
      pace.chests = null;
      pace.chosen = null;
      this.deal(player);
    } else if (this.mode === "fish" && message.t === "cast" && pace.stage === "cast") {
      pace.stage = "bite";
      pace.biteAt = this.now() + 450 + Math.floor(this.random() * 850);
      pace.feedback = "";
    } else if (message.t === "reel" && pace.stage === "bite" && this.now() >= pace.biteAt) {
      this.deal(player);
    } else if (message.t === "chest" && pace.stage === "chest") {
      var index = message.index;
      if (!Number.isInteger(index) || index < 0 || index >= pace.chests.length) return false;
      pace.chosen = index;
      if (/^(swap|take)/.test(pace.chests[index][0])) pace.stage = "target";
      else this.gold(player);
    } else if (message.t === "target" && pace.stage === "target") {
      if (message.id !== null && !Number.isInteger(message.id)) return false;
      var target = Array.from(this.players.values()).find(p => p.order === message.id);
      if (message.id === null || (target && target !== player && target.peer && !target.away)) this.gold(player, target);
    } else return true;
    this.sendState(player);
    return true;
  };

  Pace.prototype.answerPaced = function (player, message) {
    var pace = player.pace, q = pace.question;
    var elapsed = this.now() - pace.opened, duration = pace.seconds * 1000;
    var result = PGQuiz.grade(q, message.answer, this.settings.timed, elapsed, duration, false);
    player.quizPoints = (player.quizPoints || 0) + result.points;
    if (!result.correct) {
      var penalty = this.settings.penalty ? this.settings.penaltyPoints : 0;
      player.score -= penalty;
      pace.feedback = (this.mode === "fish" ? "Incorrect. The fish got away." : "Incorrect.") +
        (penalty ? " −" + penalty + (this.mode === "fish" ? " lb" : " gold") : "");
      pace.stage = "incorrect";
      pace.answer = message.answer;
      pace.continueAt = this.now() + INCORRECT_WAIT_MS;
      if (penalty) this.changed();
    } else if (this.mode === "gold") {
      var loot = this.settings.loot, random = this.random;
      pace.stage = "chest";
      pace.chests = Array.from({ length: 3 }, function () { return Loot.pick("gold", loot, random); });
      this.changed();
    } else {
      this.catchFish(player);
    }
  };

  function addGold(player, amount) {
    player.score = Math.min(Number.MAX_SAFE_INTEGER, player.score + amount);
  }

  Pace.prototype.gold = function (player, target) {
    var pace = player.pace, loot = pace.chests[pace.chosen], id = loot[0], balance = Math.max(0, player.score);
    var description = loot[1];
    if (loot[3]) addGold(player, loot[3]);
    else if (id === "double" || id === "triple") addGold(player, balance * (id === "double" ? 1 : 2));
    else if (id === "treasure") {
      description += " · " + this.dragonsGold + " gold";
      addGold(player, this.dragonsGold);
      this.dragonsGold = 0;
    } else if (id.startsWith("lose")) {
      var lost = Math.floor(balance * Number(id.slice(4)) / 100);
      player.score -= lost;
      this.dragonsGold = Math.min(Number.MAX_SAFE_INTEGER, this.dragonsGold + lost);
      description += " · −" + lost + " gold";
    } else if (target) {
      var theirs = Math.max(0, target.score);
      if (id === "swap") {
        addGold(player, theirs - balance);
        addGold(target, balance - theirs);
        description += " with " + target.name;
      } else {
        var taken = Math.floor(theirs * Number(id.slice(4)) / 100);
        addGold(player, taken);
        target.score -= taken;
        description += " · " + taken + " gold from " + target.name;
      }
      this.tell(target.peer, { t: "pace-score", score: target.score, text: player.name + " opened " + loot[1] + "." });
    } else if (id !== "nothing") description += " skipped";
    pace.feedback = description;
    pace.stage = "gold-result";
    this.changed();
  };

  Pace.prototype.catchFish = function (player) {
    var pace = player.pace, room = this, loot = this.settings.loot;
    function draw() { return Loot.pick("fish", loot, room.random, room.settings.distractions); }
    var fish = draw();
    if (pace.lure && fish[0] !== "frenzy" && fish[0] !== "jelly" && this.random() < pace.lure / 4) {
      var extra = draw();
      if (extra[0] !== "frenzy" && extra[0] !== "jelly" && extra[3] > fish[3]) fish = extra;
    }
    var active = this.frenzyUntil > this.now(), weight = fish[3] * (active ? 2 : 1);
    player.score += weight;
    pace.stage = "cast";
    pace.catches++;
    var lure = pace.catches >= 18 ? 3 : pace.catches >= 10 ? 2 : pace.catches >= 4 ? 1 : 0;
    pace.fishId = fish[0];
    pace.feedback = fish[1] + " · +" + weight + " lb" + (lure > pace.lure ? " · " + lures[lure] + " lure unlocked" : "");
    pace.lure = lure;
    if (fish[0] === "frenzy") this.frenzyUntil = this.now() + 12000;
    if (fish[0] === "jelly") this.players.forEach(function (other) {
      if (other !== player && other.peer) room.tell(other.peer, { t: "pace-distraction", name: player.name });
    });
    this.notices.push({ name: player.name, fish: fish[1], fishId: fish[0], weight, frenzy: fish[0] === "frenzy" });
    this.changed();
  };

  Pace.prototype.changed = function () {
    if (this.feedTimer) return;
    var room = this;
    this.feedTimer = setTimeout(function () {
      room.feedTimer = null;
      if (room.phase !== "paced") return;
      if (room.notices.length) {
        room.feed = room.notices.splice(0).reverse().concat(room.feed).slice(0, 5);
        var frenzyMs = Math.max(0, room.frenzyUntil - room.now());
        room.players.forEach(function (player) {
          if (!player.peer) return;
          player.peer.lastFeed = room.feed;
          room.tell(player.peer, { t: "pace-feed", feed: room.feed, frenzyMs });
        });
      }
      room.o.change();
    }, 300);
  };

  return Pace;
})();
if (typeof module !== "undefined" && module.exports) module.exports = QuizPaced;