// PlayGloss service worker. MIT License (see LICENSE).
// Keeps a copy of the game on the device so it works offline.
// When you change any file in web/, change the number in CACHE so devices fetch the new version.
var CACHE = "playgloss-v47";
var FILES = [
  "./", "startup.html", "marketplace.html", "index.html", "play.html", "join.html", "quiz-host.html", "quiz-join.html", "docs.html", "settings.html", "manifest.json", "logo.svg",
  "css/style.css",
  "js/theme.js", "js/splash.js", "js/media.js", "js/wallpaper.js", "js/mkv.js", "js/config.js", "js/market-presets.js", "js/marketplace.js", "js/app.js", "js/pwa.js", "js/view.js", "js/ui.js", "js/words.js", "js/modes.js", "js/color.js", "js/settings.js", "js/docs.js", "js/docsprefs.js",
  "js/profile.js", "js/name-style.js", "js/egg.js", "js/overlays.js", "js/join.js", "js/advanced.js", "js/transfer.js", "js/audio.js",
  "js/table.js", "js/opendocument.js", "js/name-filter-files.js",
  "js/core/power.js", "js/core/wheel.js", "js/core/game.js", "js/core/filter.js",
  "js/online/proto.js", "js/online/session.js", "js/online/host.js", "js/online/host-transport.js", "js/online/guest.js", "js/online/link.js", "js/online/rtc.js",
  "js/probabilities.js", "js/online/room-controls.js", "js/online/quiz-loot.js", "js/online/quiz-paced.js", "js/online/quiz.js", "js/online/quiz-setup.js", "js/online/quiz-room.js", "js/online/quiz-host.js",
  "js/online/quiz-view.js", "js/online/quiz-join.js", "js/online/quiz-flight.js", "js/online/transport.js", "js/online/lean-qr.js",
  "js/vendor/mediabunny.min.mjs", "js/vendor/omggif.js", "js/vendor/nacl-fast.min.js", "js/vendor/pako_inflate.min.js",
  "audio/ui_click.wav", "audio/wheel_spin.wav", "audio/wheel_tick.wav", "audio/splash_screen.wav", "audio/round_result.wav",
  "audio/question_open.wav", "audio/answer_correct.wav", "audio/answer_incorrect.wav", "audio/reward.wav", "audio/game_end.wav",
  "fonts/fira-code-latin-wght-normal.woff2", "fonts/jetbrains-mono-latin-wght-normal.woff2",
  "fonts/lato-latin-400-normal.woff2", "fonts/lato-latin-700-normal.woff2", "fonts/lato-latin-900-normal.woff2",
  "img/heart.png", "img/quiz-chest.webp", "img/quiz-chest-open.webp", "img/quiz-fish.webp",
  "img/quiz-ripples.webp", "img/fish/sprat.webp", "img/fish/sunfin.webp", "img/fish/perch.webp",
  "img/fish/ray.webp", "img/fish/koi.webp", "img/fish/grouper.webp", "img/fish/frenzy.webp",
  "img/fish/jelly.webp", "img/fish/coelacanth.webp",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

async function offlineNavigation(request, hit) {
  var url = new URL(request.url);
  if (!hit && !url.pathname.endsWith("/") && !url.pathname.endsWith(".html")) {
    var html = await caches.match(url.origin + url.pathname + ".html", { ignoreSearch: true });
    if (html && html.redirected && html.url === url.origin + url.pathname) hit = html;
  }
  if (!hit || !hit.redirected) return hit;
  if (new URL(hit.url).origin !== url.origin) return;

  // A navigation cannot use a response whose fetch already followed a redirect.
  return new Response(hit.body, { status: hit.status, headers: hit.headers });
}

// Show the saved copy at once unless the browser needs to follow a page redirect.
self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || req.cache === "no-store" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return req.mode === "navigate" ? offlineNavigation(req, hit) : hit;
    });
    if (req.mode === "navigate" && hit && hit.redirected) return net;
    return hit || net;
  }));
});
