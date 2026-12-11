// Look of the site: dark, light or wallpaper theme, color scheme and custom accent color.
// Fonts: family and size. Background: the scheme's own, a solid color, or the player's own picture (with fit and blur).
// Saved only on this device (localStorage) and never sent anywhere. MIT License (see LICENSE).
var PGTheme = (function () {
  var root = document.documentElement, SCHEMES = ["playgloss", "oled", "yaru", "extreme", "custom"], subs = [];
  var FONT_STACKS = {
    "system": 'Lato,"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif',
    "lato": '"PlayGloss Lato",Lato,"Segoe UI",Arial,sans-serif',
    "helvetica": 'Helvetica,"Helvetica Neue",Arial,sans-serif',
    "arial": 'Arial,"Helvetica Neue",Helvetica,sans-serif',
    "segoe": '"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif',
    "compasse": '"Compasse",Georgia,"Times New Roman",serif',
    "fira-code": '"Fira Code","JetBrains Mono",Consolas,"Courier New",monospace',
    "jetbrains-mono": '"JetBrains Mono","Fira Code",Consolas,"Courier New",monospace'
  };
  var FONTS = Object.keys(FONT_STACKS), THEMES = ["dark", "light", "image"];
  // A picture is only kept when it is a small, plain image data URL (the settings page makes one from the file the player picks).
  var IMAGE = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+\/]+={0,2}$/, MAX_IMAGE = 4500000;
  var HEX = /^#[0-9a-f]{6}$/;
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var save = function (k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var goodImage = function (v) { return typeof v === "string" && v.length <= MAX_IMAGE && IMAGE.test(v); };
  var st = {
    theme: read("theme"),
    scheme: read("scheme"),
    accent: read("accent"),
    fontFamily: read("font-family"),
    fontSize: parseFloat(read("font-size")),
    bgType: read("bg-type"),
    bgColor: read("bg-color"),
    bgImage: read("bg-image"),
    bgFit: read("bg-fit"),
    bgBlur: parseFloat(read("bg-blur"))
  };
  // A look that a host has put on this page for the length of a game (see force()). It is never saved.
  var forced = null, ignoreForced = false, wallpaperPoster = null, sampledPoster = null, palette = null;
  var shortcut, appliedScheme;
  var extremePreviousKey = "playgloss-extreme-previous";
  if (!THEMES.includes(st.theme)) st.theme = "dark";
  if (SCHEMES.indexOf(st.scheme) < 0) st.scheme = "playgloss";
  if (!HEX.test(st.accent || "")) st.accent = "#1565c0";
  if (st.theme === "light" && (st.scheme === "oled" || st.scheme === "extreme")) st.theme = "dark";
  if (FONTS.indexOf(st.fontFamily) < 0) st.fontFamily = "system";
  st.fontSize = isFinite(st.fontSize) ? Math.max(0.75, Math.min(1.5, st.fontSize)) : 1;
  st.bgBlur = isFinite(st.bgBlur) ? Math.max(0, Math.min(10, Math.round(st.bgBlur))) : 0;
  if (["scheme", "color", "image"].indexOf(st.bgType) < 0) st.bgType = "scheme";
  if (!HEX.test(st.bgColor || "")) st.bgColor = "#000000";
  if (!goodImage(st.bgImage)) st.bgImage = null;
  if (["cover", "contain"].indexOf(st.bgFit) < 0) st.bgFit = "cover";
  if (st.bgType === "image" && !st.bgImage && !read("playgloss-wallpaper")) st.bgType = "scheme";

  function lum(c) {
    var v = rgb(c).map(function (x) { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); });
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
  }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

  function rgb(color) {
    var n = parseInt(color.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function hex(channels) {
    return "#" + channels.map(function (n) { return Math.round(n).toString(16).padStart(2, "0"); }).join("");
  }
  function mix(a, b, amount) {
    var target = rgb(b);
    return hex(rgb(a).map(function (n, i) { return n + (target[i] - n) * amount; }));
  }
  function imagePalette(image) {
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    var ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    var pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    // Group similar pixels so we can use the image's dominant color, weighting transparent pixels by alpha.
    var buckets = new Map();
    for (var i = 0; i < pixels.length; i += 4) {
      var r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], alpha = pixels[i + 3];
      if (!alpha) continue;
      var key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
      var bucket = buckets.get(key) || [0, 0, 0, 0];
      bucket[0] += r * alpha; bucket[1] += g * alpha; bucket[2] += b * alpha; bucket[3] += alpha;
      buckets.set(key, bucket);
    }
    var best = [0, 0, 0, 0];
    buckets.forEach(function (bucket) { if (bucket[3] > best[3]) best = bucket; });
    if (!best[3]) return null;
    var color = hex(best.slice(0, 3).map(function (sum) { return sum / best[3]; }));
    var bg = mix(color, "#101216", .82), surface = mix(bg, "#ffffff", .14);
    var accent = color;
    // Lighten the accent until it is readable against the background and stands out on cards.
    for (var step = 1; ratio(accent, bg) < 4.5 || ratio(accent, surface) < 3; step++) {
      accent = mix(color, "#ffffff", step / 20);
    }
    return { bg: bg, accent: accent };
  }
  function sampleWallpaper(poster) {
    if (poster === sampledPoster) return;
    sampledPoster = poster;
    palette = null;
    if (!poster) return;
    var image = new Image();
    image.onload = function () {
      if (poster !== sampledPoster) return;
      try { palette = imagePalette(image); } catch (e) { palette = null; }
      apply();
    };
    image.src = poster;
  }
  function setWallpaperPoster(poster) {
    wallpaperPoster = goodImage(poster) ? poster : null;
    apply();
  }

  var COLOR_VARS = ["--bg", "--fg", "--muted", "--surface", "--border"];
  function apply() {
    var theme = st.theme === "light" ? "light" : "dark";
    var hostScheme = ignoreForced ? null : forced;
    var scheme = (hostScheme && theme === "dark") ? hostScheme : st.scheme;
    var adapt = st.theme === "image" && st.bgType === "image" && !hostScheme;
    sampleWallpaper(adapt ? wallpaperPoster || st.bgImage : null);
    var imageLook = adapt && palette;
    if (imageLook) scheme = "image";
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-scheme", appliedScheme = scheme);
    if (shortcut) shortcut.setAttribute("aria-pressed", scheme === "extreme");
    var meta = document.querySelector && document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", imageLook ? imageLook.bg : scheme === "extreme" ? "#2a0505" : theme === "light" ? "#ffffff" : "#000000");
    var s = root.style;
    if (scheme === "custom" || imageLook) {
      // text on the accent color is black or white, whichever is easier to read
      var accent = imageLook ? imageLook.accent : st.accent;
      s.setProperty("--accent", accent);
      s.setProperty("--on-accent", ratio(accent, "#ffffff") >= ratio(accent, "#000000") ? "#ffffff" : "#000000");
      // an accent that is nearly the page color gets an outline so buttons stay visible
      s.setProperty("--edge", ratio(accent, imageLook ? imageLook.bg : theme === "light" ? "#ffffff" : "#000000") < 3 ? "var(--fg)" : "transparent");
    } else {
      ["--accent", "--on-accent", "--edge"].forEach(function (k) { s.removeProperty(k); });
    }
    s.setProperty("--font-family", FONT_STACKS[st.fontFamily] || FONT_STACKS.system);
    s.setProperty("--font-size", String(st.fontSize));
    applyBackground(s, imageLook);
  }

  // Background. "scheme" leaves the scheme's own colors alone. "color" paints the page with the chosen color and picks the
  // text, card and border colors from it so everything stays readable. "image" shows the picture behind a light veil.
  function applyBackground(s, imageLook) {
    COLOR_VARS.forEach(function (k) { s.removeProperty(k); });
    s.removeProperty("color-scheme");
    s.removeProperty("--bg-image"); s.removeProperty("--bg-fit"); s.removeProperty("--bg-blur");
    root.setAttribute("data-bg", "scheme");
    if (imageLook) paintColors(s, imageLook.bg);
    if (st.bgType === "color") {
      paintColors(s, st.bgColor);
      root.setAttribute("data-bg", "color");
    } else if (st.bgType === "image") {
      if (st.bgImage && !read("playgloss-wallpaper")) s.setProperty("--bg-image", 'url("' + st.bgImage + '")');
      s.setProperty("--bg-fit", st.bgFit);
      s.setProperty("--bg-blur", st.bgBlur + "px");
      root.setAttribute("data-bg", "image");
    }
  }
  function paintColors(s, bg) {
    var dark = ratio(bg, "#ffffff") >= ratio(bg, "#000000"), fg = dark ? "#ffffff" : "#111111";
    s.setProperty("--bg", bg); s.setProperty("--fg", fg);
    s.setProperty("--surface", "color-mix(in srgb," + bg + " 86%," + fg + ")");
    s.setProperty("--border", "color-mix(in srgb," + bg + " 72%," + fg + ")");
    s.setProperty("--muted", "color-mix(in srgb," + fg + " 78%," + bg + ")");
    s.setProperty("color-scheme", dark ? "dark" : "light");
  }

  function get() {
    return {
      theme: st.theme, scheme: st.scheme, accent: st.accent,
      fontFamily: st.fontFamily, fontSize: st.fontSize,
      bgType: st.bgType, bgColor: st.bgColor, bgImage: st.bgImage, bgFit: st.bgFit, bgBlur: st.bgBlur
    };
  }

  // The guest can override the host's Extreme look with Light or the Extreme shortcut.
  // Nothing is saved, and force(null) restores the guest's own look.
  function force(scheme) {
    var next = scheme === "extreme" ? "extreme" : null;
    if (forced !== next) ignoreForced = false;
    forced = next;
    apply();
  }
  // OLED and Extreme are dark-only looks: choosing one switches to Dark, and choosing Light leaves it.
  // Returns { ok:false } only when the picture could not be saved on this device (it is too big for the browser's storage).
  function set(p) {
    var ok = true, wasExtreme = st.scheme === "extreme";
    if (THEMES.includes(p.theme)) st.theme = p.theme;
    if (p.scheme && SCHEMES.indexOf(p.scheme) >= 0) st.scheme = p.scheme;
    if (p.accent && HEX.test(p.accent)) st.accent = p.accent;
    if (p.fontFamily && FONTS.indexOf(p.fontFamily) >= 0) st.fontFamily = p.fontFamily;
    if (p.fontSize !== undefined) {
      var fs = parseFloat(p.fontSize);
      if (isFinite(fs)) st.fontSize = Math.round(Math.max(0.75, Math.min(1.5, fs)) * 100) / 100;
    }
    if (p.bgType && ["scheme", "color", "image"].indexOf(p.bgType) >= 0) st.bgType = p.bgType;
    if (p.bgColor && HEX.test(p.bgColor)) st.bgColor = p.bgColor;
    if (p.bgImage !== undefined) {
      if (p.bgImage === null) { st.bgImage = null; if (st.bgType === "image" && !read("playgloss-wallpaper")) st.bgType = "scheme"; }
      else if (goodImage(p.bgImage)) st.bgImage = p.bgImage;
    }
    if (p.bgFit && ["cover", "contain"].indexOf(p.bgFit) >= 0) st.bgFit = p.bgFit;
    if (p.bgBlur !== undefined) {
      var b = parseFloat(p.bgBlur);
      if (isFinite(b)) st.bgBlur = Math.max(0, Math.min(10, Math.round(b)));
    }
    if (st.bgType === "image" && !st.bgImage && !read("playgloss-wallpaper")) st.bgType = "scheme";
    if (p.theme !== "image" && (p.scheme === "oled" || p.scheme === "extreme")) st.theme = "dark";
    else if (p.theme === "light" && (st.scheme === "oled" || st.scheme === "extreme")) st.scheme = "playgloss";
    if (wasExtreme && st.scheme !== "extreme") save(extremePreviousKey, null);

    save("theme", st.theme); save("scheme", st.scheme); save("accent", st.accent);
    save("font-family", st.fontFamily); save("font-size", String(st.fontSize));
    save("bg-type", st.bgType); save("bg-color", st.bgColor); save("bg-fit", st.bgFit); save("bg-blur", String(st.bgBlur));
    if (p.bgImage !== undefined || st.bgImage === null) ok = save("bg-image", st.bgImage);
    if (!ok) { st.bgImage = null; if (st.bgType === "image") st.bgType = "scheme"; save("bg-type", st.bgType); }
    apply();
    subs.forEach(function (f) { f(get()); });
    return { ok: ok };
  }

  function toggleExtreme() {
    if (appliedScheme === "extreme") {
      ignoreForced = !!forced;
      if (st.scheme !== "extreme") return apply();
      var previous;
      try { previous = JSON.parse(read(extremePreviousKey)); } catch (e) {}
      if (previous && THEMES.includes(previous.theme) && SCHEMES.includes(previous.scheme) && previous.scheme !== "extreme") {
        set({ theme: previous.theme, scheme: previous.scheme });
      } else set({ scheme: "playgloss" });
    } else {
      if (st.scheme !== "extreme") save(extremePreviousKey, JSON.stringify({ theme: st.theme, scheme: st.scheme }));
      set({ scheme: "extreme" });
    }
  }
  apply();

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("theme-toggle");
    if (btn) btn.addEventListener("click", function () { set({ theme: st.theme === "light" ? "dark" : "light" }); });
    shortcut = document.getElementById("extreme-toggle");
    if (shortcut) {
      shortcut.setAttribute("aria-pressed", appliedScheme === "extreme");
      shortcut.addEventListener("click", toggleExtreme);
      if (document.querySelector && document.querySelector("[data-guest-theme]")) document.addEventListener("keydown", function (event) {
        if (event.key.toLowerCase() !== "e" || event.repeat || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
            event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || document.querySelector("dialog[open]")) return;
        toggleExtreme();
      });
    }
  });
  return { get: get, set: set, force: force, apply: apply, setWallpaperPoster: setWallpaperPoster,
    subscribe: function (f) { subs.push(f); }, MAX_IMAGE: MAX_IMAGE };
})();
