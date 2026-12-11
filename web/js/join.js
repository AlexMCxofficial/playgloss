// Join page logic: transport, guest session, and UI. MIT License (see LICENSE).
(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); };
  var h = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  // Read the lobby key from the URL hash
  var hash = location.hash.slice(1);
  if (!hash) { $("join-status").textContent = "Invalid link: missing game code."; $("join").hidden = false; return; }
  var K;
  try { K = Proto.b64d(hash); } catch (e) { $("join-status").textContent = "Invalid game code."; $("join").hidden = false; return; }
  if (!K || K.length !== 32) { $("join-status").textContent = "Invalid game code."; $("join").hidden = false; return; }

  var link = Link.locationInfo(location, !!window.__TAURI__);
  if (!link) { $("join-status").textContent = "Open the full invite link from your host."; $("join").hidden = false; return; }
  if (link.room && !PGInternet.supported()) {
    $("join").hidden = false;
    RoomControls.browserFallback($("join-status"));
    return;
  }

  function receive(text) { guest.receive(text); }
  function lost(message) { handleEvent({ t: "lost", why: message }); }
  var transport = link.room ? PGInternet.guest(link, K, receive, lost) : QuizTransport.create(link.host, receive, lost);

  // Resume token from sessionStorage
  var resumeToken = null;
  try { resumeToken = sessionStorage.getItem("pg-resume-" + hash); } catch (e) {}

  var guest = new Guest({
    Proto: Proto,
    Filter: Filter,
    K: K,
    transport: transport,
    sendConnect: function (text, id) {
      transport.connect(id, text).then(function () {
        if (guest.session.state === "waiting") handleEvent({ t: "sent" });
      }).catch(function (err) {
        transport.close();
        handleEvent({ t: "connfail", why: err.message });
      });
    },
    ui: {
      onEvent: function (e) { handleEvent(e); }
    }
  });

  var artwork = [], passwordDialog;
  var mySeat = -1, myToken = null, myName = "", phase = "lobby", g = null, sd = false, tab = "game";
  var busy = false, qNow = -1, qDone = false, qResultPlayed = false, qTimer = null, spinN = 0, dlgKind = null;
  var away = false, rules = Session.cleanRules(null);

  function show(id) {
    ["join", "lobby", "game"].forEach(function (x) { $(x).hidden = x !== id; });
    $("mtabs").hidden = id !== "game"; // the phone tabs belong to a running game only
  }

  function backToJoin(text) {
    if (passwordDialog) { passwordDialog.remove(); passwordDialog = null; }
    show("join");
    $("name-box").hidden = false;
    $("join-go").hidden = false;
    $("join-go").disabled = false;
    $("join-status").textContent = text;
  }

  // The host can put the Extreme look on every guest. It is only shown here and never saved on this device: PGTheme.force
  // keeps it for as long as the theme is dark (Light shows the light look, Dark brings Extreme back).
  // Leaving the host's game gives the guest's own look back.
  function applyGuestColor(on) {
    if (typeof PGTheme !== "undefined" && PGTheme.force) PGTheme.force(on && rules.color === "extreme" ? "extreme" : null);
  }

  function handleEvent(e) {
    if (e.t === "sent") {
      $("join-status").textContent = "Waiting for the host to let you in...";
    } else if (e.t === "connfail") {
      backToJoin("Could not reach the host. " + (link.room ? e.why : "Check that you are on the same network as the host."));
    } else if (e.t === "lost") {
      mySeat = -1; myToken = null; spinN = 0; clearGame(); applyGuestColor(false);
      backToJoin(e.why + " You can try to join again.");
    } else if (e.t === "password") {
      passwordDialog = RoomControls.askPassword(function (value) {
        passwordDialog = null;
        guest.password(value);
      }, function () {
        transport.close();
        backToJoin("Join canceled.");
      }, e.incorrect);
    } else if (e.t === "waiting") {
      $("join-status").textContent = "Waiting for the host to let you in…";
    } else if (e.t === "approved") {
      $("join-status").textContent = "You are in! Waiting for a seat...";
      show("lobby");
      $("lobby-status").textContent = "Waiting for the host to open a seat...";
    } else if (e.t === "refused") {
      transport.close();
      backToJoin("Refused: " + (e.why || "No reason given"));
    } else if (e.t === "seated") {
      mySeat = e.seat;
      myToken = e.token;
      if (myToken) {
        resumeToken = myToken;
        try { sessionStorage.setItem("pg-resume-" + hash, myToken); } catch (x) {}
      }
      away = false;
      $("lobby-status").textContent = "Seated at seat " + (mySeat + 1);
      show("lobby");
    } else if (e.t === "profiles") {
      artwork = Array.isArray(e.art) ? e.art.slice(0, 4).map(PGProfile.sanitize) : [];
      if (g && phase === "game") paint();
    } else if (e.t === "lobby") {
      phase = e.phase;
      if (typeof e.you === "number") mySeat = e.you;
      rules = Session.cleanRules(e.rules);
      applyGuestColor(true); // the host's color for guests (Default or Extreme)
      renderLobby(e.seats, e.you);
      if (phase === "game") show(mySeat >= 0 ? "game" : "lobby");
      else { clearGame(); show("lobby"); }
    } else if (e.t === "snap") {
      var ng = Session.cleanSnap(e.g, Filter);
      if (ng) {
        if (g && !g.over && ng.over) PGAudio.play("game_end");
        g = ng; sd = !!e.sd; show(mySeat >= 0 ? "game" : "lobby");
        Wheel.draw($("wheel"), Wheel.getSlices(g.custom.levelColors, g.power));
        renderGame(Session.cleanExtras(e)); }
    } else if (e.t === "kick") {
      transport.close(); clearGame(); applyGuestColor(false);
      backToJoin("Removed: " + (e.why || "No reason given"));
      mySeat = -1; myToken = null; spinN = 0; resumeToken = null; away = false;
      try { sessionStorage.removeItem("pg-resume-" + hash); } catch (x) {}
    } else if (e.t === "err") {
      $("lobby-status").textContent = e.why;
    }
  }

  var nameStyle = PGNameStyle.controls($("join-name-row"), $("join-name"));
  var customColor = $("guest-custom-color"), colorBox = $("guest-color-picker"), colorPicker;
  customColor.onchange = function () {
    if (customColor.checked && !colorPicker) {
      colorPicker = ColorPicker.create({});
      colorBox.appendChild(colorPicker.el);
    }
    colorBox.hidden = !customColor.checked;
  };
  $("join-go").onclick = function () {
    var name = $("join-name").value;
    if (!name.trim() || $("join-go").disabled) return;
    myName = name;
    $("join-go").disabled = true;
    $("join-status").textContent = "Connecting...";
    artwork = [];
    var style = nameStyle(), color = customColor.checked && colorPicker ? colorPicker.get() : undefined;
    PGProfile.load().then(function (p) { guest.join(name, resumeToken, p.shared, style, color); });
  };

  function renderLobby(seats, you) {
    var box = $("lobby-seats"), ml = $("lobby-mode");
    box.textContent = "";
    ml.textContent = "Mode: " + View.runText(rules);
    ml.hidden = false;
    seats.forEach(function (s, i) {
      var p = h("div", "panel"), taken = !!s.taken && you !== i; // the host sends name, open, taken and mine
      p.appendChild(h("h3", "", "Seat " + (i + 1) + (s.open ? " (open)" : "")));
      PGProfile.decorate(p, artwork[i]);
      p.appendChild(PGProfile.identity(View.lobbyName(s.name, s.fmt, s.color), artwork[i]));
      if (s.open && !taken) {
        var b = h("button", "small act", you === i ? "This is you" : "Take this seat");
        b.type = "button";
        b.disabled = you !== -1;
        if (you === -1) {
          b.onclick = function () { guest.takeSeat(i, myName); };
        }
        p.appendChild(b);
      } else if (taken) {
        var note = you === i ? "You are here" : "Taken";
        if (s.away && you === i) note = "You (reconnecting...)";
        p.appendChild(h("p", "note", note));
      }
      box.appendChild(p);
    });
    $("lobby-leave").hidden = you === -1;
    $("lobby-leave").onclick = function () { guest.session.say({ t: "bye" }); };
    if (phase === "game") {
      $("lobby-status").textContent = "Game in progress...";
    } else if (you === -1) {
      var free = seats.some(function (s) { return s.open && !s.taken; });
      $("lobby-status").textContent = free ? "Pick a seat to play." : "Waiting for the host to open a seat...";
    } else {
      $("lobby-status").textContent = away ? "Reconnected. Waiting for host to start..." : "Waiting for host to start...";
    }
  }

  // Game rendering. The host sends the whole picture with every message, so drawing is always from scratch and
  // sending the same message twice does no harm. The host decides everything; this page only shows what it is
  // told and asks for things. Only the player whose turn it is gets the power-up choice and the question.
  function acts(pi) { return !!g && pi === mySeat && g.turn === pi && !busy && !sd && !g.over && !g.players[pi].out; }
  function paint() { View.paint(g, Game, { tab: tab, sd: sd, acts: acts, art: function (pi) { return artwork[pi]; } }); }
  function canSpin() { return !!g && mySeat >= 0 && g.turn === mySeat && !busy && !g.over && !g.players[mySeat].out; }

  function renderGame(x) {
    busy = x.busy;
    paint();
    $("msg").textContent = x.msg;
    if (x.spin && x.spin.n > spinN) { spinN = x.spin.n; Wheel.spin($("wheel"), x.spin.index, Wheel.active(g.power).length); }
    var mine = mySeat >= 0 && g.turn === mySeat && !g.over;
    if (x.pu && mine) showPowerUp(x.pu); else $("pu").hidden = true;
    if (x.q && mine) showQuestion(x.q); else hideQuestion();
    if (x.egg && mine) showEgg(x.egg.odds); else hideEgg();
    if (x.drawOffer && x.drawOffer.targetSeat === mySeat && mySeat >= 0 && !g.over) showDrawOffer(x.drawOffer); else if (dlgKind === "draw") closeDlg();
    if (dlgKind === "resign" && !acts(mySeat)) closeDlg();
    $("spin").disabled = !canSpin();
  }
  $("spin").onclick = function () { if (canSpin()) { $("spin").disabled = true; guest.sendAction("spin"); } };

  // Leaving the game screen (the host went back to the lobby): nothing may stay open.
  function clearGame() {
    if (g) PGAudio.stop();
    $("pu").hidden = true; hideEgg(); hideQuestion(); closeDlg(); busy = false; g = null;
  }

  // One dialog (#dlg) is shared by the draw offer and the resign question. dlgKind says which one is open.
  function openDlg(kind, text, btns, cb) {
    var d = $("dlg"), box = $("dlg-btns");
    $("dlg-text").textContent = text; box.textContent = "";
    d.oncancel = function (e) { e.preventDefault(); };
    btns.forEach(function (label, k) {
      var b = h("button", "small", label); b.type = "button";
      b.onclick = function () { closeDlg(); cb(k); };
      box.appendChild(b);
    });
    dlgKind = kind;
    if (!d.open) d.showModal();
  }
  function closeDlg() { var d = $("dlg"); dlgKind = null; if (d.open) d.close(); }

  // Power-up choice: pick 2x, 3x or Shield (pick again to take it back), then ask for the word.
  function showPowerUp(pu) {
    var p = g.players[mySeat], box = $("pu-btns"), first = $("pu").hidden;
    $("pu-title").textContent = p.name + ": " + pu.level;
    $("pu-info").textContent = pl(pu.points, "point") + ", " + pu.time + " seconds. Use a power-up before you see the word?";
    box.textContent = "";
    pu.options.forEach(function (o) {
      var b = h("button", "small", o.name + " (" + o.count + ")"); b.type = "button";
      b.setAttribute("aria-pressed", p.armed === o.id);
      PGPower.tint(b, o.id, g.power);
      b.onclick = function () { guest.sendAction("arm", { p: o.id }); };
      box.appendChild(b);
    });
    if (first) $("pu-go").disabled = false;
    $("pu-go").onclick = function () { $("pu-go").disabled = true; guest.sendAction("go"); };
    $("pu").hidden = false; if (first) $("pu-go").focus();
  }

  // Question: shown again with the result once the host has judged the answer. The right answer is only in
  // that second message.
  function showQuestion(q) {
    var box = $("q-opts"), first = $("q").hidden;
    if (qNow !== q.n) {
      hideQuestion(); qNow = q.n; qDone = false;
      qResultPlayed = false;
      if (!q.res) PGAudio.play("question_open");
      $("q-level").textContent = q.level + ", " + pl(q.points, "point") + (q.boost ? ", " + (q.boost === "shield" ? "Shield" : q.boost.replace("x", "") + "x") + " active" : "");
      $("q-word").textContent = q.word;
      box.textContent = "";
      q.opts.forEach(function (t, k) {
        var b = h("button", "opt", t); b.type = "button";
        b.onclick = function () { answerQuestion(k); };
        box.appendChild(b);
      });
      $("q-next").hidden = true; $("q-next").disabled = false;
      var end = Date.now() + q.secs * 1000;
      qTimer = setInterval(function () {
        var left = Math.max(0, end - Date.now());
        $("bar").style.width = (left / (q.secs * 1000) * 100) + "%";
        $("secs").textContent = Math.ceil(left / 1000) + "s";
        if (!left) answerQuestion(null);
      }, 100);
      first = true;
    }
    if (q.res) {
      var r = q.res, kids = box.children;
      if (!qResultPlayed) { qResultPlayed = true; PGAudio.play(r.ok ? "answer_correct" : "answer_incorrect"); }
      qDone = true; clearInterval(qTimer); qTimer = null;
      for (var j = 0; j < kids.length; j++) { kids[j].disabled = true; if (j === r.right) kids[j].classList.add("right"); else if (j === r.k) kids[j].classList.add("wrong"); }
      $("q-level").textContent = (r.k < 0 ? "Time is up. " : r.ok ? "Correct. " : "Wrong. ") + (r.pts < 0 ? "−" : "+") + pl(Math.abs(r.pts), "point") + ".";
      $("q-next").hidden = false;
      $("q-next").onclick = function () { $("q-next").disabled = true; guest.sendAction("next"); };
      if ($("q-next").disabled === false && first !== false) $("q-next").focus();
    }
    $("q").hidden = false;
  }
  function answerQuestion(k) {
    if (qDone) return;
    qDone = true; clearInterval(qTimer); qTimer = null;
    var kids = $("q-opts").children;
    for (var j = 0; j < kids.length; j++) { kids[j].disabled = true; if (j === k) kids[j].setAttribute("aria-pressed", "true"); }
    guest.sendAction("ans", { i: k === null ? -1 : k });
  }
  function hideQuestion() { clearInterval(qTimer); qTimer = null; qNow = -1; $("q").hidden = true; }

  function showEgg(odds) {
    var first = $("egg").hidden;
    $("egg-content").replaceChildren(PGEgg.render(odds || Wheel.eggOdds(), "egg-title"));
    if (first) $("egg-ok").disabled = false;
    $("egg-ok").onclick = function () { $("egg-ok").disabled = true; guest.sendAction("ok"); };
    $("egg").hidden = false; if (first) $("egg-ok").focus();
  }

  function hideEgg() {
    $("egg").hidden = true;
    $("egg-content").replaceChildren();
  }

  // A draw offer for this player (the host only sends it to the player it is meant for).
  function showDrawOffer(offer) {
    if (dlgKind === "draw") return;
    openDlg("draw", offer.fromName + " offers a draw. Accept?", ["Accept draw", "Decline"], function (k) { guest.sendAction(k === 0 ? "yes" : "no"); });
  }

  // Offer draw and Resign on this player's own card (View draws them; they are only enabled on this player's turn).
  $("game").addEventListener("click", function (ev) {
    var b = ev.target.closest && ev.target.closest("button[data-act]");
    if (!b || b.disabled || !g || +b.dataset.p !== mySeat || !acts(mySeat)) return;
    if (b.dataset.act === "draw") { b.disabled = true; guest.sendAction("draw"); }
    else openDlg("resign", "Resign the game?" + (g.mode === "2v2" || g.mode === "custom" ? " Your teammate can keep playing." : ""), ["Resign", "Cancel"], function (k) { if (k === 0) guest.sendAction("resign"); });
  });

  var fmt = PGPower.format;
  var pl = function (n, w) { return fmt(n) + " " + w + (n === 1 ? "" : "s"); };

  // Tab switching
  $("mtabs").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-tab]");
    if (b) { tab = b.dataset.tab; if (g) paint(); }
  });

  // Reconnection handling: resume token when page regains focus
  window.addEventListener("focus", function () {
    if (mySeat >= 0 && myToken && phase === "lobby") { // in a running game the host refuses a new "take"
      guest.session.say({ t: "take", seat: mySeat, name: myName, resume: myToken });
    }
  });

  // Detect when tab becomes hidden (phone sleeps, app switches away)
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      away = true;
      if (mySeat >= 0) {
        $("lobby-status").textContent = "You went away - seat reserved. Reconnect when you return.";
      }
    }
  });

  // Initial state
  try {
    show("join");
    $("name-box").hidden = false;
    $("join-go").hidden = false;
    $("join-status").textContent = "Enter your name to join";
    $("join-name").focus();
  } catch (e) {
    console.error("Join page init error:", e);
    $("join-status").textContent = "Error loading join page. Please refresh.";
  }

  // Cleanup on leave
  window.addEventListener("pagehide", function () { transport.close(); });
})();
