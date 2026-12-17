var PGDocs = (function () {
  "use strict";
  var KEY_SIDE = "docs-side", KEY_OPEN = "docs-sidebar", root = document.documentElement, subs = [];
  var phoneQuery = window.matchMedia("(max-width: 767px)"), wideQuery = window.matchMedia("(min-width: 1024px)");
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var save = function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };

  const key = "playgloss.debug.hidden.reading.challenge";
  function reading() {
    const set = Number(read(key + ".set"));
    return {
      key, unlocked: read(key) !== null, enabled: read("advanced-mode") === "1" && read(key) === "1",
      set: Number.isInteger(set) && set >= 1 && set <= 10 ? set : 0,
      shuffle: (id, field) => read(key + "." + id + "." + field) !== "0"
    };
  }

  var fields = ["chapter","page","description"];
  function show(key) { return read("docs-search-" + key) !== "off"; }
  function setShow(key, on) { save("docs-search-" + key, on ? "on" : "off"); changed(); }
  function side() { return read(KEY_SIDE) === "right" ? "right" : "left"; }
  function shownSide() { return phoneQuery.matches ? "left" : side(); }
  function open() { return read(KEY_OPEN) !== "closed"; }
  function isPhone() { return phoneQuery.matches; }
  function isWide() { return wideQuery.matches; }

  function apply() {
    root.setAttribute("data-docs-side", shownSide());
    root.setAttribute("data-docs-sidebar", open() ? "open" : "closed");
  }
  function changed() { apply(); subs.forEach(function (f) { f(); }); }

  function setSide(v) { save(KEY_SIDE, v === "right" ? "right" : "left"); changed(); }
  function setOpen(on) { save(KEY_OPEN, on ? "open" : "closed"); changed(); }

  function listen(query) {
    if (query.addEventListener) query.addEventListener("change", changed);
    else if (query.addListener) query.addListener(changed);
  }
  listen(phoneQuery); listen(wideQuery);
  window.addEventListener("storage", function (e) { if (e.key === KEY_SIDE || e.key === KEY_OPEN || !e.key || e.key.startsWith("docs-search-")) changed(); });

  apply();
  return {
    reading, fields, show, setShow, side, shownSide, open, isPhone, isWide,
    setSide, setOpen,
    subscribe: function (f) { subs.push(f); }
  };
})();
