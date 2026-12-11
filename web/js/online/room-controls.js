// Shared room controls for Traditional and spectator games. MIT License (see LICENSE).
var RoomControls = (function () {
  "use strict";

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function button(text, action) {
    var node = element("button", "small", text);
    node.type = "button";
    node.onclick = action;
    return node;
  }

  function checkbox(label, value, change) {
    var row = element("label", "xfer-check"), input = element("input");
    input.type = "checkbox";
    input.checked = value;
    input.onchange = function () { change(input.checked); };
    row.append(input, document.createTextNode(" " + label));
    return row;
  }

  function penalty(parent, rules, save) {
    var amount = element("input");
    amount.type = "number";
    amount.min = 1;
    amount.max = 50;
    amount.required = true;
    amount.value = rules.penaltyPoints;
    amount.onchange = function () {
      if (amount.validity.valid) rules.penaltyPoints = Number(amount.value);
      else amount.value = rules.penaltyPoints;
      save();
    };
    var row = element("label", "quiz-field", "Points deducted per wrong answer");
    row.append(amount);
    row.hidden = !rules.penalty;
    parent.append(checkbox("Penalize wrong answers", rules.penalty, function (enabled) {
      rules.penalty = enabled;
      row.hidden = !enabled;
      save();
    }), row);
  }

  function password(parent, value, save) {
    var row = element("label", "quiz-field", "Room password (optional)"), input = element("input");
    input.type = "password";
    input.maxLength = 64;
    input.autocomplete = "new-password";
    input.value = value || "";
    input.oninput = function () { save(input.value); };
    row.append(input);
    parent.append(row);
  }

  function askPassword(done, cancel, incorrect) {
    var dialog = element("dialog", "room-password-dialog"), form = element("form", "quiz-stage");
    var label = element("label", "quiz-field", "Room password"), input = element("input");
    input.type = "password";
    input.required = true;
    input.maxLength = 64;
    input.autocomplete = "off";
    label.append(input);
    var actions = element("div", "row");
    var submit = element("button", "spin", "Join game");
    submit.type = "submit";
    actions.append(button("Cancel", function () { dialog.close(); }), submit);
    if (incorrect) form.append(element("p", "note", "Incorrect password. Try again."));
    form.append(label, actions);
    form.onsubmit = function (event) { event.preventDefault(); dialog.close("join"); };
    dialog.onclose = function () {
      dialog.remove();
      if (dialog.returnValue === "join") done(input.value);
      else cancel();
    };
    dialog.setAttribute("aria-label", "Enter the room password");
    dialog.append(form);
    document.body.append(dialog);
    dialog.showModal();
    input.focus();
    return dialog;
  }

  // Render whole-pixel modules with a four-module white border, regardless of the active theme.
  function drawQR(text, canvas, qrModule) {
    canvas.hidden = true;
    if (!qrModule) return;
    try {
      var qr = qrModule.generate(text, { minCorrectionLevel: qrModule.correction.M });
      var quiet = 4, modules = qr.size + quiet * 2, scale = Math.max(4, Math.floor(512 / modules));
      canvas.width = canvas.height = modules * scale;
      var context = canvas.getContext("2d");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#000";
      for (var y = 0; y < qr.size; y++) {
        for (var x = 0; x < qr.size; x++) {
          if (qr.get(x, y)) context.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
        }
      }
      canvas.hidden = false;
    } catch (err) {
      console.warn("QR generation failed", err);
    }
  }

  function invite(url, secret, qrModule, isLocked, toggleLock, close) {
    var panel = element("section", "quiz-panel room-invite"), fields = element("div", "room-invite-fields");
    var canvas = element("canvas", "room-invite-qr"), link = element("input"), actions = element("div", "row");
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "QR code for the invite link");
    drawQR(url, canvas, qrModule);
    link.value = url;
    link.readOnly = true;
    link.setAttribute("aria-label", "Secure invite link");
    var feedback = element("span", "note");
    feedback.setAttribute("role", "status");
    if (canvas.hidden) fields.append(element("p", "note", "QR code unavailable. Share the invite link."));
    function copyString(value) {
      function fallback() {
        var helper = element("textarea", "sr");
        helper.value = value;
        panel.append(helper);
        helper.select();
        var copied = false;
        try { copied = document.execCommand("copy"); } catch (err) {}
        helper.remove();
        feedback.textContent = copied ? "Copied" : "Could not copy";
      }
      if (navigator.clipboard) navigator.clipboard.writeText(value).then(function () { feedback.textContent = "Copied"; }, fallback);
      else fallback();
    }
    var lock = button("", function () { toggleLock(); paintLock(); });
    function paintLock() {
      lock.textContent = isLocked() ? "🔒 Unlock room" : "🔓 Lock room";
      lock.setAttribute("aria-pressed", String(isLocked()));
    }
    paintLock();
    actions.append(button("Copy link", function () { copyString(url); }), lock);
    if (close) actions.append(button("Stop hosting", close));
    fields.append(link, actions);
    if (secret) {
      var passwordRow = element("div", "room-invite-password"), password = element("input");
      password.type = "password";
      password.readOnly = true;
      password.value = secret;
      password.setAttribute("aria-label", "Room password");
      var show = button("Show password", function () {
        var visible = password.type === "password";
        password.type = visible ? "text" : "password";
        show.textContent = visible ? "Hide password" : "Show password";
        show.setAttribute("aria-pressed", String(visible));
      });
      show.setAttribute("aria-pressed", "false");
      var copyPassword = button("⧉", function () { copyString(secret); });
      copyPassword.setAttribute("aria-label", "Copy password");
      copyPassword.title = "Copy password";
      passwordRow.append(password, show, copyPassword);
      fields.append(passwordRow);
    }
    fields.append(feedback);
    panel.append(canvas, fields);
    return panel;
  }

  function browserFallback(status) {
    status.textContent = "This runtime cannot connect to WebRTC rooms. ";
    if (window.__TAURI__) {
      var link = document.createElement("a");
      link.href = PGInternet.publicPage();
      link.textContent = "Open this invite in your browser";
      status.append(link);
    } else status.append("Use a browser with WebRTC support.");
  }

  return { checkbox: checkbox, penalty: penalty, password: password, askPassword: askPassword, drawQR: drawQR, invite: invite, browserFallback: browserFallback };
})();
