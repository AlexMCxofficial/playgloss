// Desktop spectator host page and native relay lifecycle. MIT License (see LICENSE).
(function () {
  "use strict";

  var get = function (id) { return document.getElementById(id); };
  var el = QuizView.el, button = QuizView.button, status = get("quiz-status"), body = get("quiz-body");
  var back = get("quiz-back"), confirm = get("quiz-confirm"), title = get("quiz-title");
  var room, listener, refreshTimer, clockStop, relay, opening = false, stopping = false;
  var queues = new Map(), closing = new Set(), qrModule, joinUrl;
  var wheel, wheelBox, rotation = 0;
  var lobby, lobbyList, lobbyButton, lobbyStatus, game, gameStatus, questionTarget, actions, artList;
  var lastPhase, lastRound, approvals, approvalKey, gameManage, paceFeed, frenzyStatus, frenzyTimer, lastFrenzy;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function invoke(cmd, args) { return window.__TAURI__.core.invoke(cmd, args); }

  function send(id, data) {
    var next = (queues.get(id) || Promise.resolve())
      .then(function () { return invoke("lan_send", { id: id, data: data }); })
      .catch(function () {});
    queues.set(id, next);
    next.then(function () { if (queues.get(id) === next) queues.delete(id); });
  }

  function drop(id) {
    if (closing.has(id)) return;
    closing.add(id);
    setTimeout(function () {
      closing.delete(id);
      if (!stopping) invoke("lan_close", { id: id }).catch(function () {});
    }, 2500);
  }

  function ask(text, action, run) {
    if (confirm.open) return;
    confirm.returnValue = "";
    get("quiz-confirm-text").textContent = text;
    get("quiz-confirm-go").textContent = action;
    confirm.onclose = function () { if (confirm.returnValue === "yes") run(); };
    confirm.showModal();
  }

  function drawQR(url, canvas) {
    if (!qrModule) { canvas.hidden = true; return; }
    var code = qrModule.generate(url, { minCorrectionLevel: qrModule.correction.M });
    var quiet = 4, scale = 6;
    canvas.width = canvas.height = (code.size + quiet * 2) * scale;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "QR code for the invite link");
    var context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000";
    for (var y = 0; y < code.size; y++) {
      for (var x = 0; x < code.size; x++) {
        if (code.get(x, y)) context.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }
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
    var table = el("ul", "quiz-player-list quiz-host-roster");
    players.forEach(function (p) {
      var row = el("li");
      var controls = el("div", "row"), toggle = artworkButton(p);
      if (toggle) controls.append(toggle);
      controls.append(button("Remove", function () {
        ask("Remove " + p.name + " from this room?", "Remove player", function () { room.remove(p); });
      }));
      var art = room.art(p.name);
      PGProfile.decorate(row, art);
      row.append(PGProfile.identity(PGNameStyle.name(p.name + (p.away ? " (away)" : ""), p.fmt), art), controls);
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
      if (!toggle) return;
      var row = el("li"), art = room.art(p.name);
      PGProfile.decorate(row, art);
      row.append(PGProfile.identity(PGNameStyle.name(p.name, p.fmt), art), toggle);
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
    wheel = el("div", "quiz-wheel");
    wheel.setAttribute("aria-hidden", "true");
    var size = 360 / levels.length;
    wheel.style.background = "conic-gradient(" + levels.map(function (lv, i) {
      return lv.color + " " + i * size + "deg " + (i + 1) * size + "deg";
    }).join(", ") + ")";
    levels.forEach(function (lv, i) {
      var label = el("span", "", ["VE", "E", "N", "H", "VH", "EH", "IH", "I", "?"][i]);
      label.style.setProperty("--segment", ((i + 0.5) * size) + "deg");
      label.style.color = lv.ink;
      wheel.append(label);
    });
    wheelBox.append(wheelPointer, wheel);
  }

  function paintWheel() {
    var count = room.o.levels.length + (room.eggSlice ? 1 : 0);
    var index = room.hitEgg ? count - 1 : room.o.levels.indexOf(room.level);
    var target = (360 - (index + 0.5) * 360 / count) % 360;
    var turn = (target - rotation % 360 + 360) % 360;
    var from = rotation;
    rotation += reduce ? turn : 1080 + turn;
    wheel.style.transform = "rotate(" + rotation + "deg)";
    PGAudio.spin(from, rotation, count, 2, reduce ? null : [0.12, 0.55, 0.13, 1]);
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
    gameManage.append(el("summary", "", "Manage player artwork"), artList);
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
    if (lobby) { lobby.remove(); lobby = null; }
    if (!game) buildGame();
    var phase = room.phase;
    if (gameManage.childElementCount) {
      var artworkKey = Array.from(room.players.values()).filter(function (p) { return p.profile; })
        .map(function (p) { return p.id + ":" + p.artHidden; }).join(",");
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
    title.textContent = phase === "podium" || phase === "finished" ? "Game finished" : QuizLoot.modes[room.settings.mode];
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
      if (room.level) gameStatus.append(document.createTextNode(" · " + room.level.name));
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
    if (listener) { listener(); listener = null; }
    if (room) room.stop();
    if (relay) {
      await Promise.all(Array.from(queues.values()));
      await new Promise(function (resolve) { setTimeout(resolve, 300); });
      await invoke("lan_stop").catch(function () {});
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
    if (listener) { listener(); listener = null; }
    if (room) room.stop();
    if ((relay || opening) && !stopping) invoke("lan_stop").catch(function () {});
  });

  async function start() {
    var capacity = await PGQuiz.deviceCapacity();
    try {
      var launch = sessionStorage.getItem(PGQuiz.LAUNCH);
      sessionStorage.removeItem(PGQuiz.LAUNCH);
      var requested = JSON.parse(launch);
      if (!capacity || !requested || !Object.hasOwn(QuizLoot.modes, requested.mode) || !PGQuiz.enabled()) {
        status.textContent = "Open this room from the desktop app's Online → Host a game → Custom rules → Advanced setup.";
        return;
      }
      var settings = PGQuiz.load(capacity, requested.mode), rules = settings.rules;
      if (!rules) throw new Error("Your wheel settings could not be loaded. Set up the room again.");
      if (!settings.tiers && !settings.questions.length) throw new Error("The question set is empty.");
      var levels = Wheel.getSlices(rules.levelColors).slice(0, 8);
      var Room = settings.mode === "kahoot" ? QuizRoom : QuizPaced;
      var password = typeof requested.password === "string" ? requested.password.slice(0, 64) : "";
      title.textContent = QuizLoot.modes[settings.mode];
      if (settings.mode !== "kahoot") back.href = "play.html?setup=" + settings.mode;
      room = new Room({ password: password, settings: settings, rules: rules, power: settings.power || PGPower.clean(), profiles: PGProfile, levels: levels, words: Words, eggRules: PGAdvanced.forEgg(),
        seconds: function (level) { return Game.seconds({ custom: { time: rules.time } }, level); },
        spinMs: reduce ? 350 : 2100, change: render, send: send, drop: drop });
      var qr = import("./lean-qr.js").then(function (module) { qrModule = module; }).catch(function () {});
      listener = await window.__TAURI__.event.listen("lan-msg", function (event) {
        var payload = event.payload;
        if (typeof payload === "string") { try { payload = JSON.parse(payload); } catch (err) { return; } }
        if (payload && !closing.has(payload.id)) room.receive(payload.id, payload.data);
      });
      opening = true;
      var info = await invoke("lan_start_quiz", { maxPlayers: settings.maxPlayers });
      opening = false;
      relay = typeof info === "string" ? JSON.parse(info) : info;
      joinUrl = "http://" + relay.ips[0] + ":" + relay.port + "/quiz-join.html#" + Proto.b64e(room.key);
      await qr;
      var invite = get("quiz-invite");
      invite.replaceChildren(RoomControls.invite(joinUrl, password, drawQR, function () { return room.locked; },
        function () { room.setLocked(!room.locked); }));
      invite.hidden = false;
      approvals = el("section", "quiz-panel");
      approvals.hidden = true;
      body.before(approvals);
      refreshTimer = setInterval(function () {
        invoke("lan_status").then(function (res) {
          if (stopping) return;
          var value = typeof res === "string" ? JSON.parse(res) : res;
          if (value.running && value.port === relay.port) room.expire(value.peers);
        }).catch(function () {});
      }, 5000);
      status.textContent = qrModule ? "" : "The QR code is unavailable. Share the invite link.";
      back.textContent = "Close room";
      render();
    } catch (err) {
      opening = false;
      clearInterval(refreshTimer); refreshTimer = null;
      if (room) { room.stop(); room = null; }
      if (listener) { listener(); listener = null; }
      if (relay) { await invoke("lan_stop").catch(function () {}); relay = null; }
      status.textContent = "Could not start the room. " + (err.message || String(err));
    }
  }
  start();
})();
