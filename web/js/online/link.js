var Link = (function () {
  "use strict";

  function hostOk(h) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{4,5})$/.exec(String(h || ""));
    if (!m || m[5][0] === "0") return false;
    var parts = m.slice(1, 5), o = parts.map(Number), port = Number(m[5]);
    if (parts.some(function (s) { return s.length > 1 && s.charAt(0) === "0"; })) return false;
    if (o.some(function (n) { return n > 255; }) || port < 1024 || port > 65535) return false;
    return o[0] === 10 || (o[0] === 100 && o[1] >= 64 && o[1] <= 127) || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168) || (o[0] === 169 && o[1] === 254);
  }

  function signaling(text) {
    if (typeof text !== "string" || !text.trim() || text.length > 240) return "";
    try {
      var url = new URL(text.trim());
      var local = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      var tailnet = url.protocol === "wss:" && !url.port && url.hostname.endsWith(".ts.net");
      var endpoint = url.href.replace(/\/+$/, "");
      if (!(url.protocol === "https:" || local || tailnet) || url.username || url.password || /[?#]/.test(endpoint) || endpoint.length > 240) return "";
      return endpoint;
    } catch (err) { return ""; }
  }

  function internet(params) {
    if (params.getAll("room").length !== 1 || params.getAll("server").length !== 1) return null;
    var room = params.get("room"), server = signaling(params.get("server"));
    return /^[a-f0-9]{32}$/.test(room || "") && server && !params.has("h") ? { room, server } : null;
  }

  function parse(text) {
    text = String(text || "").trim();
    var m = /^(?:http:\/\/)?([0-9.]+:[0-9]+)\/(join\.html|quiz-join\.html)#([A-Za-z0-9_-]{43})$/i.exec(text);
    if (m && hostOk(m[1])) {
      var page = m[2].toLowerCase(), link = { host: m[1], key: m[3], url: "http://" + m[1] + "/" + page + "#" + m[3] };
      if (page === "quiz-join.html") link.page = page;
      return link;
    }
    try {
      var url = new URL(text), room = internet(url.searchParams);
      var page = url.pathname.split("/").pop(), hash = url.hash.slice(1);
      var secure = url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (secure && !url.username && !url.password && room && ["join.html", "quiz-join.html"].includes(page) && /^[A-Za-z0-9_-]{43}$/.test(hash)) {
        return Object.assign(room, { page, key: hash, url: url.href });
      }
    } catch (err) {}
    return null;
  }

  function appUrl(link) {
    var page = link.page || "join.html";
    var query = new URLSearchParams(link.room ? { room: link.room, server: link.server } : { h: link.host });
    return page + "?" + query + "#" + link.key;
  }

  function locationInfo(location, native) {
    var params = new URLSearchParams(location.search);
    if (params.has("room") || params.has("server")) return internet(params);
    var host = params.get("h");
    if (host !== null) return native && params.getAll("h").length === 1 && hostOk(host) ? { host } : null;
    return location.protocol === "http:" && hostOk(location.host) ? { host: null } : null;
  }

  return { hostOk, parse, appUrl, signaling, locationInfo };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Link;