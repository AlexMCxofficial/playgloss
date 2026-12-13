// Installed app window controls and external link handling.
var PGWindow = (function () {
  var T = window.__TAURI__;
  if (!T) return;

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.origin === location.origin || !/^https?:$/.test(a.protocol)) return;
    e.preventDefault();
    var p = T.opener && T.opener.openUrl ? T.opener.openUrl(a.href) : T.core.invoke("plugin:opener|open_url", { url: a.href });
    Promise.resolve(p).catch(function () {});
  });

  if (T.window && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    var appWindow = T.window.getCurrentWindow();
    var key = "playgloss-window-mode", switching = false;
    function preference() {
      try { return localStorage.getItem(key) === "fullscreen" ? "fullscreen" : "windowed"; }
      catch (err) { return "windowed"; }
    }
    async function fitWindow() {
      var monitor = await T.window.currentMonitor() || await T.window.primaryMonitor();
      if (!monitor) return;
      var area = monitor.workArea && monitor.workArea.size.width && monitor.workArea.size.height ? monitor.workArea : monitor;
      var scale = monitor.scaleFactor;
      var outer = await appWindow.outerSize(), inner = await appWindow.innerSize();
      var margin = Math.round(16 * scale);
      var frameWidth = Math.max(0, outer.width - inner.width);
      // Some compositors omit the title bar from the reported outer size.
      var frameHeight = Math.max(Math.round(32 * scale), outer.height - inner.height);
      var verticalMargin = margin;
      if (/Linux/i.test(navigator.userAgent) && monitor.size && area.size.height === monitor.size.height) {
        // GTK can report the whole display when the compositor doesn't expose panel insets.
        verticalMargin = Math.max(margin, Math.round(Math.min(48 * scale, area.size.height / 16)));
      }
      var maxWidth = area.size.width - frameWidth - 2 * margin;
      var maxHeight = area.size.height - frameHeight - 2 * verticalMargin;
      // Keep the desktop's initial size and placement whenever they fit.
      // Growing from that position can clip the far edge if a move is ignored.
      var width = Math.min(inner.width, maxWidth);
      var height = Math.min(inner.height, maxHeight);
      if (width < 1 || height < 1) return;
      if (width !== inner.width || height !== inner.height) {
        await appWindow.setSize(new T.window.PhysicalSize(width, height));
      }
      var pos = await appWindow.outerPosition();
      if (pos.x >= area.position.x && pos.y >= area.position.y &&
          pos.x + width + frameWidth <= area.position.x + area.size.width &&
          pos.y + height + frameHeight <= area.position.y + area.size.height) return;
      var freeX = maxWidth - width, freeY = maxHeight - height;
      var left = area.position.x + margin, top = area.position.y + verticalMargin;
      var x = Math.max(left, Math.min(pos.x, left + freeX));
      var y = Math.max(top, Math.min(pos.y, top + freeY));
      if (x !== pos.x || y !== pos.y) await appWindow.setPosition(new T.window.PhysicalPosition(x, y));
    }
    async function waitForWindow(check, wanted) {
      // Native fullscreen and maximize transitions can finish after Tauri returns.
      for (var attempt = 0; attempt < 20; attempt++) {
        if (await check.call(appWindow) === wanted) return;
        await new Promise(function (resolve) { setTimeout(resolve, 50); });
      }
      throw new Error("The window manager did not apply the requested mode.");
    }
    async function change(mode, remember) {
      if (switching) return;
      switching = true;
      try {
        var fullscreen = await appWindow.isFullscreen();
        var next = mode ? mode === "fullscreen" : !fullscreen;
        if (fullscreen !== next) {
          await appWindow.setFullscreen(next);
          await waitForWindow(appWindow.isFullscreen, next);
        }
        if (!next) {
          var maximized = await appWindow.isMaximized();
          if (mode && maximized) {
            await appWindow.unmaximize();
            await waitForWindow(appWindow.isMaximized, false);
            maximized = false;
          }
          try { if (!maximized) await fitWindow(); }
          catch (err) { console.debug("Window placement is managed by the desktop.", err); }
        }
        if (remember) localStorage.setItem(key, mode);
      } catch (err) {
        console.warn("Could not change the window mode", err);
        var status = remember && document.getElementById("window-mode-status");
        if (status) status.textContent = "Could not apply or save the window mode.";
      } finally {
        switching = false;
      }
    }
    document.addEventListener("keydown", async function (e) {
      if (e.key !== "F11" || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (!e.repeat) await change();
    });
    document.addEventListener("DOMContentLoaded", function () {
      var row = document.getElementById("window-mode-row");
      if (!row) return;
      var buttons = row.querySelectorAll("[data-window-mode]");
      var status = document.getElementById("window-mode-status");
      function paint() {
        buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.windowMode === preference()); });
      }
      buttons.forEach(function (b) {
        b.addEventListener("click", async function () {
          if (switching) return;
          status.textContent = "";
          buttons.forEach(function (button) { button.disabled = true; });
          await change(b.dataset.windowMode, true);
          buttons.forEach(function (button) { button.disabled = false; });
          paint();
        });
      });
      paint();
      row.hidden = false;
    });
    return { startup: function () { return change(preference()); } };
  }
})();

