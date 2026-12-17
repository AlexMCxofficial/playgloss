(function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); }, picker = null, glassPicker, bgPicker = null;
  var FONT_LABELS = [["system", "System"], ["lato", "Lato"], ["helvetica", "Helvetica"], ["arial", "Arial"], ["segoe", "Segoe UI"],
    ["compasse", "Compasse"], ["fira-code", "Fira Code"], ["jetbrains-mono", "JetBrains Mono"]];
  var BG_LABELS = [["scheme", "Scheme"], ["color", "Color"], ["image", "Image"]];
  var MAX_PICTURE_FILE = 20 * 1024 * 1024, MAX_EDGE = 1920;

  function buttons(box, list, attr) {
    if (!box || box.children.length) return;
    list.forEach(function (x) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "small"; b.setAttribute(attr, x[0]); b.textContent = x[1];
      box.appendChild(b);
    });
  }
  function pressed(attr, value) {
    Array.prototype.forEach.call(document.querySelectorAll("button[" + attr + "]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute(attr) === value);
    });
  }

  function paint() {
    var s = PGTheme.get();
    pressed("data-reduce", s.reduce ? "on" : "off");
    pressed("data-glass", s.glass);
    $("glass-clear").hidden = s.glass !== "clear";
    $("glass-tint").hidden = s.glass !== "tinted";
    $("glass-range").value = s.transparency;
    if ($("glass-value") !== document.activeElement) $("glass-value").value = s.transparency;
    if (s.glass === "tinted" && !glassPicker) {
      glassPicker = ColorPicker.create({ value: s.tint, onChange: tint => PGTheme.set({ tint }) });
      $("glass-tint").appendChild(glassPicker.el);
    }
    pressed("data-compress", s.compress ? "on" : "off");
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-set]"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.themeSet === s.theme);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-scheme-set]"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.schemeSet === s.scheme);
    });
    $("custom-box").hidden = s.scheme !== "custom";
    if (s.scheme === "custom" && !picker) {
      picker = ColorPicker.create({
        value: s.accent,
        onChange: function (c) { PGTheme.set({ scheme: "custom", accent: c }); }
      });
      $("custom-box").appendChild(picker.el);
    }

    buttons($("font-family-buttons"), FONT_LABELS, "data-font-set");
    pressed("data-font-set", s.fontFamily);
    var pct = Math.round(s.fontSize * 100);
    if ($("font-size-slider") !== document.activeElement) $("font-size-slider").value = pct;
    if ($("font-size-input") !== document.activeElement) $("font-size-input").value = pct;

    buttons($("bg-type-buttons"), BG_LABELS, "data-bg-type-set");
    var view = imageBoxOpen ? "image" : s.bgType;
    pressed("data-bg-type-set", view);
    $("bg-color-box").hidden = view !== "color";
    $("bg-image-box").hidden = view !== "image";
    $("bg-fit-row").hidden = view !== "image" || s.bgType !== "image";
    $("bg-blur-row").hidden = view !== "image" || s.bgType !== "image";
    if (s.bgType === "color") {
      if (!bgPicker) {
        bgPicker = ColorPicker.create({
          value: s.bgColor,
          onChange: function (c) { PGTheme.set({ bgType: "color", bgColor: c }); }
        });
        $("bg-color-box").appendChild(bgPicker.el);
      } else bgPicker.set(s.bgColor);
    }
    pressed("data-bg-fit", s.bgFit);
    $("bg-blur-slider").value = s.bgBlur;
    if ($("bg-blur-value") !== document.activeElement) $("bg-blur-value").value = s.bgBlur;
    var preview = $("bg-image-preview"), saved = PGWallpaper.get(), poster = saved ? saved.poster : s.bgImage;
    preview.hidden = !poster;
    if (poster) $("bg-image-preview-img").src = poster;
    $("bg-image-clear").disabled = !poster;
    $("bg-play").hidden = !(saved && saved.clip);
    $("bg-export").hidden = !poster;
  }
  var imageBoxOpen = false, stopPreview = null;
  function endPreview() {
    if (stopPreview) stopPreview();
    stopPreview = null; $("bg-play").textContent = "Play preview";
    $("bg-image-preview-img").hidden = false;
  }
  $("bg-play").onclick = function () {
    if (stopPreview) return endPreview();
    var artwork = PGWallpaper.get();
    if (!artwork || !artwork.clip) return;
    stopPreview = PGMedia.mount($("bg-motion-preview"), artwork.clip, true);
    $("bg-play").textContent = "Stop preview";
    $("bg-image-preview-img").hidden = !artwork.clip.type.startsWith("audio/");
  };
  $("bg-export").onclick = function () {
    var artwork = PGWallpaper.get();
    if (artwork && artwork.clip) return PGMedia.save(artwork.clip);
    var poster = artwork ? artwork.poster : PGTheme.get().bgImage;
    if (poster) Promise.resolve().then(function () {
      var parts = poster.split(","), mime = /^data:([^;]+)/.exec(parts[0])[1];
      return new Blob([Uint8Array.from(atob(parts[1]), function (c) { return c.charCodeAt(0); })], { type: mime });
    }).then(function (blob) {
      PGMedia.save({ blob }, "playgloss-wallpaper." + (blob.type.split("/")[1] || "jpeg"));
    }).catch(function () { $("bg-image-msg").textContent = "The wallpaper could not be exported."; });
  };

  function paintModes() {
    var m = PGMode.get();
    Array.prototype.forEach.call(document.querySelectorAll("[data-mode-set]"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.modeSet === m.mode);
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-infinite-set]"), function (b) {
      b.setAttribute("aria-pressed", (b.dataset.infiniteSet === "on") === m.infinite);
    });
  }

  var APP = !!window.__TAURI__;
  function paintSplash() {
    var on = PGSplash.enabled();
    Array.prototype.forEach.call(document.querySelectorAll("[data-splash-set]"), function (b) {
      b.setAttribute("aria-pressed", (b.dataset.splashSet === "on") === on);
    });
    $("splash-web").hidden = APP;
  }

  var iconPicker, iconStatus = $("app-icon-status"), translucency = $("app-icon-translucency");
  var iconDisabled = /Android|Linux/i.test(navigator.userAgent + " " + navigator.platform);
  function paintIcon() {
    if (iconDisabled) {
      iconStatus.textContent = "App icon changes are unavailable on Linux and Android.";
      return;
    }
    var icon = PGAppIcon.get();
    pressed("data-icon-style", icon.style);
    $("app-icon-clear").hidden = icon.style !== "clear";
    $("app-icon-tint").hidden = icon.style !== "tinted";
    translucency.value = icon.translucency;
    if ($("app-icon-translucency-value") !== document.activeElement) $("app-icon-translucency-value").value = icon.translucency;
    if (icon.style === "tinted" && !iconPicker) {
      iconPicker = ColorPicker.create({ value: icon.color, onChange: function (color) { saveIcon({ color }); } });
      $("app-icon-tint").append(iconPicker.el);
    }
    PGAppIcon.preview($("app-icon-preview")).catch(function () {
      iconStatus.textContent = "The icon preview could not be loaded.";
    });
  }

  function saveIcon(change) {
    iconStatus.textContent = "";
    try {
      PGAppIcon.set(change).catch(function () {
        iconStatus.textContent = "The desktop icon could not be updated.";
      });
      paintIcon();
    } catch (err) {
      iconStatus.textContent = "The app icon preference could not be saved.";
    }
  }

  document.querySelectorAll("[data-icon-style]").forEach(function (button) {
    button.disabled = iconDisabled;
    button.onclick = function () { saveIcon({ style: button.dataset.iconStyle }); };
  });
  function pair(slider, field, save) {
    var min = Number(slider.min), max = Number(slider.max);
    slider.oninput = function () {
      field.value = slider.value;
      save(Number(slider.value));
    };
    field.oninput = function () {
      var n = field.valueAsNumber;
      if (Number.isInteger(n) && n >= min && n <= max) {
        slider.value = n;
        save(n);
      }
    };
    field.onchange = function () {
      var n = Math.round(field.valueAsNumber);
      if (isFinite(n)) slider.value = Math.max(min, Math.min(max, n));
      slider.oninput();
    };
  }
  pair($("glass-range"), $("glass-value"), transparency => PGTheme.set({ transparency }));
  pair($("bg-blur-slider"), $("bg-blur-value"), bgBlur => PGTheme.set({ bgBlur }));
  if (!iconDisabled) pair(translucency, $("app-icon-translucency-value"), translucency => saveIcon({ translucency }));

  function onlineOn() { try { return localStorage.getItem("online") === "1"; } catch (e) { return false; } }
  function paintOnline() {
    $("online-section").hidden = !APP;
    var on = onlineOn();
    Array.prototype.forEach.call(document.querySelectorAll("[data-online-set]"), function (b) {
      b.setAttribute("aria-pressed", (b.dataset.onlineSet === "on") === on);
    });
  }

  function paintDocsSide() {
    PGDocs.fields.forEach(key => pressed("data-search-" + key, PGDocs.show(key) ? "on" : "off"));
    var phone = PGDocs.isPhone(), side = PGDocs.side();
    Array.prototype.forEach.call(document.querySelectorAll("[data-docs-side-set]"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.docsSideSet === (phone ? "left" : side));
      b.disabled = phone;
    });
    $("docs-side-row").classList.toggle("is-off", phone);
    $("docs-side-phone").hidden = !phone;
  }

  function paintDirectWarning() {
    var enabled = PGInternet.directWarningEnabled();
    $("direct-warning-restore").disabled = enabled;
    $("direct-warning-status").textContent = enabled ? "Warning is on." : "Warning is off.";
  }

  const info = $("reading-info"), dialog = $("reading-dialog"), sets = $("reading-set");
  const key = PGDocs.reading().key, flags = $("reading-config").querySelectorAll("input");
  for (let i = 1; i <= 10; i++) sets.add(new Option("Set " + i, i));
  sets.onchange = () => { localStorage.setItem(key + ".set", sets.value); paintAdvanced(); };
  flags.forEach(box => box.onchange = () => localStorage.setItem(key + "." + sets.value + "." + box.value, +box.checked));
  document.querySelectorAll("[data-reading]").forEach(b => b.onclick = () => {
    localStorage.setItem(key, b.dataset.reading);
    paintAdvanced();
  });
  info.onclick = () => {
    const [left, right] = dialog.querySelectorAll("button"), message = $("reading-message");
    function finish(enable) {
      if (PGAdvanced.enabled()) {
        if (enable) localStorage.setItem(key, "1");
        else localStorage.removeItem(key);
      }
      dialog.close();
      paintAdvanced();
    }
    const disable = PGDocs.reading().unlocked;
    dialog.className = disable ? "" : "inverted";
    message.textContent = disable ? 'Disable "' + key + '"?' : "Ahoy user! ye 'ave found a 'idden secret game, wanna continue arr, mate?";
    left.textContent = disable ? "Cancel" : "Go Back";
    right.textContent = disable ? "Disable" : "Continue";
    left.onclick = () => dialog.close();
    right.onclick = disable ? () => finish(false) : () => {
      dialog.className = "pirate";
      message.textContent = "Sign the ship’s articles, matey?";
      left.textContent = "Accept";
      right.textContent = "Deny";
      left.onclick = () => finish(true);
      right.onclick = () => dialog.close();
      right.focus();
    };
    dialog.showModal();
  };

  function paintAdvanced() {
    paintDirectWarning();
    var adv = PGAdvanced.enabled();
    Array.prototype.forEach.call(document.querySelectorAll("[data-advanced-set]"), function (b) {
      b.setAttribute("aria-pressed", (b.dataset.advancedSet === "on") === adv);
    });
    $("advanced-note").hidden = !adv;
    info.disabled = !adv;
    const r = PGDocs.reading();
    $("reading-options").hidden = !r.unlocked;
    $("reading-key").textContent = key;
    pressed("data-reading", r.enabled ? "1" : "0");
    $("reading-config").hidden = !r.enabled;
    sets.value = r.set;
    flags.forEach(box => box.checked = r.shuffle(r.set, box.value));
    var hiddenRate = $("advanced-hidden-rate");
    hiddenRate.hidden = !PGAdvanced.hiddenUnlocked();
    hiddenRate.classList.toggle("is-off", !adv);
    if (!hiddenRate.hidden) $("advanced-hidden-rate-label").textContent = PGAdvanced.HIDDEN_RATE;
    var rate = PGAdvanced.hiddenRateEnabled();
    Array.prototype.forEach.call(hiddenRate.querySelectorAll("[data-hidden-rate-set]"), function (b) {
      b.setAttribute("aria-pressed", b.dataset.hiddenRateSet === String(rate));
      b.disabled = !adv;
    });
  }

  function shrink(file, done, failed) {
    var msg = $("bg-image-msg");
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { msg.textContent = "Please choose a PNG, JPEG, WebP or GIF picture."; failed(); return; }
    if (file.size > MAX_PICTURE_FILE) { msg.textContent = "That picture is too big (the limit is 20 MB)."; failed(); return; }
    var reader = new FileReader();
    reader.onerror = function () { msg.textContent = "The picture could not be read."; failed(); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { msg.textContent = "That file is not a picture this device can show."; failed(); };
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) { msg.textContent = "That file is not a picture this device can show."; failed(); return; }
        var k = Math.min(1, MAX_EDGE / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var cv = document.createElement("canvas"); cv.width = cw; cv.height = ch;
        var cx = cv.getContext("2d");
        cx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#000";
        cx.fillRect(0, 0, cw, ch);
        cx.drawImage(img, 0, 0, cw, ch);
        var q = 0.85, url = cv.toDataURL("image/jpeg", q);
        while (url.length > PGTheme.MAX_IMAGE && q > 0.3) { q -= 0.15; url = cv.toDataURL("image/jpeg", q); }
        if (url.length > PGTheme.MAX_IMAGE) { msg.textContent = "That picture is too detailed to keep on this device. Try a smaller one."; failed(); return; }
        done(url);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("button[data-theme-set]"), c = e.target.closest("button[data-scheme-set]"), o = e.target.closest("button[data-online-set]");
    var md = e.target.closest("button[data-mode-set]"), inf = e.target.closest("button[data-infinite-set]");
    var fnt = e.target.closest("button[data-font-set]"), bgType = e.target.closest("button[data-bg-type-set]");
    var bgFit = e.target.closest("button[data-bg-fit]"), adv = e.target.closest("button[data-advanced-set]");
    var docsSide = e.target.closest("button[data-docs-side-set]");
    var splash = e.target.closest("button[data-splash-set]"), compress = e.target.closest("button[data-compress]");
    var search = PGDocs.fields.find(key => e.target.hasAttribute("data-search-" + key));
    if (search) PGDocs.setShow(search, e.target.getAttribute("data-search-" + search) === "on");
    else if (e.target.dataset.reduce) PGTheme.set({ reduce: e.target.dataset.reduce === "on" });
    else if (e.target.matches("button[data-glass]")) PGTheme.set({ glass: e.target.dataset.glass });
    else if (compress) PGTheme.set({ compress: compress.dataset.compress === "on" });
    else if (docsSide) { if (!PGDocs.isPhone()) PGDocs.setSide(docsSide.dataset.docsSideSet); }
    else if (splash && APP) { PGSplash.setEnabled(splash.dataset.splashSet === "on"); paintSplash(); }
    else if (md) PGMode.set({ mode: md.dataset.modeSet });
    else if (inf) PGMode.set({ infinite: inf.dataset.infiniteSet === "on" });
    else if (t) PGTheme.set({ theme: t.dataset.themeSet });
    else if (c) PGTheme.set({ scheme: c.dataset.schemeSet });
    else if (fnt) PGTheme.set({ fontFamily: fnt.dataset.fontSet });
    else if (bgType) {
      var type = bgType.dataset.bgTypeSet;
      if (type === "image" && !(PGTheme.get().bgImage || PGWallpaper.has())) { imageBoxOpen = true; $("bg-image-msg").textContent = "Choose a picture to use it as the background."; paint(); return; }
      imageBoxOpen = false; $("bg-image-msg").textContent = "";
      endPreview(); PGTheme.set({ bgType: type });
    }
    else if (bgFit) PGTheme.set({ bgFit: bgFit.dataset.bgFit });
    else if (adv) { PGAdvanced.setEnabled(adv.dataset.advancedSet === "on"); paintAdvanced(); }
    else if (e.target.matches("button[data-hidden-rate-set]")) {
      PGAdvanced.setHiddenRate(e.target.dataset.hiddenRateSet === "true");
      paintAdvanced();
    }
    else if (o && APP) {
      try { localStorage.setItem("online", o.dataset.onlineSet === "on" ? "1" : "0"); } catch (x) {}
      paintOnline();
    }
    else if (e.target.id === "bg-image-clear") {
      imageBoxOpen = false; $("bg-image-input").value = ""; $("bg-image-msg").textContent = "";
      endPreview(); PGWallpaper.clear().then(paint).catch(function (err) { $("bg-image-msg").textContent = err.message; });
    }
  });

  document.addEventListener("input", function (e) {
    var id = e.target.id;
    if (id === "font-size-slider") {
      var v = parseInt(e.target.value, 10);
      $("font-size-input").value = v;
      PGTheme.set({ fontSize: v / 100 });
    } else if (id === "font-size-input") {
      var n = parseInt(e.target.value, 10);
      if (n >= 75 && n <= 150) { $("font-size-slider").value = n; PGTheme.set({ fontSize: n / 100 }); }
    }
  });
  document.addEventListener("change", function (e) {
    if (e.target.id === "font-size-input") {
      var n = parseInt(e.target.value, 10);
      n = isFinite(n) ? Math.max(75, Math.min(150, n)) : 100;
      e.target.value = n; $("font-size-slider").value = n; PGTheme.set({ fontSize: n / 100 });
    } else if (e.target.id === "bg-image-input") {
      var file = e.target.files && e.target.files[0], msg = $("bg-image-msg");
      if (!file) return;
      endPreview();
      var input = e.target; input.disabled = true;
      msg.textContent = "Preparing your wallpaper…";
      async function install(artwork) {
        try {
          await PGWallpaper.set(artwork);
          imageBoxOpen = false; msg.textContent = "Wallpaper saved."; paint();
        } catch (err) { msg.textContent = err.message || "The wallpaper could not be saved."; }
        finally { input.disabled = false; input.value = ""; }
      }
      if (PGMedia.fileType(file.name)) {
        PGMedia.loadClip(file).then(function (clip) { return install({ poster: clip.poster, clip }); }).catch(function (err) {
          msg.textContent = err.message; input.disabled = false; input.value = "";
        });
      } else shrink(file, function (url) { install({ poster: url }); }, function () { input.disabled = false; input.value = ""; });
    }
  });

  var signalingInput = $("online-signaling"), signalingStatus = $("online-signaling-status");
  signalingInput.value = PGInternet.endpoint();
  var signalingDialog = $("signaling-default-dialog"), dismissWarning = $("signaling-default-dismiss");
  var ignoreSignalingWarning = "playgloss-hide-signaling-warning";
  function fillSignalingDefault() {
    signalingInput.value = PGInternet.defaultEndpoint;
    signalingStatus.textContent = "Press Save to use the shared PlayGloss service.";
    $("online-signaling-save").focus();
  }
  $("online-signaling-default").onclick = function () {
    if (!PGAdvanced.enabled()) return;
    try {
      if (localStorage.getItem(ignoreSignalingWarning) === "1") return fillSignalingDefault();
    } catch (err) {}
    dismissWarning.checked = false;
    signalingDialog.returnValue = "";
    signalingDialog.showModal();
  };
  signalingDialog.querySelectorAll("button").forEach(function (button) {
    button.onclick = function () { signalingDialog.close(button.value); };
  });
  signalingDialog.addEventListener("close", function () {
    if (signalingDialog.returnValue !== "use") return;
    if (dismissWarning.checked) {
      try { localStorage.setItem(ignoreSignalingWarning, "1"); } catch (err) {}
    }
    fillSignalingDefault();
  });
  $("online-signaling-save").onclick = function () {
    if (!PGAdvanced.enabled()) return;
    var value = signalingInput.value.trim(), endpoint = Link.signaling(value);
    if (value && !endpoint) { signalingStatus.textContent = "Enter a valid HTTPS service URL."; return; }
    try {
      if (endpoint) localStorage.setItem(PGInternet.storage, endpoint);
      else localStorage.removeItem(PGInternet.storage);
      signalingInput.value = PGInternet.endpoint();
      signalingStatus.textContent = endpoint ? "Internet service saved." : "Internet service cleared.";
    } catch (err) { signalingStatus.textContent = "The setting could not be saved."; }
  };

  $("direct-warning-restore").onclick = function () {
    try {
      PGInternet.restoreDirectWarning();
      paintDirectWarning();
    } catch (err) {
      $("direct-warning-status").textContent = "The warning setting could not be saved.";
    }
  };

  PGTheme.subscribe(paint);
  PGWallpaper.ready.then(paint);
  PGConfig.setupSettings($("settings-profiles"));
  PGMode.subscribe(paintModes);
  PGDocs.subscribe(paintDocsSide);
  window.addEventListener("pageshow", paintAdvanced);
  window.addEventListener("storage", paintAdvanced);
  paintDocsSide();
  paint();
  paintModes();
  paintSplash();
  paintIcon();
  paintOnline();
  paintAdvanced();
})();