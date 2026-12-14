var PGMode = (function () {
  var subs = [];
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var save = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var st = { mode:read("mode") === "extreme" ? "extreme" : "default", infinite:read("infinite") === "1" };

  function get() { return { mode:st.mode, extreme:st.mode === "extreme", infinite:st.infinite }; }

  function remembered() {
    try {
      var o = JSON.parse(read("look-before") || "null");
      if (o && ["light", "dark", "image"].includes(o.theme) && ["playgloss", "oled", "yaru", "custom", "extreme"].includes(o.scheme)) return o;
    } catch (e) {}
    return { theme:"dark", scheme:"playgloss" };
  }
  function syncLook(entering) {
    if (typeof PGTheme === "undefined") return;
    var look = PGTheme.get(), owned = read("mode-theme-owned") === "1";
    if (entering) {
      if (look.scheme !== "extreme" || look.theme === "image") {
        save("look-before", JSON.stringify({ theme:look.theme, scheme:look.scheme }));
        save("mode-theme-owned", "1");
        PGTheme.set({ scheme:"extreme" });
      } else {
        save("mode-theme-owned", "0");
      }
    } else {
      if (owned && look.scheme === "extreme" && look.theme === "dark") {
        var b = remembered();
        PGTheme.set({ scheme:b.scheme, theme:b.theme });
      }
      save("mode-theme-owned", "0");
    }
  }

  function set(p) {
    var was = st.mode;
    if (p.mode) st.mode = p.mode === "extreme" ? "extreme" : "default";
    if (typeof p.infinite === "boolean") st.infinite = p.infinite;
    save("mode", st.mode); save("infinite", st.infinite ? "1" : "0");
    if (st.mode !== was) syncLook(st.mode === "extreme");
    subs.forEach(function (f) { f(get()); });
  }
  return { get, set, subscribe:function (f) { subs.push(f); } };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGMode;
