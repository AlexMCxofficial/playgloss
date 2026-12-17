(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var P = window.PGDocs, article = $("docs-article"), nav = $("docs-nav"), sidebar = $("docs-sidebar");
  var input = $("docs-search-input"), results = $("docs-search-results"), pager = $("docs-pager");
  var toggle = $("docs-sidebar-toggle"), menuBtn = $("docs-menu-btn"), closeBtn = $("docs-close"), backdrop = $("docs-backdrop");
  var groups = [], pages = [], byId = Object.create(null), current = null, drawerOpen = false, pendingTerms = null, expanded = {};
  var SVG_CHEVRON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  const start = $("reading-start"), lesson = $("lesson");
  let unlocked = -1, set;
  start.hidden = !P.reading().enabled;
  if (start.hidden) article.querySelector('[data-group="ReadingGloss"]').remove();
  function sync() {
    if (start.hidden !== !P.reading().enabled) location.reload();
  }
  window.addEventListener("storage", sync);
  window.addEventListener("pageshow", sync);

  Array.prototype.forEach.call(article.querySelectorAll("section[data-doc]"), function (el) {
    var id = el.getAttribute("data-doc"), gid = id.split("/")[0], g = groups.filter(function (x) { return x.id === gid; })[0];
    if (!g) { g = { id: gid, title: el.getAttribute("data-group"), pages: [] }; groups.push(g); }
    var page = { id, title: el.getAttribute("data-title"), group: g, el, index: pages.length,
      text: (el.textContent || "").replace(/\s+/g, " ").trim() };
    g.pages.push(page); pages.push(page); byId[id] = page;
  });
  if (!pages.length) return;

  function buildNav() {
    groups.forEach(function (g) {
      var wrap = document.createElement("div"); wrap.className = "docs-group";
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "docs-group-btn"; btn.id = "dg-" + g.id;
      btn.setAttribute("aria-controls", "dgl-" + g.id);
      btn.innerHTML = "<span></span>" + SVG_CHEVRON;
      btn.firstChild.textContent = g.title;
      var list = document.createElement("ul"); list.className = "docs-pages"; list.id = "dgl-" + g.id;
      g.pages.forEach(function (p) {
        var li = document.createElement("li"), a = document.createElement("a");
        a.href = "#" + p.id; a.textContent = p.title; a.setAttribute("data-page", p.id);
        li.appendChild(a); list.appendChild(li);
      });
      btn.addEventListener("click", function () { expanded[g.id] = !expanded[g.id]; paintGroups(); });
      wrap.appendChild(btn); wrap.appendChild(list); nav.appendChild(wrap);
      g.btn = btn; g.wrap = wrap;
    });
  }
  function paintGroups() {
    groups.forEach(function (g) {
      var on = !!expanded[g.id];
      g.btn.setAttribute("aria-expanded", on);
      g.wrap.classList.toggle("is-open", on);
      g.wrap.classList.toggle("has-current", !!current && current.group === g);
    });
  }

  function clearMarks() {
    Array.prototype.forEach.call(article.querySelectorAll("mark.docs-hit"), function (m) {
      var parent = m.parentNode; parent.replaceChild(document.createTextNode(m.textContent), m); parent.normalize();
    });
  }
  function termRegex(terms) {
    var parts = terms.slice().sort(function (a, b) { return b.length - a.length; }).map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    return new RegExp("(" + parts.join("|") + ")", "gi");
  }
  function markTerms(root, terms) {
    if (!terms || !terms.length) return null;
    var re = termRegex(terms), walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), nodes = [], n, first = null;
    while ((n = walker.nextNode())) { if (n.nodeValue.trim() && !n.parentNode.closest("mark")) nodes.push(n); }
    nodes.forEach(function (node) {
      var text = node.nodeValue; re.lastIndex = 0;
      if (!re.test(text)) return;
      var frag = document.createDocumentFragment(); re.lastIndex = 0;
      text.split(re).forEach(function (part, i) {
        if (i % 2) { var m = document.createElement("mark"); m.className = "docs-hit"; m.textContent = part; frag.appendChild(m); if (!first) first = m; }
        else if (part) frag.appendChild(document.createTextNode(part));
      });
      node.parentNode.replaceChild(frag, node);
    });
    return first;
  }

  function show(id, fromSearch) {
    var page = byId[id] || pages[0];
    if (unlocked >= 0) {
      if (unlocked === pages.length) return;
      if (!byId[id] || page.index > unlocked) page = pages[unlocked];
      if (page.id !== hashId()) history.replaceState(null, "", "#" + page.id);
      nav.querySelectorAll("[data-page]").forEach(a => {
        const p = byId[a.dataset.page];
        if (p.index > unlocked) {
          a.removeAttribute("href");
          a.setAttribute("aria-disabled", "true");
          a.title = "Finish the previous section first";
        } else {
          a.href = "#" + p.id;
          a.removeAttribute("aria-disabled");
          a.title = "";
        }
      });
      renderLesson(page);
    }
    clearMarks();
    pages.forEach(function (p) { p.el.hidden = p !== page; });
    Array.prototype.forEach.call(document.querySelectorAll("[data-page]"), function (a) {
      if (a.getAttribute("data-page") === page.id) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    current = page; expanded[page.group.id] = true; paintGroups();
    $("docs-breadcrumb").textContent = page.group.title + " \u203A " + page.title;
    $("docs-menu-current").textContent = page.title;
    document.title = page.title + " - Documentation - PlayGloss";
    if (unlocked < 0) paintPager();
    var hit = fromSearch ? markTerms(page.el, pendingTerms) : null;
    pendingTerms = null;
    if (hit) hit.scrollIntoView({ block: "center" });
    else window.scrollTo(0, 0);
  }
  function paintPager() {
    pager.textContent = "";
    [[pages[current.index - 1], "Previous", "prev"], [pages[current.index + 1], "Next", "next"]].forEach(function (x) {
      if (!x[0]) return;
      var a = document.createElement("a"); a.className = "docs-pager-" + x[2]; a.href = "#" + x[0].id;
      var s = document.createElement("small"), t = document.createElement("span");
      s.textContent = x[1]; t.textContent = x[0].title; a.appendChild(s); a.appendChild(t); pager.appendChild(a);
    });
    pager.hidden = !pager.children.length;
  }
  function hashId() {
    try { return decodeURIComponent((location.hash || "").slice(1)); } catch (e) { return ""; }
  }
  function fromHash() {
    show(hashId(), pendingTerms !== null);
    if (!P.isWide()) setDrawer(false);
  }

  function terms(q) { return q.toLowerCase().split(/\s+/).filter(Boolean); }
  function find(q) {
    var ts = terms(q), out = [];
    pages.forEach(function (p) {
      var title = p.title.toLowerCase(), group = p.group.title.toLowerCase(), text = p.text.toLowerCase(), score = 0, ok = true;
      ts.forEach(function (t) {
        var inTitle = title.indexOf(t) >= 0, inGroup = group.indexOf(t) >= 0, at = text.indexOf(t);
        if (!inTitle && !inGroup && at < 0) { ok = false; return; }
        score += (inTitle ? 10 : 0) + (inGroup ? 3 : 0) + (at >= 0 ? 1 + Math.min(4, text.split(t).length - 2) : 0);
      });
      if (ok) out.push({ page: p, score });
    });
    out.sort(function (a, b) { return b.score - a.score || a.page.index - b.page.index; });
    return out;
  }
  function snippet(text, ts) {
    var low = text.toLowerCase(), at = -1;
    ts.forEach(function (t) { var i = low.indexOf(t); if (i >= 0 && (at < 0 || i < at)) at = i; });
    if (at < 0) return text.slice(0, 110) + (text.length > 110 ? "\u2026" : "");
    var from = Math.max(0, at - 35), to = Math.min(text.length, at + 95);
    return (from ? "\u2026" : "") + text.slice(from, to) + (to < text.length ? "\u2026" : "");
  }
  function highlight(el, text, ts) {
    var re = termRegex(ts);
    text.split(re).forEach(function (part, i) {
      if (i % 2) { var m = document.createElement("mark"); m.textContent = part; el.appendChild(m); }
      else if (part) el.appendChild(document.createTextNode(part));
    });
  }
  var shown = [];
  function renderResults() {
    var q = input.value.trim(), searching = q.length > 0;
    results.hidden = !searching; nav.hidden = searching;
    results.textContent = "";
    shown = [];
    if (!searching) return;
    var [chapter, page, description] = P.fields.map(P.show);
    if (!chapter && !page && !description) {
      results.textContent = "All search results are hidden. Turn on a search option in Settings → Documentation.";
      return;
    }
    var ts = terms(q), found = find(q), summary = document.createElement("p");
    if (chapter && !page && !description) {
      var seen = new Set();
      found = found.filter(f => !seen.has(f.page.group) && seen.add(f.page.group));
    }
    summary.className = "docs-results-count";
    summary.textContent = found.length ? found.length + (found.length === 1 ? " result" : " results") : "No results for \u201C" + q + "\u201D. Try a shorter or different word.";
    results.appendChild(summary);
    if (!found.length) return;
    var ul = document.createElement("ul");
    found.forEach(function (f) {
      var li = document.createElement("li"), a = document.createElement("a"), t = document.createElement("strong"), g = document.createElement("small"), s = document.createElement("span");
      a.href = "#" + f.page.id; a.className = "docs-result";
      if (page) highlight(t, f.page.title, ts);
      if (chapter) highlight(g, f.page.group.title, ts);
      if (description) {
        var text = f.page.text;
        if (text.startsWith(f.page.title)) text = text.slice(f.page.title.length).trim();
        highlight(s, snippet(text, ts), ts);
      }
      if (chapter) a.appendChild(g);
      if (page) a.appendChild(t);
      if (description) a.appendChild(s);
      if (!page) a.setAttribute("aria-label", f.page.group.title + " · " + f.page.title);
      a.addEventListener("click", function () { pendingTerms = ts; if (location.hash === "#" + f.page.id) { fromHash(); } });
      li.appendChild(a); ul.appendChild(li); shown.push(a);
    });
    results.appendChild(ul);
  }
  input.addEventListener("input", renderResults);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && input.value) { input.value = ""; renderResults(); e.stopPropagation(); }
    else if (e.key === "ArrowDown" && shown.length) { e.preventDefault(); shown[0].focus(); }
    else if (e.key === "Enter" && shown.length) { e.preventDefault(); shown[0].click(); if (location.hash !== shown[0].hash) location.hash = shown[0].hash; }
  });
  results.addEventListener("keydown", function (e) {
    var i = shown.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === "ArrowDown") { e.preventDefault(); if (shown[i + 1]) shown[i + 1].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); (i ? shown[i - 1] : input).focus(); }
  });

  function layout() {
    var wide = P.isWide();
    if (wide) drawerOpen = false;
    var open = wide ? P.open() : drawerOpen;
    sidebar.classList.toggle("is-open", open);
    backdrop.hidden = wide || !drawerOpen;
    toggle.setAttribute("aria-expanded", open);
    toggle.setAttribute("aria-label", (open ? "Hide" : "Show") + " documentation navigation");
    menuBtn.setAttribute("aria-expanded", drawerOpen);
    if (wide) { document.body.classList.remove("docs-lock"); }
    else document.body.classList.toggle("docs-lock", drawerOpen);
  }
  function setDrawer(on, restoreFocus) {
    drawerOpen = on; layout();
    if (on) closeBtn.focus();
    else if (restoreFocus) menuBtn.focus();
  }
  toggle.addEventListener("click", function () { P.setOpen(!P.open()); });
  menuBtn.addEventListener("click", function () { setDrawer(!drawerOpen); });
  closeBtn.addEventListener("click", function () { setDrawer(false, true); });
  backdrop.addEventListener("click", function () { setDrawer(false, true); });
  P.subscribe(layout);
  P.subscribe(renderResults);
  sidebar.addEventListener("click", function (e) { if (e.target.closest("a[href]") && !P.isWide()) setDrawer(false); });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && drawerOpen) { setDrawer(false, true); return; }
    if (e.key === "Tab" && drawerOpen) {
      var f = Array.prototype.filter.call(sidebar.querySelectorAll("a[href],button,input"), function (x) { return !x.closest("[hidden]") && !x.disabled; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if (unlocked < 0 && e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "")) {
      e.preventDefault();
      if (P.isWide()) { if (!P.open()) P.setOpen(true); } else setDrawer(true);
      input.focus();
    }
  });

  start.onclick = () => {
    if (unlocked >= 0) {
      if (unlocked === pages.length || confirm("Leave ReadingGloss and lose this run?")) location.reload();
      return;
    }
    const r = P.reading();
    if (!r.enabled) return;
    set = r.set || 1 + Math.floor(Math.random() * 10);
    if (r.shuffle(r.set, "chapters")) {
      for (let i = groups.length - 1; i; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [groups[i], groups[j]] = [groups[j], groups[i]];
      }
    }
    groups.forEach(g => nav.append(g.wrap));
    pages = groups.flatMap(g => g.pages);
    pages.forEach((p, index) => {
      p.index = index;
      p.questions = readingSet(p.id, set, field => r.shuffle(r.set, field));
    });
    expanded = {};
    unlocked = 0;
    input.value = "";
    renderResults();
    input.parentNode.hidden = pager.hidden = true;
    lesson.hidden = false;
    document.body.classList.add("reading");
    document.querySelector(".docs-header h1").textContent = "ReadingGloss";
    start.setAttribute("aria-label", start.title = "Exit ReadingGloss");
    start.setAttribute("aria-pressed", "true");
    show(pages[0].id);
    layout();
  };

  function add(parent, tag, text, cls) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    parent.append(node);
    return node;
  }
  function action(parent, text, run) {
    const btn = add(parent, "button", text, "small");
    btn.onclick = run;
    return btn;
  }
  function renderLesson(page) {
    const qs = page.questions;
    lesson.replaceChildren();
    $("docs-breadcrumb").dataset.progress = "Set " + set + " · Section " + (page.index + 1) + " / " + pages.length;
    add(lesson, "h2", "Reading check");
    const checks = qs.map((q, i) => {
      const box = add(lesson, "fieldset", "");
      add(box, "legend", (i + 1) + ". " + q.prompt);
      const choices = q.choices.map(choice => {
        const label = add(box, "label", ""), radio = add(label, "input", "");
        radio.type = "radio";
        radio.name = "answer-" + i;
        radio.checked = choice === q.pick;
        radio.onchange = () => { q.pick = choice; update(); };
        label.append(choice);
        return radio;
      });
      const msg = add(box, "p", "", "note");
      msg.setAttribute("role", "status");
      const btn = action(box, "Submit answer", () => { submit(q); update(); });
      return () => {
        choices.forEach((radio, j) => {
          radio.disabled = q.score != null || q.attempts.includes(q.choices[j]);
          radio.checked = q.pick === q.choices[j];
        });
        btn.hidden = q.score != null;
        btn.disabled = !q.pick;
        msg.textContent = q.score === 0 ? "Incorrect · 0 points. Answer: " + q.answer :
          q.score ? "Correct · +" + q.score : q.attempts.length ? "Incorrect. Try once more for half a point." : "";
      };
    });
    const next = pages[page.index + 1];
    const batch = action(lesson, "Submit section", () => {
      qs.forEach(submit);
      update();
      if (!batch.hidden) lesson.querySelector("input:enabled").focus();
      else go.focus();
    });
    const go = action(lesson, !next ? "See results" : "Continue to next " + (next.group === page.group ? "sub-chapter" : "chapter"), () => {
      if (!next) return finish();
      unlocked = Math.max(unlocked, next.index);
      expanded = {};
      show(next.id);
      $("docs-main").focus();
    });
    function submit(q) {
      if (!q.pick || q.score != null) return;
      q.attempts.push(q.pick);
      if (q.pick === q.answer) q.score = q.attempts.length === 1 ? 1 : .5;
      else if (q.attempts.length === 2) q.score = 0;
      else q.pick = null;
    }
    function update() {
      checks.forEach(refresh => refresh());
      batch.hidden = qs.every(q => q.score != null);
      batch.disabled = qs.some(q => q.score == null && !q.pick);
      go.hidden = !batch.hidden;
    }
    update();
  }

  function finish() {
    unlocked = pages.length;
    article.hidden = sidebar.hidden = toggle.hidden = true;
    document.body.classList.add("reading-done");
    $("docs-breadcrumb").removeAttribute("data-progress");
    $("docs-breadcrumb").textContent = "Set " + set + " · Complete";
    lesson.replaceChildren();
    const all = pages.flatMap(p => p.questions);
    const score = all.reduce((total, q) => total + q.score, 0);
    const result = add(lesson, "div", "", "reading-result");
    add(result, "strong", score);
    add(result, "span", " / " + all.length);
    add(result, "h2", "Accuracy " + +(100 * score / all.length).toFixed(2) + "%");
    const reveal = action(result, "Review answers", () => {
      review.hidden = !review.hidden;
      reveal.textContent = review.hidden ? "Review answers" : "Hide answers";
      reveal.setAttribute("aria-expanded", !review.hidden);
      if (review.childElementCount) return;
      pages.forEach(p => {
        add(review, "h3", p.group.title + " › " + p.title);
        p.questions.forEach(q => {
          const item = add(review, "div", "", "reading-item");
          add(item, "strong", q.prompt);
          q.attempts.forEach((a, i) => add(item, "div", (i ? "Second" : "First") + " · " + (a === q.answer ? "Correct" : "Incorrect") + " — " + a));
          add(item, "div", q.score ? "+" + q.score : "0 points · Answer: " + q.answer, "note");
        });
      });
    });
    reveal.setAttribute("aria-expanded", "false");
    action(result, "Back to documentation", () => location.reload());
    const review = add(lesson, "div", "");
    review.hidden = true;
    window.scrollTo(0, 0);
    reveal.focus();
  }

  $("docs-main").tabIndex = -1;
  buildNav();
  window.addEventListener("hashchange", fromHash);
  layout();
  show(hashId());
})();
