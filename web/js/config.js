// Settings exchange, saved profiles and Custom rules. MIT License.
var PGConfig = (function () {
  "use strict";
  var settingsKeys = ["theme", "scheme", "accent", "font-family", "font-size", "bg-type", "bg-color",
    "bg-fit", "bg-blur", "playgloss-wallpaper", "mode", "infinite", "look-before", "mode-theme-owned",
    "startup-splash", "online", "advanced-mode", "docs-side", "docs-sidebar", "playgloss-audio-enabled",
    "playgloss-audio-volume"];
  var customKey = "playgloss-custom-rules";
  var warning = "Files contain settings and device-local artwork references. If the wallpaper or profile artwork is missing from its original storage path, select the file again on this device.";
  function replace(keys, next) {
    var previous = keys.map(function (k) { return localStorage.getItem(k); });
    try {
      keys.forEach(function (k) {
        if (typeof next[k] === "string") localStorage.setItem(k, next[k]);
        else localStorage.removeItem(k);
      });
    } catch (err) {
      keys.forEach(function (k) { localStorage.removeItem(k); });
      keys.forEach(function (k, i) { if (previous[i] !== null) localStorage.setItem(k, previous[i]); });
      throw err;
    }
  }
  function savedCustom() {
    try { return JSON.parse(localStorage.getItem(customKey)); } catch (err) { return null; }
  }
  function keepCustom(custom) { localStorage.setItem(customKey, JSON.stringify(custom)); }
  function resetCustom(custom) {
    PGAdvanced.reset();
    keepCustom(custom);
    ["playgloss-quiz-setup", "playgloss-quiz-launch"].forEach(function (k) { sessionStorage.removeItem(k); });
  }

  function takeSettings() {
    var settings = {};
    settingsKeys.forEach(function (k) {
      var v = localStorage.getItem(k);
      if (v !== null) settings[k] = v;
    });
    return Promise.all([PGProfile.referenceArtwork(), PGWallpaper.reference()]).then(function (references) {
      if (references[1]) settings["playgloss-wallpaper"] = references[1];
      return { app: "PlayGloss", kind: "settings", version: 1, settings: settings, artwork: references[0] };
    });
  }
  function readSettings(value) {
    if (!value || value.app !== "PlayGloss" || value.kind !== "settings" || value.version !== 1 ||
      !value.settings || typeof value.settings !== "object" || Array.isArray(value.settings)) throw new Error("Choose a PlayGloss Settings JSON file.");
    var next = {};
    settingsKeys.forEach(function (k) {
      if (typeof value.settings[k] === "string" && value.settings[k].length <= 4096) next[k] = value.settings[k];
    });
    return next;
  }
  async function applySettings(value) {
    var next = readSettings(value);
    var hadWallpaper = next["bg-type"] === "image";
    if (!await PGWallpaper.exists(next["playgloss-wallpaper"])) {
      delete next["playgloss-wallpaper"];
      if (hadWallpaper) next["bg-type"] = "scheme";
    }
    var former = await PGProfile.referenceArtwork();
    var applied = await PGProfile.restoreArtwork(value.artwork);
    try { replace(settingsKeys.concat("bg-image"), next); }
    catch (err) { await PGProfile.restoreArtwork(former); throw err; }
    return (hadWallpaper && !next["playgloss-wallpaper"]) || !applied;
  }
  async function resetSettings() {
    var former = await PGProfile.referenceArtwork();
    await PGProfile.restoreArtwork(null);
    try {
      replace(settingsKeys.concat("bg-image", PGAdvanced.HIDDEN_RATE, PGAdvanced.HIDDEN_UNLOCKED,
        "adv-egg-multiplier"), {});
    } catch (err) { await PGProfile.restoreArtwork(former); throw err; }
  }

  function list(scope) { return PGMedia.data("presets/" + scope).then(function (v) { return v || []; }); }
  function writeList(scope, value) { return PGMedia.data("presets/" + scope, value); }
  async function savePreset(scope, name, description, value) {
    var entries = await list(scope), key = name.toLowerCase();
    var previous = entries.find(function (entry) { return entry.preset === key; });
    if (previous) {
      await writeList(scope, entries.map(function (entry) {
        return entry === previous ? Object.assign({}, entry, { description: description, value: value }) : entry;
      }));
      return previous.id;
    }
    if (entries.length >= 30) throw new Error("You can save up to 30 profiles. Delete a profile before adding this preset.");
    var label = name, suffix = 1;
    while (entries.some(function (entry) { return entry.name.toLowerCase() === label.toLowerCase(); })) {
      label = name + " (Preset" + (suffix === 1 ? "" : " " + suffix) + ")";
      suffix++;
    }
    var id = PGMedia.id();
    await writeList(scope, entries.concat({ id: id, name: label, description: description, preset: key, value: value }));
    return id;
  }

  async function applySettingsPreset(entry, add) {
    var id = add ? await savePreset("settings", entry.name, entry.description, entry.config) : null;
    var missing = await applySettings(entry.config);
    if (id) localStorage.setItem("playgloss-active-settings", id);
    else localStorage.removeItem("playgloss-active-settings");
    reloadSettings(missing);
  }

  function el(tag, cls, value) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value !== undefined) n.textContent = value;
    return n;
  }
  function button(text, click) {
    var b = el("button", "small", text); b.type = "button"; b.onclick = click;
    return b;
  }
  function profiles(root, options) {
    var heading = el("h3", "", options.title), rows = el("div", "preset-list"), status = el("p", "note");
    status.setAttribute("role", "status");
    var name = el("input"), desc = el("input"), form = el("form", "preset-form");
    var nameLabel = el("label", "", "Profile name"), descLabel = el("label", "", "Description (optional)");
    name.required = true; name.maxLength = 60; desc.maxLength = 250;
    nameLabel.append(name); descLabel.append(desc);
    var save = el("button", "small", "Save current as profile");
    form.append(nameLabel, descLabel, save);
    root.append(heading, form, rows, status);
    var entries = [], busy = false;
    function render() {
      rows.replaceChildren();
      if (!entries.length) rows.append(el("p", "note", "No saved profiles."));
      entries.forEach(function (entry, i) {
        var row = el("article", "preset-item"), info = el("div");
        info.append(el("strong", "", entry.name));
        if (entry.description) info.append(el("p", "note", entry.description));
        if (options.detail) info.append(options.detail(entry.value));
        if (localStorage.getItem("playgloss-active-" + options.scope) === entry.id) info.append(el("span", "note", "Active profile"));
        var controls = el("div", "row");
        var load = button("Apply", function () {
          run(async function () {
            var message = await options.apply(entry.value);
            localStorage.setItem("playgloss-active-" + options.scope, entry.id);
            if (options.after) options.after(message);
            return "Applied " + entry.name + ".";
          });
        });
        var update = button("Overwrite", function () {
          if (!window.confirm("Overwrite the saved configuration for " + entry.name + "?")) return;
          run(async function () {
            var value = await options.capture();
            await persist(entries.map(function (item) { return item === entry ? Object.assign({}, item, { value: value }) : item; }));
            return "Updated " + entry.name + ".";
          });
        });
        function move(step) {
          run(async function () {
            var next = entries.slice();
            next.splice(i, 1); next.splice(i + step, 0, entry);
            await persist(next);
          });
        }
        var up = button("↑", function () { move(-1); }), down = button("↓", function () { move(1); });
        up.disabled = i === 0; down.disabled = i === entries.length - 1;
        up.setAttribute("aria-label", "Move " + entry.name + " up"); down.setAttribute("aria-label", "Move " + entry.name + " down");
        var remove = button("Delete", function () {
          if (!window.confirm("Delete the saved profile " + entry.name + "?")) return;
          run(async function () {
            await persist(entries.filter(function (item) { return item !== entry; }));
            if (localStorage.getItem("playgloss-active-" + options.scope) === entry.id) localStorage.removeItem("playgloss-active-" + options.scope);
            return "Deleted " + entry.name + ".";
          });
        });
        controls.append(load, update, up, down, remove);
        row.append(info, controls); rows.append(row);
      });
    }
    async function persist(next) { await writeList(options.scope, next); entries = next; }
    async function run(task) {
      if (busy) return;
      busy = true; save.disabled = true;
      try { status.textContent = await task() || ""; render(); }
      catch (err) { status.textContent = err.message || "Profile storage is unavailable."; }
      finally { busy = false; save.disabled = false; }
    }
    form.onsubmit = function (e) {
      e.preventDefault();
      run(async function () {
        var label = name.value.trim();
        if (!label || entries.length >= 30) throw new Error("Enter a name and keep up to 30 profiles.");
        if (entries.some(function (entry) { return entry.name.toLowerCase() === label.toLowerCase(); })) throw new Error("A profile with that name already exists.");
        var id = PGMedia.id(), value = await options.capture();
        await persist(entries.concat({ id: id, name: label, description: desc.value.trim(), value: value }));
        localStorage.setItem("playgloss-active-" + options.scope, id);
        name.value = desc.value = "";
        return "Saved " + label + ".";
      });
    };
    run(async function () { entries = await list(options.scope); });
  }
  function settingsProfiles(root) {
    profiles(root, { title: "Settings profiles", scope: "settings", capture: takeSettings, apply: applySettings, after: reloadSettings });
  }
  function reloadSettings(missing) {
    if (missing) window.alert("Some artwork could not be found on this device. Import the missing pictures or wallpaper again.");
    location.reload();
  }
  function setupSettings(root) {
    var controls = el("div", "row"), status = el("p", "note");
    status.setAttribute("role", "status");
    controls.append(button("Export Settings", async function () {
      try {
        var value = await takeSettings();
        PGTransfer.exportFile({ title: "Export PlayGloss Settings", filename: "playgloss-settings.json",
          mime: "application/json", note: warning, text: JSON.stringify(value, null, 2) });
      } catch (err) { status.textContent = err.message; }
    }));
    controls.append(button("Import Settings", function () {
      PGTransfer.importFile({ title: "Import PlayGloss Settings", note: warning + " Import replaces the current settings.",
        onText: async function (text) { return { ok: true, missing: await applySettings(JSON.parse(text)) }; },
        onDone: function (result) { localStorage.removeItem("playgloss-active-settings"); reloadSettings(result.missing); } });
    }));
    controls.append(button("Reset PlayGloss Settings", async function () {
      if (!window.confirm("Reset all current PlayGloss settings and clear the active wallpaper and online profile artwork? Saved profiles can still be applied.")) return;
      try {
        await resetSettings(); localStorage.removeItem("playgloss-active-settings"); reloadSettings();
      } catch (err) { status.textContent = err.message; }
    }));
    root.append(el("p", "note", warning), controls, status);
    settingsProfiles(root);
  }
  return { savedCustom: savedCustom, keepCustom: keepCustom, resetCustom: resetCustom,
    profiles: profiles, savePreset: savePreset, applySettingsPreset: applySettingsPreset, settingsProfiles: settingsProfiles, setupSettings: setupSettings, el: el, button: button };
})();
