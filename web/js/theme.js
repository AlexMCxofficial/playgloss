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
  var IMAGE = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+\/]+={0,2}$/, MAX_IMAGE = 4500000;
  var HEX = /^#[0-9a-f]{6}$/;
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var save = function (k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var goodImage = function (v) { return typeof v === "string" && v.length <= MAX_IMAGE && IMAGE.test(v); };
  var st = {
    theme: read("theme"), compress: read("theme-compress") !== "0",
    reduce: read("reduce-motion") === "1",
    glass: ["clear","tinted"].includes(read("glass")) ? read("glass") : "default",
    transparency: Math.max(1, Math.min(99, Number(read("glass-transparency")) || 35)),
    tint: HEX.test(read("glass-tint")) ? read("glass-tint") : "#1565c0",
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
    var width = st.compress ? Math.min(64, image.naturalWidth || 64) : image.naturalWidth;
    var height = st.compress ? Math.min(64, image.naturalHeight || 64) : image.naturalHeight;
    canvas.width = width;
    canvas.height = Math.min(height, 128);
    var ctx = canvas.getContext("2d");
    var sums = [0, 0, 0], weight = 0;
    for (var y = 0; y < height; y += canvas.height) {
      var rows = Math.min(canvas.height, height - y);
      ctx.clearRect(0, 0, width, rows);
      ctx.drawImage(image, 0, -y, width, height);
      var pixels = ctx.getImageData(0, 0, width, rows).data;
      for (var i = 0; i < pixels.length; i += 4) {
        var alpha = pixels[i + 3];
        weight += alpha;
        for (var c = 0; c < 3; c++) sums[c] += pixels[i + c] * alpha;
      }
    }
    canvas.width = canvas.height = 1;
    if (!weight) return null;
    var color = hex(sums.map(function (sum) { return sum / weight; }));
    var bg = mix(color, "#080a10", .68), surface = mix(bg, "#ffffff", .14);
    var accent = color;
    for (var step = 1; ratio(accent, bg) < 4.5 || ratio(accent, surface) < 3; step++) {
      accent = mix(color, "#ffffff", step / 20);
    }
    return { bg, accent };
  }
  function sampleWallpaper(poster) {
    if (poster === sampledPoster) return;
    sampledPoster = poster;
    palette = null;
    if (!poster) return;
    var image = new Image();
    image.onload = function sample() {
      if (poster !== sampledPoster) return;
      try { palette = imagePalette(image); } catch (e) { palette = null; }
      if (!palette && image.onload) {
        image.onload = null;
        requestAnimationFrame(sample);
        return;
      }
      apply();
    };
    image.onerror = function () { if (poster === sampledPoster) sampledPoster = null; };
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
    root.setAttribute("data-motion", st.reduce ? "reduce" : "auto");
    root.setAttribute("data-glass", st.glass);
    root.style.setProperty("--glass-opacity", 100 - st.transparency + "%");
    var tinted = st.glass === "tinted";
    // Resolve the tint directly for WebKit versions without reliable color-mix support.
    root.style.setProperty("--glass-tint", "rgba(" + rgb(st.tint).join(",") + ",0.86)");
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-scheme", appliedScheme = scheme);
    if (shortcut) shortcut.setAttribute("aria-pressed", scheme === "extreme");
    var meta = document.querySelector && document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", imageLook ? imageLook.bg : scheme === "extreme" ? "#2a0505" : theme === "light" ? "#ffffff" : "#000000");
    var s = root.style;
    if (scheme === "custom" || imageLook || tinted) {
      var accent = tinted ? st.tint : imageLook ? imageLook.accent : st.accent;
      s.setProperty("--accent", accent);
      s.setProperty("--on-accent", ratio(accent, "#ffffff") >= ratio(accent, "#000000") ? "#ffffff" : "#000000");
      s.setProperty("--edge", ratio(accent, imageLook ? imageLook.bg : theme === "light" ? "#ffffff" : "#000000") < 3 ? "var(--fg)" : "transparent");
    } else {
      ["--accent", "--on-accent", "--edge"].forEach(function (k) { s.removeProperty(k); });
    }
    s.setProperty("--font-family", FONT_STACKS[st.fontFamily] || FONT_STACKS.system);
    s.setProperty("--font-size", String(st.fontSize));
    applyBackground(s, imageLook);
  }

  function applyBackground(s, imageLook) {
    COLOR_VARS.forEach(function (k) { s.removeProperty(k); });
    s.removeProperty("color-scheme");
    s.removeProperty("--bg-image"); s.removeProperty("--bg-fit"); s.removeProperty("--bg-blur");
    root.setAttribute("data-bg", "scheme");
    if (imageLook) {
      paintColors(s, imageLook.bg);
      s.setProperty("--veil", "rgba(" + rgb(imageLook.bg).join(",") + ",.76)");
    } else s.removeProperty("--veil");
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
    s.setProperty("--surface", mix(bg, fg, .14));
    s.setProperty("--border", mix(bg, fg, .28));
    s.setProperty("--muted", mix(fg, bg, .22));
    s.setProperty("color-scheme", dark ? "dark" : "light");
  }

  function get() {
    return {
      reduce: st.reduce, glass: st.glass, transparency: st.transparency, tint: st.tint,
      theme: st.theme, compress: st.compress, scheme: st.scheme, accent: st.accent,
      fontFamily: st.fontFamily, fontSize: st.fontSize,
      bgType: st.bgType, bgColor: st.bgColor, bgImage: st.bgImage, bgFit: st.bgFit, bgBlur: st.bgBlur
    };
  }

  function force(scheme) {
    var next = scheme === "extreme" ? "extreme" : null;
    if (forced !== next) ignoreForced = false;
    forced = next;
    apply();
  }
  function set(p) {
    var ok = true, wasExtreme = st.scheme === "extreme";
    if (typeof p.compress === "boolean" && st.compress !== p.compress) {
      st.compress = p.compress;
      save("theme-compress", st.compress ? "1" : "0");
      sampledPoster = null;
    }
    if (typeof p.reduce === "boolean") { st.reduce = p.reduce; save("reduce-motion", p.reduce ? "1" : "0"); }
    if (["default","clear","tinted"].includes(p.glass)) save("glass", st.glass = p.glass);
    if (Number.isInteger(p.transparency)) save("glass-transparency", st.transparency = Math.max(1, Math.min(99, p.transparency)));
    if (HEX.test(p.tint)) save("glass-tint", st.tint = p.tint);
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
    return { ok };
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
      shortcut.setAttribute("aria-keyshortcuts", "Control+e Meta+e");
      document.addEventListener("keydown", function (event) {
        if (event.defaultPrevented || event.altKey || event.shiftKey || event.isComposing || document.querySelector("dialog[open]")) return;
        var key = event.key.toLowerCase(), target = event.target;
        if (event.ctrlKey || event.metaKey) {
          if (/^[biu]$/.test(key) && target.matches("input") && target.closest(".frow")) {
            var button = target.closest(".frow").querySelector(".fmt." + key);
            if (!button) return;
            event.preventDefault();
            if (!event.repeat) button.click();
            return;
          }
          if (key !== "e") return;
        } else if (key !== "e" || !document.querySelector("[data-guest-theme]") ||
          target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
        event.preventDefault();
        if (!event.repeat) toggleExtreme();
      });
    }
  });
  function reduced() {
    return st.reduce || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  return { get, set, reduced, force, apply, setWallpaperPoster,
    subscribe: function (f) { subs.push(f); }, MAX_IMAGE };
})();