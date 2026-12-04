// Saving and loading configurations, lists and OpenDocument files. MIT License (see LICENSE).
// Windows, macOS, Linux, Android and the website do not all let a web page write a file the same way, so every export has three ways
// out in one box: Save file (a download, or the share sheet on phones), and for text files, Copy and a preview.
var PGTransfer = (function () {
  "use strict";
  var MAX_TEXT = 2 * 1024 * 1024, SHOW = 40000;
  var h = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  function modal(title, label) {
    var dlg = h("dialog", "xfer"), head = h("h2", "", title), body = h("div", "xfer-body"), msg = h("p", "note xfer-msg"), row = h("div", "row");
    head.id = "xfer-title-" + Math.random().toString(36).slice(2, 8);
    dlg.setAttribute("aria-labelledby", head.id);
    msg.setAttribute("role", "status"); msg.setAttribute("aria-live", "polite");
    dlg.appendChild(head); dlg.appendChild(body); dlg.appendChild(msg); dlg.appendChild(row);
    var close = h("button", "small", label || "Close"); close.type = "button";
    close.onclick = function () { dlg.close(); };
    dlg.addEventListener("close", function () { if (dlg.parentNode) dlg.parentNode.removeChild(dlg); });
    document.body.appendChild(dlg);
    return { dlg: dlg, body: body, msg: msg, row: row, close: close, open: function () { row.appendChild(close); dlg.showModal(); } };
  }

  function download(name, payload, mime) {
    var blob = payload instanceof Blob ? payload : new Blob([payload], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; a.rel = "noopener"; a.style.display = "none";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, no) {
      var t = h("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(t); t.select();
      var done = false; try { done = document.execCommand("copy"); } catch (e) { done = false; }
      document.body.removeChild(t); done ? ok() : no(new Error("copy failed"));
    });
  }

  // Pass a single file or a list of selectable formats. A file uses either text or a Blob builder.
  function exportFile(o) {
    var m = modal(o.title, "Close"), area = h("textarea", "xfer-text");
    var formats = o.formats || [o], current = formats[0];
    var save = h("button", "spin", "Save file"), cp = h("button", "small", "Copy to clipboard");
    if (o.note) m.body.appendChild(h("p", "note", o.note));
    if (formats.length > 1) {
      var label = h("label", "xfer-format", "Export format"), select = h("select");
      formats.forEach(function (format, i) {
        var option = h("option", "", format.label);
        option.value = i;
        select.appendChild(option);
      });
      select.onchange = function () {
        current = formats[Number(select.value)];
        m.msg.textContent = "";
        show();
      };
      label.appendChild(select);
      m.body.appendChild(label);
    }
    area.readOnly = true; area.rows = 8; area.spellcheck = false; area.setAttribute("aria-label", o.title + " (text)");
    m.body.appendChild(area);
    var text;
    function show() {
      area.hidden = cp.hidden = !!current.make;
      text = current.make ? "" : String(current.text);
      area.value = text.length > SHOW ? text.slice(0, SHOW) + "\n... (the rest is in the saved file and the copy)" : text;
    }
    show();
    save.type = cp.type = "button";
    save.onclick = async function () {
      var format = current, payload;
      try {
        payload = format.make ? format.make() : text;
        var file = typeof File === "function" ? new File([payload], format.filename, { type: format.mime }) : null;
        if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
          try {
            await navigator.share({ files: [file], title: format.filename });
            m.msg.textContent = "Shared.";
            return;
          } catch (err) {
            if (err.name === "AbortError") return;
          }
        }
        download(format.filename, payload, format.mime);
        m.msg.textContent = "Saved as " + format.filename + " (check your Downloads)." +
          (format.make ? "" : " If nothing was saved, use Copy.");
      } catch (err) {
        m.msg.textContent = "The file could not be exported.";
      }
    };
    cp.onclick = function () {
      copy(text).then(function () { m.msg.textContent = "Copied. Paste it into a note or a file."; },
        function () { area.readOnly = true; area.focus(); area.select(); m.msg.textContent = "Select the text above and copy it by hand."; });
    };
    m.row.appendChild(save); m.row.appendChild(cp);
    m.dlg.addEventListener("close", function () { if (o.onDone) o.onDone(); });
    m.open(); area.scrollTop = 0; save.focus();
  }

  // o: { title, note, accept, onText(text) -> { ok, error?, message? } }. The box stays open until the text is accepted.
  function importFile(o) {
    var limit = o.maxText || MAX_TEXT;
    var m = modal(o.title, "Cancel"), area = h("textarea", "xfer-text"), pick = h("input"), go = h("button", "spin", "Import");
    pick.type = "file"; pick.accept = o.accept || ".json,.txt,application/json,text/plain"; pick.setAttribute("aria-label", "Choose a file");
    area.rows = 6; area.spellcheck = false; area.placeholder = "...or paste the text here"; area.setAttribute("aria-label", "Pasted text");
    go.type = "button";
    if (o.note) m.body.appendChild(h("p", "note", o.note));
    m.body.appendChild(pick); m.body.appendChild(area);
    var selection = 0;
    pick.onchange = async function () {
      var f = pick.files && pick.files[0];
      if (!f) return;
      var selected = ++selection;
      pick.value = "";
      area.value = "";
      var fileLimit = o.maxArchive && /\.od[st]$/i.test(f.name) ? o.maxArchive : limit;
      if (f.size > fileLimit) {
        m.msg.textContent = "That file is too big (the limit is " + (fileLimit / (1024 * 1024)) + " MB).";
        area.readOnly = false;
        go.disabled = false;
        return;
      }
      m.msg.textContent = "Reading file…";
      go.disabled = true;
      area.readOnly = true;
      try {
        var preview = await (o.readFile ? o.readFile(f) : f.text());
        if (selected !== selection) return;
        if (preview.length > limit) throw new Error("The imported text is too large.");
        area.value = preview;
        m.msg.textContent = "File loaded. Press Import.";
      } catch (err) {
        if (selected === selection) m.msg.textContent = err.message || "The file could not be read.";
      } finally {
        if (selected === selection) { area.readOnly = false; go.disabled = false; }
      }
    };
    go.onclick = async function () {
      var text = area.value;
      if (!text.trim()) { m.msg.textContent = "Choose a file or paste the text first."; return; }
      if (text.length > limit) { m.msg.textContent = "That text is too big (the limit is " + (limit / (1024 * 1024)) + " MB)."; return; }
      go.disabled = true;
      pick.disabled = true;
      m.dlg.oncancel = function (event) { event.preventDefault(); };
      m.close.disabled = true;
      var res;
      try { res = await o.onText(text) || {}; }
      catch (err) { res = { error: err.message || "The file could not be imported." }; }
      finally { go.disabled = pick.disabled = m.close.disabled = false; m.dlg.oncancel = null; }
      if (res.ok) { m.dlg.close(); if (o.onDone) o.onDone(res); } else m.msg.textContent = "Import failed: " + (res.error || "unknown problem") + " Nothing was changed.";
    };
    m.row.appendChild(go);
    m.open();
  }

  return { exportFile: exportFile, importFile: importFile, MAX_TEXT: MAX_TEXT };
})();
