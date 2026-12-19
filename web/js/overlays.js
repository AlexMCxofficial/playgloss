var Overlays = (function () {
  "use strict";
  var $ = function (i) { return document.getElementById(i); };
  var h = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  var fmt = PGPower.format;
  var pl = function (n, w) { return fmt(n) + " " + w + (n === 1 ? "" : "s"); };
  var PU = PGPower.armed.map(function (id) { return [id, PGPower.label(id)]; });

  function powerUp(g, lv) {
    return new Promise(function (resolve) {
      var p = g.players[g.turn], i = p.inv;
      $("pu-title").textContent = p.name + ": " + lv.name;
      $("pu-info").textContent = pl(lv.points, "point") + ", " + lv.time + " seconds. Use a power-up before you see the word?";
      var box = $("pu-btns");
      var paint = function () {
        box.textContent = "";
        PU.forEach(function (b) {
          if (!i[b[0]]) return;
          var e = h("button", "small", b[1] + " (" + i[b[0]] + ")");
          PGPower.tint(e, b[0], g.power);
          e.setAttribute("aria-pressed", p.armed === b[0]);
          e.onclick = function () { Game.arm(g, b[0]); paint(); };
          box.appendChild(e);
        });
      };
      paint();
      $("pu").hidden = false; $("pu-go").focus();
      $("pu-go").onclick = function () { $("pu").hidden = true; resolve(p.armed); };
    });
  }

  function pick(lv, extreme, g) {
    var adv = g && g.custom && g.custom.adv;
    if (adv && adv.questions === "custom" && typeof PGAdvanced !== "undefined") {
      var own = PGAdvanced.questions();
      if (own.length) return pickOwn(own);
    }
    var bank = adv && adv.questions && adv.questions !== "custom" ? subjectWords(adv.questions) : Words;
    var n = bank.count(lv.id, extreme), u = used[lv.id] || (used[lv.id] = []), seen = {}, pool = [], k;
    u.forEach(function (x) { seen[x] = 1; });
    for (k = 0; k < n; k++) if (!seen[bank.word(lv.id, extreme, k)]) pool.push(k);
    if (!pool.length) { u.length = 0; for (k = 0; k < n; k++) pool.push(k); }
    var w = bank.get(lv.id, extreme, pool[Math.floor(Math.random() * pool.length)]); u.push(w.word);
    return build(w.word, w.meaning, w.wrong);
  }
  function pickOwn(list) {
    var u = used.own || (used.own = []), pool = [], k;
    for (k = 0; k < list.length; k++) if (u.indexOf(k) < 0) pool.push(k);
    if (!pool.length) { u.length = 0; for (k = 0; k < list.length; k++) pool.push(k); }
    var i = pool[Math.floor(Math.random() * pool.length)], q = list[i];
    u.push(i);
    return build(q.word, q.meaning, q.wrong.slice(0, q.choices - 1));
  }
  function build(word, meaning, wrong) {
    var opts = shuffle([meaning].concat(wrong).map(function (t, k) { return { t, ok: k === 0 }; }));
    return { word, opts, right: opts.findIndex(function (o) { return o.ok; }) };
  }

  function question(g, lv, pre) {
    return new Promise(function (resolve) {
      var q = pre || pick(lv, g.extreme, g), w = { word: q.word }, opts = q.opts;
      var boost = g.players[g.turn].armed, finished = false;
      var secs = lv.time;
      $("q-level").textContent = lv.name + ", " + pl(lv.points, "point") + (boost ? ", " + (boost === "shield" ? "Shield" : boost.replace("x", "") + "x") + " active" : "");
      $("q-word").textContent = w.word;
      var box = $("q-opts"); box.textContent = "";
      opts.forEach(function (o, k) { var b = h("button", "opt", o.t); b.onclick = function () { done(k); }; box.appendChild(b); });
      $("q-next").hidden = true; $("q").hidden = false;
      var end = Date.now() + secs * 1000;
      var tm = setInterval(function () {
        var left = Math.max(0, end - Date.now());
        $("bar").style.width = (left / (secs * 1000) * 100) + "%";
        $("secs").textContent = Math.ceil(left / 1000) + "s";
        if (!left) done(null);
      }, 100);
      function done(k) {
        if (finished) return; finished = true;
        clearInterval(tm);
        var kids = box.children;
        for (var j = 0; j < kids.length; j++) { kids[j].disabled = true; if (opts[j].ok) kids[j].classList.add("right"); else if (j === k) kids[j].classList.add("wrong"); }
        var ok = k !== null && opts[k].ok, pts = Game.answer(g, lv, ok, k !== null);
        resolve({ ok, pts, k, word: w.word, right: opts.findIndex(function (o) { return o.ok; }) });
      }
    });
  }

  function egg(odds, cb) {
    $("egg-content").replaceChildren(PGEgg.render(odds || Wheel.eggOdds(), "egg-title"));
    $("egg").hidden = false; $("egg-ok").focus();
    $("egg-ok").onclick = cb;
  }

  function hideEgg() {
    $("egg").hidden = true;
    $("egg-content").replaceChildren();
  }

  var askQueue = Promise.resolve();
  function ask(text, btns, preview) {
    var p = askQueue.then(function () {
      return new Promise(function (res) {
        var d = $("dlg"), box = $("dlg-btns"); $("dlg-text").textContent = text; box.textContent = "";
        $("dlg-preview").replaceChildren();
        if (preview) $("dlg-preview").appendChild(preview);
        d.oncancel = function (e) { e.preventDefault(); };
        btns.forEach(function (b, k) { var e = h("button", "small", b); e.onclick = function () { $("dlg-preview").replaceChildren(); d.close(); res(k); }; box.appendChild(e); });
        d.showModal();
      });
    });
    askQueue = p.catch(function () {});
    return p;
  }
  function cancelAsk() { askQueue = Promise.resolve(); $("dlg-preview").replaceChildren(); var d = $("dlg"); if (d.open) d.close(); }

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var used = {};

  return { powerUp, pick, question, egg, hideEgg,
    ask, cancelAsk, shuffle, PU, used };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Overlays;
