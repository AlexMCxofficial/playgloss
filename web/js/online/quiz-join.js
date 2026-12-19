(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var el = QuizView.el, status = $("quiz-status"), body = $("quiz-body"), title = $("quiz-title");
  var form = $("quiz-join-form"), input = $("quiz-name"), joinButton = $("quiz-join"), score = $("quiz-score");
  var page = body.closest("main"), time = $("quiz-game-time"), identity = $("quiz-identity"), audio = $("quiz-audio");
  var hash = location.hash.slice(1), key, hello, channel, name, timeout, clockStop, lastState, token;
  var lastPhase, lastRound, lastStage, profile, artwork = new Map();
  var chat, flight, joinedCount, players, passwordDialog;
  var stageTimer, holdStop, paceShortcut, frenzyTimer, distractionTimer, feedPanel, frenzyLabel, recentCatches = [];
  var link = Link.locationInfo(location, !!window.__TAURI__);

  try { if (hash.length === 43) key = Proto.b64d(hash); } catch (err) {}
  if (!key || key.length !== 32 || !link) {
    status.textContent = "Open the full invite link or scan the QR code provided by your host.";
    return;
  }
  if (link.room && !PGInternet.supported(link.server)) {
    RoomControls.browserFallback(status);
    return;
  }

  var storage = "playgloss-quiz-guest-" + hash;
  try {
    var saved = JSON.parse(sessionStorage.getItem(storage));
    if (saved) { token = saved.token; input.value = saved.name || ""; }
  } catch (err) {}
  var transport = link.room ? PGInternet.guest(link, key, receive, disconnected) : QuizTransport.create(link.host, receive, disconnected);
  var nameStyle = PGNameStyle.controls($("quiz-name-row"), input), fmt;

  document.addEventListener("click", function (event) {
    if (!paceShortcut || paceShortcut.disabled || event.defaultPrevented || event.detail === 0 ||
        passwordDialog || event.target.closest("button, a, input, label, select, textarea, details, dialog, [contenteditable]") ||
        !window.getSelection().isCollapsed) return;
    paceShortcut.click();
  });

  function clearClock() {
    if (clockStop) { clockStop(); clockStop = null; }
    if (holdStop) { holdStop(); holdStop = null; }
    clearTimeout(stageTimer);
    paceShortcut = null;
  }

  function pacedLayout(active) {
    if (active === page.classList.contains("quiz-paced")) return;
    page.classList.toggle("quiz-paced", active);
    time.hidden = !active;
    identity.textContent = active ? name : "PlayGloss";
    if (active) score.parentNode.append(audio);
    else status.before(audio);
  }

  function clearLobby() {
    if (flight) flight.dispose();
    flight = joinedCount = players = null;
  }

  function disconnected(message) {
    chat?.receive({ closed: true }); chat = null;
    PGAudio.stop();
    clearTimeout(timeout);
    clearClock();
    clearTimeout(frenzyTimer);
    clearTimeout(distractionTimer);
    $("quiz-distraction").hidden = true;
    if (passwordDialog) { passwordDialog.remove(); passwordDialog = null; }
    recentCatches = [];
    feedPanel = frenzyLabel = null;
    clearLobby();
    transport.close();
    channel = null;
    hello = null;
    lastState = null;
    artwork.clear();
    lastPhase = lastRound = lastStage = null;
    pacedLayout(false);
    identity.textContent = "PlayGloss";
    body.replaceChildren();
    status.textContent = message;
    title.textContent = "Join the game";
    score.hidden = true;
    form.hidden = false;
    joinButton.disabled = false;
    joinButton.textContent = token ? "Rejoin game" : "Join game";
  }

  function send(message) {
    return transport.send(channel.send(message));
  }

  function leave() {
    token = null;
    try { sessionStorage.removeItem(storage); } catch (err) {}
    if (channel) send({ t: "leave" }).then(function () { disconnected("You left the room."); },
      function () { disconnected("You left the room."); });
    else disconnected("Join canceled.");
  }

  function receive(text) {
    if (!channel) {
      if (!hello) return;
      var answer = Proto.guestAnswer(key, hello.pair, text);
      if (!answer) return;
      if (!answer.ok) return disconnected(answer.why);
      channel = answer.chan;
      joinRequest();
      return;
    }
    var msg = channel.recv(text);
    if (!msg) return;
    clearTimeout(timeout);
    if (msg.t === "password") {
      passwordDialog = RoomControls.askPassword(function (value) {
        passwordDialog = null;
        joinRequest(value);
      }, leave, msg.incorrect);
    } else if (msg.t === "waiting") {
      title.textContent = "Waiting for approval";
      status.textContent = "The host will let you in.";
      body.replaceChildren(QuizView.button("Cancel request", leave));
    } else if (msg.t === "closed") {
      if (/removed|declined/.test(msg.why)) {
        token = null;
        try { sessionStorage.removeItem(storage); } catch (err) {}
      }
      disconnected(msg.why);
    } else if (msg.t === "joined") {
      if (Number.isInteger(msg.author)) chat = QuizChat(msg, send);
      token = msg.token;
      name = msg.name;
      try { sessionStorage.setItem(storage, JSON.stringify({ token, name })); } catch (err) {}
    } else if (msg.t === "chat") {
      chat?.receive(msg);
    } else if (msg.t === "profiles") {
      if (Array.isArray(msg.removed)) msg.removed.slice(0, 128).forEach(function (name) { artwork.delete(name); });
      if (!Array.isArray(msg.art)) return;
      msg.art.slice(0, 4).forEach(function (pair) {
        if (!Array.isArray(pair) || typeof pair[0] !== "string" || pair[0].length > 16) return;
        var art = PGProfile.sanitizeQuiz(pair[1]);
        if (!art) artwork.delete(pair[0]);
        else if (artwork.has(pair[0]) || artwork.size < 128) artwork.set(pair[0], art);
      });
    } else if (msg.t === "pace-score" && lastState && lastState.phase === "paced") {
      score.textContent = QuizView.scoreText(msg.score, lastState.mode);
      status.textContent = msg.text;
    } else if (msg.t === "pace-feed" && lastState && lastState.phase === "paced") {
      recentCatches = msg.feed;
      paintFishFeed(msg.frenzyMs);
    } else if (msg.t === "pace-distraction" && lastState && lastState.phase === "paced") {
      showDistraction(msg.name);
    } else if (msg.t === "state") {
      lastState = msg;
      render(msg);
    } else if (msg.t === "recorded" && lastState && lastState.phase === "question" && lastState.round === msg.round) {
      lastState.submitted = true;
      render(lastState);
    }
  }

  function joinRequest(password) {
    clearTimeout(timeout);
    timeout = setTimeout(function () { disconnected("The host did not answer. Try again."); }, 15000);
    send({ t: "join", name, fmt, token: token || null, profile: profile.shared, password }).catch(function () {
      disconnected("Could not send your join request. Try again.");
    });
  }

  function paintFishFeed(ms) {
    if (!feedPanel) return;
    clearTimeout(frenzyTimer);
    frenzyLabel.hidden = ms <= 0;
    if (ms > 0) frenzyTimer = setTimeout(function () { frenzyLabel.hidden = true; }, ms);
    feedPanel.replaceChildren(QuizView.catchFeed(recentCatches));
  }

  function showDistraction(playerName) {
    var jelly = $("quiz-distraction");
    clearTimeout(distractionTimer);
    jelly.hidden = true;
    jelly.textContent = "🪼 " + playerName + " sent a drifting jellyfish";
    void jelly.offsetWidth;
    jelly.hidden = false;
    distractionTimer = setTimeout(function () { jelly.hidden = true; }, 2200);
  }

  function renderPowers(panel, state) {
    var selectedPower = null;
    if (state.power && Array.isArray(state.powerOptions)) {
      var rules = PGPower.clean(state.power), buttons = [];
      var powers = el("div", "row quiz-powers");
      powers.setAttribute("role", "group"); powers.setAttribute("aria-label", "Question power-up");
      if (rules.enabled.includes(state.reward)) {
        var reward = PGPower.tint(el("span", "quiz-reward", PGPower.label(state.reward, rules)), state.reward, rules);
        var rewardLine = el("p", "note", "Round reward · ");
        rewardLine.append(reward); panel.append(rewardLine);
      }
      state.powerOptions.slice(0, PGPower.armed.length).forEach(function (option) {
        if (!option || !PGPower.armed.includes(option.id) || !Number.isInteger(option.count) || option.count < 1) return;
        var button = QuizView.button(PGPower.label(option.id, rules) + " (" + option.count + ")", function () {
          selectedPower = selectedPower === option.id ? null : option.id;
          buttons.forEach(function (b) { b.setAttribute("aria-pressed", String(b === button && selectedPower !== null)); });
        });
        button.setAttribute("aria-pressed", "false");
        buttons.push(PGPower.tint(button, option.id, rules)); powers.append(button);
      });
      if (buttons.length) panel.append(powers);
    }
    return function () { return selectedPower; };
  }

  function renderPaced(state, panel) {
    title.textContent = QuizLoot.modes[state.mode];
    clockStop = QuizView.clock(time, state.leftMs);
    panel.dataset.stage = state.stage;
    function action(label, message, primary) {
      var button = QuizView.button(label, function () {
        var group = Array.from(panel.querySelectorAll("button:not(:disabled)"));
        group.forEach(function (item) { item.disabled = true; });
        send(Object.assign({ round: state.round }, message)).catch(function () {
          group.forEach(function (item) { item.disabled = false; });
          status.textContent = "Could not reach the host. Try again.";
        });
      }, primary);
      return button;
    }
    function chestCard(card, index, reward) {
      var art = el("img", "quiz-chest-icon");
      art.src = reward ? "img/quiz-chest-open.webp" : "img/quiz-chest.webp";
      art.alt = "";
      card.classList.add("quiz-chest-card");
      card.append(art, el("span", "", "Chest " + (index + 1)));
      if (reward) card.append(el("strong", "", reward));
      if (index === state.chosen) {
        card.classList.add("quiz-chest-selected");
        card.append(el("span", "quiz-chest-pick", "✓ Your pick"));
      }
      return card;
    }
    var row = el("div", "row");
    if (state.correctChoice !== undefined) {
      panel.append(el("p", "quiz-paced-result quiz-correct", "✓ Correct" + (state.correctChoice ? " · " + state.correctChoice : "")));
    }
    if (state.stage === "question") {
      panel.append(QuizView.question(state.question, null, function (answer) {
        return send({ t: "answer", round: state.round, answer });
      }, "quiz points", true));
    } else if (state.stage === "incorrect") {
      var feedback = el("p", "quiz-paced-result quiz-wrong", "✗ " + state.feedback);
      feedback.setAttribute("role", "status");
      panel.append(feedback, QuizView.question(state.question, state.result, null, "quiz points", true));
      var next = paceShortcut = action("Continue", { t: "continue" }, true);
      if (state.waitMs > 0) {
        var seconds = el("span", "quiz-wait-count");
        next.disabled = true;
        next.append(" · ", seconds);
        holdStop = QuizView.clock(seconds, state.waitMs);
        stageTimer = setTimeout(function () {
          next.textContent = "Continue";
          next.disabled = false;
        }, state.waitMs);
      }
      row.append(next);
    } else if (state.stage === "chest") {
      panel.append(el("h2", "", "Choose a chest"));
      var chests = el("div", "quiz-chests");
      for (var i = 0; i < 3; i++) {
        chests.append(chestCard(action("", { t: "chest", index: i }), i));
      }
      panel.append(chests);
    } else if (state.stage === "target" || state.stage === "gold-result") {
      var targeting = state.stage === "target";
      panel.append(el("h2", "", targeting ? "Choose a player" : state.feedback));
      var revealed = el("ul", "quiz-chests");
      state.chests.forEach(function (loot, index) {
        revealed.append(chestCard(el("li"), index, loot));
      });
      panel.append(revealed);
      if (targeting) {
        state.targets.forEach(function (target) { row.append(action(target.name, { t: "target", id: target.id })); });
        row.append(action("Skip", { t: "target", id: null }));
      } else {
        paceShortcut = action("Continue", { t: "continue" }, true);
        row.append(paceShortcut);
      }
    } else {
      var waiting = state.stage === "bite" && state.biteMs > 0;
      var water = el("div", "quiz-fishing-water");
      water.dataset.fishing = state.stage === "cast" ? (state.feedback ? "catch" : "cast") : (waiting ? "waiting" : "hooked");
      water.setAttribute("aria-hidden", "true");
      if (water.dataset.fishing === "catch") {
        water.append(QuizView.fishArt(state.fishId, state.feedback.split(" · ")[0]));
      } else {
        var swimmer = el("span", "quiz-swimmer"), sprite = el("span", "quiz-swimming-fish");
        var tail = QuizView.fishArt(), fish = QuizView.fishArt();
        tail.classList.add("quiz-fish-tail");
        fish.classList.add("quiz-fish-body");
        sprite.append(tail, fish);
        swimmer.append(sprite);
        water.append(swimmer, el("span", "quiz-bobber"));
      }
      var heading = el("h2", "", state.feedback || (state.stage === "cast" ? "Ready to cast" : waiting ? "Waiting for a bite…" : "Hooked!"));
      heading.setAttribute("aria-live", "polite");
      panel.append(water, heading, el("p", "quiz-meta", state.lure + " lure"));
      if (state.stage === "cast") {
        paceShortcut = action("Cast line", { t: "cast" }, true);
        row.append(paceShortcut);
      } else {
        var reel = paceShortcut = action("Reel in", { t: "reel" }, true);
        reel.disabled = waiting;
        if (waiting) stageTimer = setTimeout(function () {
          water.dataset.fishing = "hooked";
          heading.textContent = "Hooked!";
          reel.disabled = false;
        }, state.biteMs);
        row.append(reel);
      }
    }
    if (row.childElementCount) panel.append(row);
    if (state.mode === "fish") {
      var feed = el("aside", "quiz-panel quiz-guest-feed");
      frenzyLabel = el("p", "quiz-frenzy", "Fishing Frenzy · double catch weight");
      frenzyLabel.setAttribute("role", "status");
      feedPanel = el("div");
      feedPanel.setAttribute("aria-live", "polite");
      feed.append(el("h2", "", "Recent catches"), frenzyLabel, feedPanel);
      body.append(feed);
      paintFishFeed(state.frenzyMs);
    }
  }

  function render(state) {
    clearClock();
    clearTimeout(frenzyTimer);
    feedPanel = frenzyLabel = null;
    status.textContent = "";
    score.hidden = state.phase === "lobby" || state.phase === "egg";
    score.textContent = QuizView.scoreText(state.score, state.mode);
    score.classList.toggle("quiz-gold-score", state.mode === "gold");
    var phase = state.phase;
    pacedLayout(phase === "paced");
    if (state.team) identity.replaceChildren(QuizView.teamName(state.team), " · " + QuizView.scoreText(state.teamScore));
    var changed = phase !== lastPhase || state.round !== lastRound || state.stage !== lastStage;
    if (changed) {
      if (phase === "paced" && state.stage === "incorrect") PGAudio.play("answer_incorrect");
      if (phase === "question" && !state.submitted) PGAudio.play("question_open");
      if (phase === "reveal" && state.result) {
        var result = state.result;
        PGAudio.play(result.ok ? "answer_correct" : result.points > 0 ? "round_result" : "answer_incorrect");
      }
      if (phase === "podium" || phase === "finished") PGAudio.play("game_end");
      lastPhase = phase;
      lastRound = state.round;
      lastStage = state.stage;
    }
    if (phase === "lobby") {
      title.textContent = "Waiting lobby";
      status.textContent = "You're in as " + name + ".";
      if (!joinedCount) {
        var lobby = el("section", "quiz-panel");
        joinedCount = el("h2");
        players = el("ul", "quiz-player-list");
        lobby.append(joinedCount, players, QuizView.button("Leave room", leave));
        flight = QuizFlight.create(profile.local);
        body.replaceChildren(lobby);
        if (flight) lobby.before(flight.el);
      }
      var present = new Set(state.names);
      artwork.forEach(function (_, key) { if (!present.has(key)) artwork.delete(key); });
      joinedCount.textContent = state.names.length + " joined";
      players.replaceChildren(...state.names.map(function (n, i) {
        var row = el("li"), art = artwork.get(n);
        PGProfile.decorate(row, art);
        row.append(PGProfile.identity(PGNameStyle.name(n, state.nameFormats && state.nameFormats[i]), art));
        if (state.teammates?.[i]) row.append(el("span", "quiz-meta", "Your team"));
        return row;
      }));
      return;
    }
    clearLobby();
    body.replaceChildren();
    if (phase === "ready" || phase === "spinning") {
      title.textContent = phase === "ready" ? "Get ready" : "Spinning…";
      status.textContent = phase === "ready" ? "Waiting for the next question." : "The host spun the wheel.";
      return;
    }
    var panel = el("section", "quiz-panel quiz-stage");
    body.append(panel);
    if (phase === "paced") {
      renderPaced(state, panel);
      if (changed) {
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
      }
    } else if (phase === "egg") {
      title.textContent = "Kahoot-like game";
      panel.append(PGEgg.render(state.eggOdds));
    } else if (phase === "preview" || phase === "question" || phase === "reveal") {
      title.textContent = "Question " + state.round + " / " + state.total;
      if (phase === "preview" || phase === "question") {
        var label = el("p", "quiz-meta", phase === "preview" ? "Preview" : "Time left");
        var countdown = el("span", "quiz-timer");
        label.append(countdown);
        panel.append(label);
        clockStop = QuizView.clock(countdown, state.leftMs);
      }
      if (state.submitted && phase === "question") {
        status.textContent = "Answer recorded. Waiting for the other players.";
        panel.append(QuizView.question(state.question));
      } else if (phase === "question") {
        var selectedPower = renderPowers(panel, state);
        panel.append(QuizView.question(state.question, null, function (answer) {
          return send({ t: "answer", round: state.round, answer, power: selectedPower() });
        }));
      } else {
        panel.append(QuizView.question(state.question, state.result));
        if (state.result) {
          var message = !state.result.answer ? "No answer submitted" : state.result.ok ? "✓ Correct" : state.result.partial ? "◐ Partly correct" : "✗ Incorrect";
          if (state.result.power && PGPower.armed.includes(state.result.power)) message += " · " + PGPower.label(state.result.power);
          status.textContent = message + " · " + (state.result.points < 0 ? "−" : "+") + QuizView.scoreText(Math.abs(state.result.points));
          panel.append(QuizView.distribution(state.question, state.distribution));
        }
      }
    } else if (phase === "leaderboard") {
      title.textContent = "Question " + state.round + " / " + state.total;
      panel.append(QuizView.leaderboard(state.rows, state.highest, artwork.get.bind(artwork)));
    } else if (phase === "podium" || phase === "finished") {
      $("quiz-distraction").hidden = true;
      title.textContent = "Game finished";
      status.textContent = name + ", you finished with " + QuizView.scoreText(state.score, state.mode) + ".";
      if (phase === "podium") panel.append(QuizView.podium(state.rows, artwork.get.bind(artwork), state.mode));
      else panel.append(el("h2", "", state.mode === "kahoot" ? "All questions complete" : "Time’s up"));
      panel.append(QuizView.button("Leave room", leave));
    }
  }

  form.onsubmit = async function (e) {
    e.preventDefault();
    if (joinButton.disabled) return;
    var nextName = input.value.trim().replace(/\s+/g, " ");
    if (!nextName || nextName.length > 16 || Filter.bad(nextName)) {
      status.textContent = "Choose a different name (1–16 characters).";
      return;
    }
    if (token && name && name !== nextName) token = null;
    name = nextName;
    fmt = nameStyle();
    joinButton.disabled = true;
    profile = await PGProfile.load(true);
    hello = Proto.guestHello(key, []);
    channel = null;
    form.hidden = true;
    status.textContent = "Connecting…";
    body.replaceChildren(QuizView.button("Cancel", leave));
    timeout = setTimeout(function () {
      disconnected("The host did not answer. Check the invite and try again.");
    }, link.room ? 45000 : 15000);
    var attempt = hello;
    transport.connect(attempt.id, attempt.text).catch(function (err) {
      if (hello === attempt) disconnected(link.room ? err.message : /HTTP 503$/.test(err.message) ? "The room is busy. Try again shortly." : "Could not reach the host. Check the invite and your network.");
    });
  };

  form.hidden = false;
  if (token && input.value) { name = input.value; joinButton.textContent = "Rejoin game"; }
  window.addEventListener("pagehide", function () { chat?.receive({ closed: true }); clearTimeout(timeout); clearClock(); clearLobby(); transport.close(); });
})();