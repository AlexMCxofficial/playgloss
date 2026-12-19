// When you change any file in web/, change the number in CACHE so devices fetch the new version.
var CACHE = "playgloss-v59";
var FILES = [
  "./", "startup.html", "marketplace.html", "index.html", "play.html", "join.html", "quiz-host.html", "quiz-join.html", "docs.html", "settings.html", "manifest.json", "logo.svg",
  "css/style.css",
  "js/theme.js", "js/splash.js", "js/media.js", "js/wallpaper.js", "js/mkv.js", "js/config.js", "js/market-presets.js", "js/marketplace.js", "js/app.js", "js/pwa.js", "js/view.js", "js/ui.js", "js/words.js", "js/subjects.js", "js/vendor/jsqr.min.js", "js/online/chat.js", "js/modes.js", "js/color.js", "js/settings.js", "js/docs.js", "js/reading.js", "js/docsprefs.js",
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
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(file => new Request(file, { cache: "reload" }))); }).then(function () { return self.skipWaiting(); }));
});

// Isolate multiple PlayGloss installations on one origin. Older builds used
// an unscoped name, so remove those only when they contain this installation.
var scope = self.registration.scope;
CACHE += ":" + scope;
var assets = new Set(FILES.map(file => new URL(file, scope).href));

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.map(async key => {
    if (key === CACHE || !/^playgloss-v\d+(:|$)/.test(key)) return;
    if (key.includes(":") ? key.slice(key.indexOf(":") + 1) === scope
        : await caches.match(new URL("play.html", scope).href, { cacheName: key })) {
      await caches.delete(key);
    }
  }))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || req.cache === "no-store" || req.headers.has("range")) return;
  var url = new URL(req.url);
  url.search = url.hash = "";
  var path = url.href, navigation = req.mode === "navigate";
  // Some static hosts redirect /play.html to /play.
  if (navigation && !assets.has(path)) path += ".html";
  if (!assets.has(path)) return;
  e.respondWith((async function () {
    // Only the install list is cached. Never persist invites or arbitrary URLs.
    var hit = await caches.match(path, { cacheName: CACHE }).catch(() => null);
    if (!hit || (path !== url.href && hit.url !== url.href)) return fetch(req);
    if (!navigation) return hit;
    try {
      var response = await fetch(req);
      if (response.ok) return response;
    } catch {}
    if (!hit.redirected) return hit;
    if (new URL(hit.url).origin !== url.origin) return Response.error();
    return new Response(hit.body, { status: hit.status, headers: hit.headers });
  })());
});
