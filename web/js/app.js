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
    async function change(mode, remember) {
      if (switching) return;
      switching = true;
      try {
        var fullscreen = await appWindow.isFullscreen();
        var next = mode ? mode === "fullscreen" : !fullscreen;
        if (fullscreen !== next) await appWindow.setFullscreen(next);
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
          status.textContent = "";
          await change(b.dataset.windowMode, true);
          paint();
        });
      });
      paint();
      row.hidden = false;
    });
    return { startup: function () { if (preference() === "fullscreen") return change("fullscreen"); } };
  }
})();