// The icon preference also changes the browser tab and the artwork in the installed app's splash.
var PGAppIcon = (function () {
  var key = "playgloss-app-icon";
  var native = window.__TAURI__;
  var desktop = native && native.window && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  var mac = desktop && /Mac/i.test(navigator.userAgent);
  var source = desktop ? "icons/desktop-icon.png" : "icons/icon-192.png";
  var original, rendered, renderKey, updates = Promise.resolve();

  function get() {
    var saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch (err) {}
    saved = saved || {};
    return {
      style: ["clear", "tinted"].includes(saved.style) ? saved.style : "default",
      translucency: Number.isInteger(saved.translucency) ? Math.min(99, Math.max(1, saved.translucency)) : 35,
      color: /^#[a-f0-9]{6}$/i.test(saved.color) ? saved.color : "#64b5f6"
    };
  }

  function render(icon) {
    var nextKey = JSON.stringify(icon);
    if (renderKey === nextKey) return rendered;
    if (!original) {
      original = new Promise(function (resolve, reject) {
        var image = new Image();
        image.onload = function () { resolve(image); };
        image.onerror = reject;
        image.src = source;
      });
    }
    renderKey = nextKey;
    rendered = original.then(function (image) {
      var canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      var context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, 0, 0);
      var pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      var color = [1, 3, 5].map(function (offset) { return parseInt(icon.color.slice(offset, offset + 2), 16); });
      for (var i = 0; i < pixels.data.length; i += 4) {
        if (icon.style === "clear") {
          pixels.data[i + 3] *= (100 - icon.translucency) / 100;
        } else {
          var light = (pixels.data[i] * .2126 + pixels.data[i + 1] * .7152 + pixels.data[i + 2] * .0722) / 255;
          for (var channel = 0; channel < 3; channel++) {
            // Dark outlines and the light lettering stay distinct at every tint.
            var value = color[channel];
            pixels.data[i + channel] = light < .68 ? value * light / .68 : value + (255 - value) * (light - .68) / .32;
          }
        }
      }
      context.putImageData(pixels, 0, 0);
      return { pixels: pixels, url: canvas.toDataURL("image/png") };
    });
    return rendered;
  }

  function preview(img) {
    var icon = get();
    return (icon.style === "default" ? Promise.resolve(source) : render(icon).then(function (result) {
      return result.url;
    })).then(function (url) {
      if (JSON.stringify(icon) === JSON.stringify(get())) img.src = url;
    });
  }

  async function apply(icon, nativeIcon) {
    var artwork = icon.style === "default" ? null : await render(icon);
    var tab = document.querySelector('link[rel="icon"]');
    if (tab) {
      tab.href = artwork ? artwork.url : "logo.svg";
      tab.type = artwork ? "image/png" : "image/svg+xml";
    }
    if (!nativeIcon || !desktop) return;
    if (mac) {
      var bytes = artwork ? Array.from(atob(artwork.url.split(",")[1]), function (byte) {
        return byte.charCodeAt(0);
      }) : null;
      await native.core.invoke("set_dock_icon", { png: bytes });
      return;
    }
    var decoded = artwork ? await native.image.Image.new(new Uint8Array(artwork.pixels.data),
      artwork.pixels.width, artwork.pixels.height) : await native.app.defaultWindowIcon();
    if (!decoded) return;
    try { await native.window.getCurrentWindow().setIcon(decoded); }
    finally { await decoded.close(); }
  }

  function refresh(nativeIcon) {
    var icon = get();
    updates = updates.catch(function () {}).then(function () {
      if (JSON.stringify(icon) === JSON.stringify(get())) return apply(icon, nativeIcon);
    });
    return updates;
  }

  function set(change) {
    localStorage.setItem(key, JSON.stringify(Object.assign(get(), change)));
    return refresh(true);
  }

  window.addEventListener("DOMContentLoaded", function () {
    // Settings reloads after a profile is applied or reset.
    var nativeIcon = !!document.getElementById("startup-splash") || !!document.getElementById("app-icon-preview");
    if (nativeIcon || get().style !== "default") refresh(nativeIcon).catch(function (err) {
      console.warn("Could not update the PlayGloss icon.", err);
    });
  });
  return { get: get, set: set, preview: preview };
})();
