// Marketplace controls. No network requests are made until a wallpaper link is opened.
(function () {
  "use strict";
  var el = PGConfig.el, button = PGConfig.button;
  var status = document.getElementById("market-status"), busy = false;
  var refreshSettingsProfiles = PGConfig.settingsProfiles(document.getElementById("market-setting-profiles"));
  function details(config) {
    var c = config.custom, a = config.advanced, dl = el("dl", "preset-details");
    function pair(label, value) { dl.append(el("dt", "", label), el("dd", "", value)); }
    var time = Game.TIMES.find(function (entry) { return entry[0] === c.time; });
    pair("Wheel mode", c.extreme ? "Extreme" : "Default");
    pair("Infinite", c.inf ? "On" : "Off");
    pair("Hearts", String(c.hearts) + (c.inf ? "" : " (Infinite only)"));
    pair("Target score", String(c.targetScore) + (c.inf ? " (when Infinite is off)" : ""));
    pair("Answer time", time[1]);
    pair("Power-ups", PGPower.enabled(c.power).map(function (id) { return PGPower.label(id); }).join(", ") || "None");
    pair("Difficulty colors", Object.keys(c.levelColors).length ? JSON.stringify(c.levelColors) : "Default");
    pair("Name filters", c.nameFilters.length ? c.nameFilters.join(", ") : "None");
    pair("Name filter matching", Object.keys(c.nameFilterOptions).filter(function (key) { return c.nameFilterOptions[key]; }).join(", ") || "Default");
    if (a) {
      pair("Questions", a.questionsMode === "default" ? "Built-in word list" : a.customQuestions.length + " custom questions");
      pair("Surprise slice", a.eggEnabled ? "On" : "Off");
      pair("Surprise multiplier", a.eggMultiplier + "×");
      pair("Configured probabilities", Object.keys(a.weights).map(function (id) {
        return (PGAdvanced.LEVEL_NAMES[id] || PGPower.label(id)) + " " + a.weights[id] + "%";
      }).join(" · "));
    }
    return dl;
  }
  function preset(entry, scope, target, differences, apply) {
    var section = el("article", "market-preset"), disclosure = el("details"), actions = el("div", "row");
    disclosure.append(el("summary", "", entry.name), el("p", "note", entry.description));
    if (differences) disclosure.append(differences);
    function action(label, run) {
      return button(label, async function () {
        if (busy) return;
        busy = true;
        status.textContent = "";
        try { await run(); }
        catch (err) { status.textContent = err.message || "This preset could not be saved or applied."; }
        finally { busy = false; }
      });
    }
    actions.append(action("Apply", function () { return apply(entry, false, scope); }),
      action("Add as a profile", async function () {
        await PGConfig.savePreset(scope, entry.name, entry.description, entry.config);
        if (scope === "settings") await refreshSettingsProfiles();
        status.textContent = "Saved " + entry.name + " as a profile.";
      }),
      action("Apply and add this as a profile", function () { return apply(entry, true, scope); }));
    disclosure.append(actions);
    section.append(disclosure); document.getElementById(target).append(section);
  }
  async function useGamePreset(entry, add, scope) {
    var previous = JSON.parse(sessionStorage.getItem("playgloss-session-v3") || "null");
    if (previous && previous.g && !previous.g.over &&
      !window.confirm("Apply this configuration and end the current game?")) return;
    var id = add ? await PGConfig.savePreset(scope, entry.name, entry.description, entry.config) : null;
    sessionStorage.setItem("playgloss-market-custom", JSON.stringify({ config: entry.config, id: id }));
    location.href = "play.html?setup=market";
  }
  PGMarketPresets.forEach(function (entry) {
    preset(entry, "custom", entry.config.advanced ? "market-advanced" : "market-standard", details(entry.config), useGamePreset);
  });
  PGMarketQuizPresets.forEach(function (entry) {
    preset(entry, PGConfig.quizScope(entry.config.data.mode), "market-quiz-presets", null, useGamePreset);
  });
  PGMarketSettings.forEach(function (entry) {
    preset(entry, "settings", "market-settings-presets", null, PGConfig.applySettingsPreset);
  });
})();
