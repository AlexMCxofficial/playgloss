// Installed app window controls and external link handling.
(function () {
  var T = window.__TAURI__;
  if (!T) return;

  if (T.window && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    var appWindow = T.window.getCurrentWindow();
    var switching = false;
    document.addEventListener("keydown", async function (e) {
      if (e.key !== "F11" || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (e.repeat || switching) return;
      switching = true;
      try {
        var fullscreen = await appWindow.isFullscreen();
        await appWindow.setFullscreen(!fullscreen);
      } catch (err) {
        console.warn("Could not toggle fullscreen", err);
      } finally {
        switching = false;
      }
    });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.origin === location.origin || !/^https?:$/.test(a.protocol)) return;
    e.preventDefault();
    var p = T.opener && T.opener.openUrl ? T.opener.openUrl(a.href) : T.core.invoke("plugin:opener|open_url", { url: a.href });
    Promise.resolve(p).catch(function () {});
  });
})();
