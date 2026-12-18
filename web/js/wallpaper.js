var PGWallpaper = (function () {
  "use strict";
  var key = "playgloss-wallpaper", current, cleanup, displayed, still;
  var ready;
  function activeId() {
    try { return localStorage.getItem(key); } catch (err) { return null; }
  }
  function read(id) { return PGMedia.validId(id) ? PGMedia.data("wallpaper/" + id) : Promise.resolve(); }
  async function store(value) {
    var id = PGMedia.id();
    await PGMedia.data("wallpaper/" + id, value);
    try { localStorage.setItem(key, id); }
    catch (err) {
      await PGMedia.data("wallpaper/" + id, null).catch(function () {});
      throw err;
    }
    current = value;
    return id;
  }
  async function reference() {
    await ready;
    var id = activeId(), theme = PGTheme.get();
    if (id || !theme.bgImage) return id;
    var value = { poster: theme.bgImage };
    var saved = await store(value);
    localStorage.removeItem("bg-image");
    refresh();
    return saved;
  }
  async function set(value) {
    await ready;
    await store(value);
    PGTheme.setWallpaperPoster(value.poster);
    PGTheme.set({ bgType: "image", bgImage: null });
    localStorage.removeItem("bg-image");
  }
  async function clear() {
    await ready;
    current = null; localStorage.removeItem(key);
    PGTheme.set({ bgImage: null, bgType: "scheme" });
    PGTheme.setWallpaperPoster(null);
  }
  function paint() {
    var theme = PGTheme.get(), root = document.documentElement, body = document.body;
    var next = theme.bgType === "image" && body ? current : null;
    if (displayed === next && still === PGTheme.reduced()) return;
    still = PGTheme.reduced();
    displayed = next;
    if (cleanup) { cleanup(); cleanup = null; }
    root.removeAttribute("data-live-wallpaper");
    if (!next) return;
    var wallpaper = document.createElement("div");
    wallpaper.className = "wallpaper-layer"; wallpaper.setAttribute("aria-hidden", "true");
    wallpaper.style.backgroundImage = 'url("' + current.poster + '")';
    body.prepend(wallpaper); root.setAttribute("data-live-wallpaper", "");
    var stop;
    cleanup = function () { if (stop) stop(); wallpaper.remove(); };
    if (current.clip && !current.clip.type.startsWith("audio/") && !still) {
      var media = document.createElement("div"); wallpaper.append(media);
      stop = PGMedia.mount(media, current.clip, false);
    }
  }
  var refresh = function () { PGTheme.setWallpaperPoster(current && current.poster); paint(); };
  ready = read(activeId()).then(function (value) {
    current = value;
    if (activeId() && !current && !PGTheme.get().bgImage && PGTheme.get().bgType === "image") PGTheme.set({ bgType: "scheme" });
    refresh();
  }).catch(function () {});
  PGTheme.subscribe(paint);
  document.addEventListener("DOMContentLoaded", paint);
  window.addEventListener("pageshow", function (event) {
    if (event.persisted && document.documentElement.dataset.bg === "image") paint();
  });
  return { exists: function (id) { return read(id).then(Boolean); }, reference, set, clear,
    get: function () { return current; }, has: function () { return !!(current || activeId()); }, ready };
})();
