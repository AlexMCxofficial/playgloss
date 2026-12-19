(function () {
  "use strict";

  var get = function (id) { return document.getElementById(id); };
  var el = QuizView.el, button = QuizView.button, status = get("quiz-status"), body = get("quiz-body");
  var back = get("quiz-back"), confirm = get("quiz-confirm"), title = get("quiz-title");
  var room, refreshTimer, clockStop, relay, stopping = false;
  var qrModule, chat;
  function muteButton(p) {
    var b = button(p.muted ? "Unmute" : "Mute", () => room.mute(p));
    b.setAttribute("aria-label", b.textContent + " " + p.name);
    return b;
  }
  var wheel, wheelBox;
  var lobby, lobbyList, lobbyButton, lobbyStatus, game, gameStatus, questionTarget, actions, artList;
  var lastPhase, lastRound, approvals, approvalKey, gameManage, paceFeed, frenzyStatus, frenzyTimer, lastFrenzy;
  var reduce = PGTheme.reduced();

  function send(id, data) { if (relay) relay.send(id, data); }
  function drop(id) { if (relay) relay.drop(id); }

  function ask(text, action, run) {
    if (confirm.open) return;
    confirm.returnValue = "";
    get("quiz-confirm-text").textContent = text;
    get("quiz-confirm-go").textContent = action;
    confirm.onclose = function () { if (confirm.returnValue === "yes") run(); };
    confirm.showModal();
  }

  function buildLobby() {
    lobby = el("section", "quiz-panel");
    lobbyList = el("div", "quiz-roster");
    lobbyStatus = el("p", "note");
    lobbyButton = button("Start game", function () { room.start(); }, true);
    lobby.append(el("h2", "", "Waiting lobby"), lobbyStatus, lobbyList, lobbyButton);
    body.append(lobby);
  }

  function lobbyPlayers() {
    var players = Array.from(room.players.values());
    var present = players.filter(function (p) { return !p.away; }).length;
    lobbyStatus.textContent = present + " connected · " + players.length + " / " + room.settings.maxPlayers + " places taken";
    lobbyButton.disabled = !room.canStart();
    if (room.settings.teams && lobbyButton.disabled) lobbyStatus.textContent += " · Waiting for two teams";
    var table = el("ul", "quiz-player-list quiz-host-roster");
    players.forEach(function (p) {
      var row = el("li");
      var controls = el("div", "row"), toggle = artworkButton(p);
      if (toggle) controls.append(toggle);
      controls.append(muteButton(p), button("Remove", function () {
        ask("Remove " + p.name + " from this room?", "Remove player", function () { room.remove(p); });
      }));
      var art = room.art(p.name);
      PGProfile.decorate(row, art);
      row.append(PGProfile.identity(PGNameStyle.name(p.name + (p.away ? " (away)" : ""), p.fmt), art), controls);
      if (room.settings.teams) controls.prepend(QuizView.teamName(room.settings.teams[p.team]));
      table.append(row);
    });
    lobbyList.replaceChildren(table);
    if (!players.length && !room.pending.size) lobbyList.append(el("p", "note", "Waiting for players to join."));
  }

  function drawApprovals() {
    var key = Array.from(room.pending.keys()).join(",");
    if (approvalKey === key) return;
    approvalKey = key;
    approvals.replaceChildren();
    approvals.hidden = !key;
    if (!key) return;
    var table = el("ul", "quiz-player-list quiz-host-roster");
    room.pending.forEach(function (p, id) {
      var row = el("li", "quiz-approval"), actions = el("div", "row");
      var identity = el("div");
      identity.append(PGNameStyle.name(p.name, p.fmt), el("span", "quiz-approval-status", "Waiting for approval"));
      row.append(PGProfile.identity(identity, p.profile));
      if (p.profile && p.profile.banner) {
        var banner = PGProfile.bannerPreview(p.profile);
        banner.classList.add("quiz-approval-banner");
        row.append(banner);
      }
      actions.append(button("Approve", function () { room.approve(id); }), button("Decline", function () { room.refuse(id); }));
      if (p.profile) actions.append(button("Approve without artwork", function () { room.approve(id, true); }));
      row.append(actions);
      table.append(row);
    });
    approvals.append(el("h2", "", "Join requests"), table);
  }

  function artworkButton(player) {
    if (!player.profile) return null;
    var toggle = button(player.artHidden ? "Show artwork" : "Hide artwork", function () {
      room.hideArt(player, !player.artHidden);
      if (room.phase !== "lobby") {
        drawArtControls();
        if (room.phase === "leaderboard" || room.phase === "podium") drawRankings();
        if (room.phase === "paced") drawPaced();
      }
    });
    toggle.setAttribute("aria-label", toggle.textContent + " for " + player.name);
    return toggle;
  }

  function drawArtControls() {
    artList.replaceChildren();
    room.players.forEach(function (p) {
      var toggle = artworkButton(p);
      var row = el("li"), art = room.art(p.name);
      PGProfile.decorate(row, art);
      row.append(PGProfile.identity(PGNameStyle.name(p.name, p.fmt), art), muteButton(p));
      if (toggle) row.append(toggle);
      artList.append(row);
    });
    gameManage.hidden = !artList.children.length;
  }

  function drawRankings() {
    var art = room.art.bind(room);
    questionTarget.replaceChildren(room.phase === "podium"
      ? QuizView.podium(room.leaders.rows.slice(0, 3), art, room.settings.mode)
      : QuizView.leaderboard(room.leaders.rows, room.leaders.highest, art, room.settings.mode));
  }

  function buildWheel(levels) {
    wheelBox = el("section", "quiz-wheelbox");
    var wheelPointer = el("div", "quiz-wheel-pointer");
    wheelPointer.setAttribute("aria-hidden", "true");
    wheel = el("div", "quiz-wheel wheel-face");
    wheel.setAttribute("aria-hidden", "true");
    Wheel.draw(wheel, levels, levels.map(() => "?"));
    wheelBox.append(wheelPointer, wheel);
  }

  function paintWheel() {
    var count = room.o.levels.length + (room.eggSlice ? 1 : 0);
    var index = room.hitEgg ? count - 1 : room.o.levels.indexOf(room.level);
    Wheel.spin(wheel, index, count, true);
  }

  function buildGame() {
    game = el("section", "quiz-panel quiz-stage");
    gameStatus = el("p", "quiz-meta");
    questionTarget = el("div");
    actions = el("div", "row quiz-controls");
    if (room.settings.mode === "kahoot" && room.settings.tiers) {
      buildWheel(room.eggSlice ? room.o.levels.concat(room.eggSlice) : room.o.levels);
      game.append(wheelBox);
    }
    game.append(gameStatus, questionTarget, actions);
    gameManage = el("details", "quiz-panel profile-moderation");
    artList = el("ul", "quiz-player-list");
    gameManage.append(el("summary", "", "Manage players"), artList);
    drawArtControls();
    body.append(game, gameManage);
  }

  function drawPaced() {
    var mode = room.settings.mode;
    if (lastPhase !== "paced") {
      lastPhase = "paced";
      title.textContent = QuizLoot.modes[mode];
      var timer = el("span", "quiz-timer");
      gameStatus.replaceChildren(document.createTextNode("Time left"), timer);
      clockStop = QuizView.clock(timer, room.deadline - room.now());
      actions.append(button("End game", function () {
        ask("Finish the game and show the final results?", "End game", function () { room.finish(); });
      }));
      if (mode === "fish") {
        paceFeed = el("aside", "quiz-panel");
        frenzyStatus = el("p", "note");
        paceFeed.append(el("h2", "", "Recent catches"), frenzyStatus, el("div"));
        game.after(paceFeed);
      }
    }
    status.textContent = room.players.size + " players" + (mode === "gold" ? " · Dragon’s treasure " + QuizView.scoreText(room.dragonsGold, mode) : "");
    var leaders = room.rankings();
    questionTarget.replaceChildren(QuizView.leaderboard(leaders.rows, null, room.art.bind(room), mode));
    if (paceFeed) {
      if (room.frenzyUntil !== lastFrenzy) {
        lastFrenzy = room.frenzyUntil;
        clearTimeout(frenzyTimer);
        if (lastFrenzy > room.now()) {
          frenzyStatus.textContent = "Fishing Frenzy · double weight for 12 seconds";
          frenzyTimer = setTimeout(function () { frenzyStatus.textContent = ""; }, lastFrenzy - room.now());
        }
      }
      paceFeed.lastChild.replaceChildren(room.feed.length ? QuizView.catchFeed(room.feed) : el("p", "note", "Waiting for the first catch."));
    }
  }

  function render() {
    if (!room || !relay || !approvals || stopping) return;
    drawApprovals();
    if (room.phase === "lobby") {
      if (!lobby) buildLobby();
      lobbyPlayers();
      return;
    }
    if (lobby) {
      lobby.remove(); lobby = null;
      if (matchMedia("(max-width: 42rem)").matches) get("quiz-invite").open = false;
    }
    if (!game) buildGame();
    var phase = room.phase;
    if (gameManage.childElementCount) {
      var artworkKey = Array.from(room.players.values())
        .map(function (p) { return p.id + ":" + p.artHidden + ":" + p.muted; }).join(",");
      if (gameManage.dataset.players !== artworkKey) {
        drawArtControls();
        gameManage.dataset.players = artworkKey;
      }
    }
    if (phase === "paced") { drawPaced(); return; }
    if (paceFeed) { clearTimeout(frenzyTimer); paceFeed.remove(); paceFeed = null; }
    if (phase === "question") status.textContent = room.answers.size + " / " + room.questions.size + " answered";
    else status.textContent = "";
    if (lastPhase === phase && lastRound === room.round) return;
    lastPhase = phase;
    lastRound = room.round;
    if (clockStop) { clockStop(); clockStop = null; }
    title.textContent = phase === "podium" || phase === "finished" ? "Game finished" : QuizLoot.modes[room.settings.mode] + (room.settings.teams ? " · Team" : "");
    gameStatus.hidden = phase === "egg" || room.settings.mode !== "kahoot";
    gameStatus.textContent = room.round ? "Question " + room.round + " / " + room.total : room.players.size + " players ready";
    questionTarget.replaceChildren();
    actions.replaceChildren();
    if (wheelBox) {
      wheelBox.hidden = !["ready", "spinning", "preview", "question", "reveal"].includes(phase);
      wheelBox.classList.toggle("quiz-wheel-small", ["preview", "question", "reveal"].includes(phase));
    }
    if (phase === "spinning") {
      paintWheel();
      questionTarget.append(el("h2", "", "Spinning the difficulty wheel…"));
    } else if (phase === "egg") {
      questionTarget.append(PGEgg.render(room.surpriseOdds()));
      actions.append(button("Continue", function () { room.continueEgg(); }, true));
    } else if (phase === "preview" || phase === "question" || phase === "reveal") {
      if (phase !== "reveal") {
        var time = el("span", "quiz-timer");
        gameStatus.append(time);
        clockStop = QuizView.clock(time, Math.max(0, room.deadline - Date.now()));
      }
      if (phase === "reveal") {
        PGAudio.play("round_result");
        questionTarget.append(QuizView.roundSummary(room.roundSummary()));
      } else {
        if (phase === "question") PGAudio.play("question_open");
        questionTarget.append(el("h2", "", phase === "preview" ? "Players are previewing their questions" : "Players are answering"));
      }
    } else if (phase === "leaderboard") {
      drawRankings();
    } else if (phase === "podium") {
      PGAudio.play("game_end");
      drawRankings();
    } else if (phase === "ready") {
      questionTarget.append(el("p", "note", "All players answer on their own devices."));
    } else if (phase === "finished") {
      PGAudio.play("game_end");
      if (room.settings.mode === "kahoot") questionTarget.append(el("h2", "", "All questions complete"));
      else drawRankings();
    }
    if (phase === "question") actions.append(button("Reveal answers", function () {
      ask("Close the question for everyone and reveal the answers?", "Reveal", function () { room.reveal(); });
    }));
    if (phase === "ready" || phase === "reveal" || phase === "leaderboard") {
      var label = phase === "reveal" && room.settings.leaderboard ? "Show leaderboard"
        : room.round === room.total ? (room.settings.podium ? "Show podium" : "Finish game")
        : room.settings.tiers ? "Spin wheel" : phase === "ready" ? "Show first question" : "Next question";
      actions.append(button(label, function () {
        try { room.next(); } catch (err) { status.textContent = err.message; }
      }, true));
    }
  }

  async function stop() {
    if (stopping) return;
    stopping = true;
    PGAudio.stop();
    clearInterval(refreshTimer);
    clearTimeout(frenzyTimer);
    if (clockStop) clockStop();
    if (room) room.stop();
    if (relay) {
      await new Promise(function (resolve) { setTimeout(resolve, 300); });
      await relay.stop();
      relay = null;
    }
    location.href = back.href;
  }

  back.onclick = function (event) {
    if (!relay) return;
    event.preventDefault();
    ask("Close this room for all players?", "Close room", stop);
  };
  window.addEventListener("pagehide", function () {
    clearInterval(refreshTimer);
    if (room) room.stop();
    if (relay && !stopping) relay.stop();
    stopping = true;
  });

  async function start() {
    try {
      var launch = sessionStorage.getItem(PGQuiz.LAUNCH);
      sessionStorage.removeItem(PGQuiz.LAUNCH);
      var requested = JSON.parse(launch);
      var server = requested && Link.signaling(requested.server);
      if (requested && requested.server && !server) throw new Error("Check the Internet service address in Settings.");
      var capacity = await PGQuiz.deviceCapacity(!!server);
      if (!capacity || !requested || !Object.hasOwn(QuizLoot.modes, requested.mode) || !PGQuiz.enabled(!!server)) {
        status.textContent = "Open this room from Online → Host a game → Custom rules → Advanced setup.";
        return;
      }
      var settings = PGQuiz.load(capacity, requested.mode), rules = settings.rules;
      if (!rules) throw new Error("Your wheel settings could not be loaded. Set up the room again.");
      if (!settings.tiers && !settings.questions.length) throw new Error("The question set is empty.");
      var levels = Wheel.getSlices(rules.levelColors).slice(0, 8);
      var Room = settings.mode === "kahoot" ? QuizRoom : QuizPaced;
      var password = typeof requested.password === "string" ? requested.password.slice(0, 64) : "";
      title.textContent = QuizLoot.modes[settings.mode] + (settings.teams ? " · Team" : "");
      back.href = "play.html?setup=" + (settings.mode === "kahoot" ? "quiz" : settings.mode) + (server ? "&connection=internet" : "");
      room = new Room({ password, settings, rules, power: settings.power || PGPower.clean(), profiles: PGProfile, levels, words: subjectWords(settings.subject), eggRules: PGAdvanced.forEgg(),
        seconds: function (level) { return Game.seconds({ custom: { time: rules.time } }, level); },
        chat: event => chat?.receive(event),
        spinMs: reduce ? 350 : Wheel.quizMs + 100, change: render, send, drop });
      chat = QuizChat({ author: -1, teams: settings.teams }, msg => room.chat(null, msg));
      var qr = import("./lean-qr.js").then(function (module) { qrModule = module; }).catch(function () {});
      relay = await PGHostTransport.start({
        key: room.key, page: "quiz-join.html", server, maxPlayers: settings.maxPlayers,
        limit: settings.maxPlayers * 2 + 8,
        receive: function (id, text) { if (room && relay && !stopping) room.receive(id, text); },
        onClosed: function (message) {
          if (stopping) return;
          clearInterval(refreshTimer);
          clearTimeout(frenzyTimer);
          if (clockStop) clockStop();
          relay = null;
          room.stop();
          if (approvals) approvals.remove();
          body.replaceChildren();
          get("quiz-invite").hidden = true;
          back.textContent = "Back to setup";
          status.textContent = message;
        }
      });
      if (stopping) { await relay.stop(); return; }
      await qr;
      if (stopping || !relay) return;
      if (!relay.invite) throw new Error("No local network address is available.");
      var invite = get("quiz-invite");
      invite.append(RoomControls.invite(relay.invite, password, qrModule, function () { return room.locked; },
        function () { room.setLocked(!room.locked); }));
      invite.hidden = false;
      approvals = el("section", "quiz-panel");
      approvals.hidden = true;
      body.before(approvals);
      refreshTimer = setInterval(function () {
        Promise.resolve(relay.status()).then(function (peers) {
          if (!stopping) room.expire(peers);
        }).catch(function () {});
      }, 5000);
      status.textContent = "";
      back.textContent = "Close room";
      render();
    } catch (err) {
      clearInterval(refreshTimer); refreshTimer = null;
      if (room) { room.stop(); room = null; }
      if (relay) { await relay.stop(); relay = null; }
      status.textContent = "Could not start the room. " + (err?.message || err || "Check your network connection.");
    }
  }
  start();
})();