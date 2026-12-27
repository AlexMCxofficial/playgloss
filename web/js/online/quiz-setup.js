var PGQuizSetup = (function () {
  "use strict";

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(text, action) {
    var b = el("button", "small", text);
    b.type = "button";
    b.onclick = action;
    return b;
  }

  function field(label, input) {
    var row = el("label", "quiz-field");
    input.setAttribute("aria-label", label);
    row.append(el("span", "", label), input);
    return row;
  }

  function number(value, min, max) {
    var input = el("input");
    input.type = "number";
    input.min = min;
    input.max = max;
    input.required = true;
    input.value = value;
    return input;
  }

  function select(values, value) {
    var input = el("select");
    values.forEach(function (item) {
      var option = el("option", "", item[1]);
      option.value = item[0];
      input.append(option);
    });
    input.value = value;
    return input;
  }

  function checked(label, value, change) {
    var input = el("input");
    input.type = "checkbox";
    input.checked = value;
    input.onchange = function () { change(input.checked); };
    var row = el("label", "xfer-check");
    row.append(input, document.createTextNode(" " + label));
    return row;
  }

  function text(value, max) {
    var input = el("input");
    input.type = "text";
    input.maxLength = max;
    input.value = value || "";
    input.required = true;
    return input;
  }

  function transfer(parent, kind, get, put, capacity) {
    var isConfig = kind === "quiz-config", what = isConfig ? QuizLoot.modes[get().mode] + " configuration" : "question set";
    var row = el("div", "row");
    row.append(button("Export " + what, function () {
      PGTransfer.exportFile({ title: "Export " + what, filename: "playgloss-" + (isConfig && get().mode !== "kahoot" ? get().mode + "-config" : kind) + ".json",
        mime: "application/json", text: PGQuiz.file(kind, get()) });
    }), button("Import " + what, function () {
      PGTransfer.importFile({ title: "Import " + what, accept: ".json,application/json", maxText: 4 * 1024 * 1024,
        note: "Import replaces the current " + what + ".",
        onText: function (body) {
          try {
            var value = isConfig ? PGQuiz.readConfig(JSON.parse(body), get().mode, capacity) : PGQuiz.readFile(body, kind, capacity);
            put(value);
            return { ok: true };
          } catch (err) { return { error: err.message }; }
        }
      });
    }));
    if (!isConfig) row.firstChild.disabled = !get().length;
    parent.append(row);
  }

  function questionEditor(parent, onSave, onCancel, initial) {
    var form = el("form", "quiz-editor");
    var base = initial || { prompt: "", format: "choice", points: 10, multiplier: 1, options: ["", "", "", ""], correct: [0] };
    var options = (base.options || []).slice(), marked = (base.correct || []).slice();
    var pairs = (base.pairs || []).map(function (pair) { return pair.slice(); });
    var prompt = text(base.prompt, 160), points = number(base.points, 1, 1000);
    var multiplier = select([[1, "1×"], [2, "2×"], [3, "3×"]], base.multiplier);
    var format = select(Object.entries(PGQuiz.FORMATS), base.format);
    var count = select([[2, "2"], [3, "3"], [4, "4"]], base.pairs ? pairs.length : options.length);
    var entries = el("div", "quiz-entries"), message = el("p", "note");
    message.setAttribute("role", "alert");
    function drawEntries() {
      entries.replaceChildren();
      var matching = format.value === "pairs";
      countLabel.textContent = matching ? "Pairs" : "Choices";
      count.setAttribute("aria-label", countLabel.textContent);
      for (var i = 0; i < Number(count.value); i++) addEntry(i, matching);
    }
    function addEntry(i, matching) {
      if (matching) {
        var p = pairs[i] || (pairs[i] = ["", ""]);
        var left = text(p[0], 80), right = text(p[1], 80);
        left.oninput = function () { p[0] = left.value; };
        right.oninput = function () { p[1] = right.value; };
        var row = el("div", "quiz-pair");
        row.append(field("Pair " + (i + 1) + " left", left), field("Pair " + (i + 1) + " right", right));
        entries.append(row);
        return;
      }
      var choice = text(options[i], 80), correct = el("input");
      choice.oninput = function () { options[i] = choice.value; };
      correct.type = format.value === "choice" ? "radio" : "checkbox";
      correct.name = "quiz-correct";
      correct.checked = marked.includes(i);
      correct.onchange = function () {
        if (format.value === "choice") marked = [i];
        else if (correct.checked) marked.push(i);
        else marked = marked.filter(function (k) { return k !== i; });
      };
      var item = el("div", "quiz-pair");
      item.append(field("Choice " + (i + 1), choice), field("Correct", correct));
      entries.append(item);
    }
    format.onchange = function () {
      if (format.value === "choice") marked = marked.slice(0, 1);
      drawEntries();
    };
    count.onchange = drawEntries;
    var countField = field("Choices", count);
    var countLabel = countField.firstChild;
    drawEntries();
    var submit = el("button", "spin", "Save question");
    submit.type = "submit";
    form.onsubmit = function (event) {
      event.preventDefault();
      var n = Number(count.value), q = { prompt: prompt.value, points: Number(points.value),
        multiplier: Number(multiplier.value), format: format.value };
      if (q.format === "pairs") q.pairs = pairs.slice(0, n);
      else {
        q.options = options.slice(0, n);
        q.correct = marked.filter(function (i) { return i < n; });
      }
      try { onSave(PGQuiz.question(q)); }
      catch (err) { message.textContent = err.message; }
    };
    var actions = el("div", "row");
    actions.append(submit, button("Cancel edit", onCancel));
    form.append(field("Question", prompt), field("Points", points), field("Multiplier", multiplier),
      field("Answer format", format), countField, entries, message, actions);
    parent.append(form);
    prompt.focus();
  }

  function editor(parent, s, commit, capacity) {
    var wrap = el("div", "quiz-editor"), index = 0;
    parent.append(wrap);
    function draw() {
      wrap.replaceChildren();
      var length = s.questions.length;
      wrap.append(el("p", "note", length + " / " + PGQuiz.MAX_QUESTIONS + " questions. Players answer in this order."));
      if (length) {
        var list = select(s.questions.map(function (q, i) { return [i, (i + 1) + ". " + q.prompt]; }), index);
        list.onchange = function () {
          index = Number(list.value);
          up.disabled = index === 0;
          down.disabled = index === length - 1;
        };
        var actions = el("div", "row");
        var up = button("Move up", function () { move(-1); });
        var down = button("Move down", function () { move(1); });
        up.disabled = index === 0;
        down.disabled = index === length - 1;
        actions.append(button("Edit question", function () { edit(index); }), up, down,
          button("Delete question", function () {
            if (!window.confirm("Delete this question?")) return;
            s.questions.splice(index, 1);
            index = Math.max(0, Math.min(index, s.questions.length - 1));
            commit();
            draw();
          }));
        wrap.append(field("Question order", list), actions);
      }
      var add = button("Add question", function () { edit(-1); });
      add.disabled = length >= PGQuiz.MAX_QUESTIONS;
      wrap.append(add);
      transfer(wrap, "quiz-questions", function () { return s.questions; }, function (value) {
        s.questions = value;
        index = 0;
        commit();
        draw();
      }, capacity);
    }
    function move(step) {
      var other = index + step, q = s.questions[index];
      s.questions[index] = s.questions[other];
      s.questions[other] = q;
      index = other;
      commit();
      draw();
    }
    function edit(k) {
      wrap.replaceChildren();
      questionEditor(wrap, function (q) {
        index = k < 0 ? s.questions.length : k;
        s.questions[index] = q;
        commit();
        draw();
      }, draw, s.questions[k]);
    }
    draw();
  }

  var currentTabs = {}, lootDrafts = new WeakMap(), tierDrafts = new WeakMap();

  function editTiers(parent, settings, commit) {
    var draft = tierDrafts.get(settings) || Object.assign({}, settings.rules.weights);
    tierDrafts.set(settings, draft);
    parent.append(el("h3", "", "Difficulty probabilities"),
      el("p", "note", "Set the odds for the eight difficulty tiers. Extreme mode reverses the tier odds."));
    PGProbabilities.draw(parent, {
      prefix: settings.mode + "-tier-", heading: "Difficulty tier", draft,
      items: PGAdvanced.LEVEL_IDS.map(function (id) { return [id, PGAdvanced.LEVEL_NAMES[id]]; }),
      defaults: PGQuiz.tierWeights,
      save: function (value) { settings.rules.weights = value; commit(); }
    });
  }

  function editLoot(parent, settings, commit, effects) {
    var key = effects ? "effects" : "loot", store = settings[key];
    var mode = effects ? key : settings.mode, draft = lootDrafts.get(store) || Object.assign({}, store);
    lootDrafts.set(store, draft);
    PGProbabilities.draw(parent, {
      prefix: mode + "-loot-", heading: mode === "gold" ? "Chest reward" : effects ? "Distraction" : mode === "terminal" ? "Crypto reward" : "Catch", draft,
      items: QuizLoot.tables[mode].map(function (item) {
        var label = item[1] + (mode === "fish" && item[3] ? " (" + item[3] + " lb)" : "");
        return [item[0], label];
      }),
      defaults: function () { return QuizLoot.defaults(mode); },
      save: function (value) { Object.assign(store, value); commit(); }
    });
  }

  function validate(settings, capacity) {
    if (settings.mode === "castle" && settings.castles.length !== 2) throw new Error("Place both castles in Map Settings before hosting.");
    var effects = lootDrafts.get(settings.effects);
    if (settings.distractions && effects) QuizLoot.clean(effects, "effects");
    var draft = lootDrafts.get(settings.loot);
    if (draft) QuizLoot.clean(draft, settings.mode);
    var tiers = tierDrafts.get(settings);
    if (settings.tiers && tiers && Object.values(tiers).reduce(function (sum, value) {
      return sum + PGProbabilities.units(value);
    }, 0) !== 10000) throw new Error("Difficulty probabilities must add up to 100%.");
    return PGQuiz.config(settings, capacity);
  }

  function draw(parent, s, capacity, changed, internet, nameField) {
    var tabs = el("div", "ctabs quiz-tabs"), body = el("div", "cview");
    var buttons = [], mode = s.mode, paced = mode !== "kahoot", currentTab = currentTabs[mode] || 0;
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", QuizLoot.modes[mode] + " host settings");
    body.id = "quiz-tab-panel";
    body.setAttribute("role", "tabpanel");
    function commit() {
      changed(s);
    }
    function toggle(label, key, redraw) {
      body.append(checked(label, s[key], function (value) { s[key] = value; commit(); if (redraw) show(currentTab); }));
    }
    function range(label, key, min, max) {
      var input = number(s[key], min, max);
      input.onchange = function () {
        if (!input.validity.valid) {
          input.value = s[key];
          return;
        }
        s[key] = Number(input.value);
        commit();
      };
      body.append(field(label, input));
    }
    function note(message) { body.append(el("p", "note", message)); }
    function teamSettings() {
      var limit = capacity - capacity % 2;
      var count = number(s.teams.length, 2, Math.min(64, limit));
      var seats = number(s.maxPlayers, 2, limit);
      seats.step = 2;
      count.onchange = function () {
        if (!count.validity.valid) return count.value = s.teams.length;
        s.teams = PGQuiz.teams(Number(count.value), s.teams);
        s.maxPlayers = Math.max(s.maxPlayers, 2 * Math.ceil(s.teams.length / 2));
        commit();
        show(currentTab);
      };
      seats.onchange = function () {
        if (!seats.validity.valid || Number(seats.value) < s.teams.length) {
          seats.value = s.maxPlayers;
          return;
        }
        s.maxPlayers = Number(seats.value);
        commit();
      };
      if (mode !== "castle") body.append(field("Number of Teams", count));
      body.append(field("Max Players", seats));
      note("Choose an even number of seats up to " + limit + ", at least one per team. New players join the smallest team.");
      var picker = select(s.teams.map((team, i) => [i, team.name]), 0);
      var editor = el("div", "quiz-team-editor");
      picker.onchange = function () {
        var team = s.teams[picker.value], color = el("div", "field");
        color.append(el("span", "flabel", "Color"), ColorPicker.create({
          value: team.color, onChange: function (value) { team.color = value; commit(); }
        }).el);
        editor.replaceChildren(nameField("Team Name", team.name, team.fmt, function (value) {
          team.name = picker.options[picker.selectedIndex].textContent = value;
          commit();
        }, function (fmt) { team.fmt = fmt; commit(); }), color);
      };
      body.append(field("Edit team", picker), editor);
      picker.onchange();
    }
    var panels = [
      ["Approve Guests", function () { toggle("Require host approval", "approve"); note("When off, anyone with the invite link can use an available spot."); }],
      ["Room Access", function () { toggle("Allow late joining", "lateJoin"); }],
      ["Wrong Answers", function () {
        if (paced) note("Players wait 3 seconds after every incorrect answer before they can continue.");
        if (mode === "castle") note("A miss resets your streak. The optional deduction affects personal points only.");
        RoomControls.penalty(body, s, commit);
      }],
      [s.teams ? "Team Settings" : "Max Players", s.teams ? teamSettings : function () {
        range("Max players", "maxPlayers", paced ? 1 : 2, capacity);
        note(internet ? "Internet rooms support up to " + capacity + " players." :
          "The estimated LAN limit on this device is " + capacity + " players.");
      }],
      ["Difficulty Tiers", function () {
        toggle("Use difficulty tiers", "tiers", true);
        if (s.tiers) {
          var subject = select(["English", ...PGAdvanced.subjects].map(name => [name, name]), s.subject || "English");
          subject.onchange = function () { s.subject = subject.value; commit(); };
          body.append(field("Vocabulary", subject));
          if (paced) note("Each player draws a new word question at their own pace.");
          else {
            range("Number of questions", "rounds", 1, PGQuiz.MAX_QUESTIONS);
            note("Spin once per question. Players draw different words until the tier needs reshuffling.");
          }
          editTiers(body, s, commit);
        } else { note(paced ? "Add at least one question. The list repeats until the game timer ends." : "Add at least one question. Each question has " + PGQuiz.CUSTOM_SECONDS + " seconds to answer."); editor(body, s, commit, capacity); }
      }],
      ["Answer Format", function () {
        if (!s.tiers) { note("Set the answer format per question under Difficulty Tiers."); return; }
        var input = select(Object.entries(PGQuiz.FORMATS), s.format);
        input.onchange = function () { s.format = input.value; commit(); show(currentTab); };
        body.append(field("Answer format", input));
        range(s.format === "pairs" ? "Pairs per question" : "Choices per question", "choices", 2, 4);
        if (s.format === "tick") note("Questions with three or four choices have two correct answers.");
        if (paced) return;
        toggle("Award partial points for some correct answers", "partial");
        note("For tick boxes, incorrect selections offset correct ones. For matching pairs, each correct match earns a share. Full answers earn the full score and build streaks.");
      }],
      ["Power-Ups", function () {
        body.append(checked("Enable power-ups", s.powerUps, function (on) { s.powerUps = on; changed(s, true); }));
        note("Everyone receives the same rewards. Choose one power-up before submitting an answer.");
      }],
      ["Timed Scores", function () { toggle("Score correct answers by response time", "timed"); note(paced ? "Faster answers earn more quiz points. Quiz points break ties on the leaderboard." : "Correct answers earn 50–100% of the available points based on how quickly they reach the host."); }],
      ["Leaderboard", function () {
        toggle("Show the top five after each question", "leaderboard", true);
        if (s.leaderboard) toggle("Show streaks after three correct answers in a row", "streaks");
      }],
      ["Preview Question", function () {
        toggle("Preview the prompt before showing the choices", "preview", true);
        if (s.preview) range("Preview time (seconds)", "previewSeconds", 5, 20);
      }],
      ["Podium", function () { toggle("Show the top three on a podium", "podium"); }],
      ["Export/Import", function () {
        function capture() { return JSON.parse(PGQuiz.file("quiz-config", s)); }
        transfer(body, "quiz-config", function () { return s; }, function (value) {
          changed(value, true);
        }, capacity);
        PGConfig.profiles(body, {
          title: QuizLoot.modes[mode] + " profiles", scope: PGConfig.quizScope(mode), capture,
          apply: function (value) { return PGQuiz.readConfig(value, mode, capacity, true); },
          after: function (value) { changed(value, true); }
        });
      }]
    ];
    if (paced) {
      panels = panels.filter(function (panel) { return !["Power-Ups", "Leaderboard", "Preview Question"].includes(panel[0]); });
      panels.splice(0, 0, ["Duration", function () { range("Duration (seconds)", "duration", 15, 1800); }]);
      if (mode === "castle") {
        panels = panels.filter(([label]) => label !== "Timed Scores");
        panels.splice(1, 0, ["Map Settings", function () {
          note("Three correct answers in a row earn one adjacent hex after a 3-second wait. A miss resets the streak. Reach the rival castle or hold the most hexes when time runs out.");
          let selected = s.castles.length === 1 ? 1 : 0;
          const choices = el("div", "cp-tabs"), hint = el("p", "note"), area = el("div");
          hint.setAttribute("role", "status");
          const buttons = s.teams.map((team, k) => {
            const b = button("Castle " + (k + 1) + " · " + team.name, () => choose(k));
            b.classList.add("quiz-team");
            b.style.setProperty("--team-color", team.color);
            return b;
          });
          choices.append(...buttons);
          body.append(choices, hint, area);
          function choose(k) {
            selected = k;
            buttons[1].disabled = !s.castles.length;
            buttons.forEach((b, j) => b.setAttribute("aria-pressed", j === k));
            s.castles.forEach((i, j) => area.firstChild.children[i].setAttribute("aria-pressed", j === k));
            hint.textContent = "Select an open hex to " + (s.castles[k] == null ? "place " : "move ") + s.teams[k].name + "’s castle.";
          }
          function render() {
            area.replaceChildren(PGQuiz.board(s, null, i => {
              const other = s.castles.indexOf(i);
              if (other >= 0) return choose(other);
              const first = !s.castles.length;
              s.castles[selected] = i;
              if (first) selected = 1;
              commit();
              render();
              area.firstChild.children[i].focus({preventScroll:true});
            }));
            choose(selected);
          }
          render();
        }]);
      } else panels.splice(panels.length - 1, 0, [mode === "gold" ? "Chest Loot" : mode === "terminal" ? "Crypto Loot" : "Fishing Loot", function () {
        editLoot(body, s, commit);
        if (mode === "fish") note("When distractions are off, the remaining catch probabilities are scaled to fill the table.");
      }]);
      if (mode === "terminal") panels.splice(panels.length - 1, 0, ["Distractions", function () {
        toggle("Show a distraction after a successful hack", "distractions", true);
        if (s.distractions) {
          note("Set an effect to 0% to disable it. The odds must total 100%.");
          editLoot(body, s, commit, true);
        }
      }]);
      if (mode === "fish") panels.splice(panels.length - 1, 0, ["Distractions", function () {
        toggle("Jellyfish can drift across other players’ screens", "distractions");
      }]);
    }
    var menu = select(panels.map(([label], i) => [i, label]), currentTab);
    menu.onchange = function () { show(menu.selectedIndex); };
    var compact = field("Room settings", menu);
    compact.classList.add("quiz-menu");
    parent.append(compact, tabs, body);
    function show(i) {
      menu.selectedIndex = i;
      currentTab = currentTabs[mode] = i;
      buttons.forEach(function (b, k) {
        b.setAttribute("aria-selected", k === i);
        b.tabIndex = k === i ? 0 : -1;
      });
      body.setAttribute("aria-labelledby", buttons[i].id);
      body.replaceChildren();
      panels[i][1]();
    }
    panels.forEach(function ([label], i) {
      var b = button(label, function () { show(i); });
      b.id = "quiz-setting-" + i;
      b.className = "ctab";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", body.id);
      b.onkeydown = function (event) {
        var step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        var next = (i + step + panels.length) % panels.length;
        show(next);
        buttons[next].focus();
        event.preventDefault();
      };
      buttons.push(b);
      tabs.append(b);
    });
    show(currentTab);
  }

  return { draw, validate };
})();