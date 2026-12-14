if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !window.__TAURI__) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}
