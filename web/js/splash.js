// Installed app startup preference. Kept on this device. MIT License (see LICENSE).
var PGSplash = (function () {
  "use strict";
  var app = !!window.__TAURI__;
  var key = "startup-splash";

  function enabled() {
    if (!app) return false;
    try { return localStorage.getItem(key) !== "off"; } catch (e) { return true; }
  }

  function setEnabled(on) {
    if (app) {
      try { localStorage.setItem(key, on ? "on" : "off"); } catch (e) {}
    }
  }

  var splash = document.getElementById("startup-splash");
  if (splash) {
    var windowReady = typeof PGWindow !== "undefined" && PGWindow && PGWindow.startup();
    var openHome = function () {
      Promise.resolve(windowReady).then(function () { window.location.replace("index.html"); });
    };
    if (enabled()) {
      if (PGTheme.get().scheme === "extreme") {
        document.documentElement.dataset.startupColor = "extreme";
        document.getElementById("startup-color").hidden = false;
      }
      if (PGAppIcon.get().style !== "default") {
        PGAppIcon.preview(document.getElementById("startup-icon")).catch(function () {});
      }
      splash.hidden = false;
      PGAudio.startup();
      window.setTimeout(openHome, 750);
    } else openHome();
  }

  return { enabled: enabled, setEnabled: setEnabled };
})();
