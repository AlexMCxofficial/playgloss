function QuizChat(info, send) {
  "use strict";
  var el = QuizView.el, button = QuizView.button, host = info.author === -1;
  var dialog = el("dialog", "room-chat"), open = button("Chat", show);
  var channels = el("select"), log = el("div", "chat-log"), logs = new Map(), unread = new Set();
  var tools = el("div", "row"), input = el("input"), composer = el("div", "frow");
  var status = el("div", "note"), submit = button("Send", post), cancel = button("Cancel edit", () => reset());
  var editing, muted = info.muted, pending, timeout;
  var format = PGNameStyle.controls(tools, input);
  var styles = Array.from(tools.children);
  channels.setAttribute("aria-label", "Chat channel");
  channels.add(new Option("Global Chat", "-1"));
  if (host && info.teams) info.teams.forEach((team, i) => channels.add(new Option("Team Chat · " + team.name, i)));
  else if (!host && Number.isInteger(info.team)) channels.add(new Option("Team Chat + Host", info.team));
  channels.disabled = channels.length === 1;
  channels.onchange = function () { reset(); paint(); log.scrollTop = log.scrollHeight; };
  input.maxLength = 280;
  input.placeholder = "Write a message";
  input.setAttribute("aria-label", "Chat message");
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("autocorrect", "off");
  input.onkeydown = function (e) {
    if (e.isComposing) return;
    if (["b","i","u"].includes(PGKeys.action(e))) return;
    if (e.key === "Enter") { e.preventDefault(); submit.click(); }
  };
  log.setAttribute("role", "log");
  status.setAttribute("role", "status");
  tools.append(cancel);
  composer.append(input, submit);
  var top = el("div", "chat-top");
  var wide = matchMedia("(min-width: 64rem)"), side = true;
  var mode = button("Pop out", () => { side = !side; layout(true); });
  top.append(channels, mode, button("Close", hide));
  dialog.setAttribute("aria-label", "Room chat");
  dialog.append(top, log, status, tools, composer,
    el("small", "note", "Don't type any sensitive information in this chat."));
  document.querySelector(".quiz-header > .row, .quiz-hud").prepend(open);
  document.body.append(dialog);
  reset();

  wide.addEventListener("change", resize);
  resize();

  function hide() {
    dialog.close();
    document.body.classList.remove("chat-side");
    open.hidden = false;
  }

  function resize() { layout(wide.matches && side); }

  function layout(visible) {
    hide();
    mode.hidden = !wide.matches;
    mode.textContent = side ? "Pop out" : "Dock";
    if (!visible) return;
    if (wide.matches && side) {
      document.body.classList.add("chat-side");
      open.hidden = true;
      dialog.open = true;
      paint();
    } else show();
  }

  function show() {
    if (wide.matches && side) return layout(true);
    dialog.showModal();
    paint();
    if (!muted) input.focus();
  }

  function update() {
    input.disabled = submit.disabled = muted || pending;
    cancel.hidden = !editing;
    channels.disabled = channels.length === 1 || pending;
    cancel.disabled = !!pending;
    styles.forEach(b => b.disabled = input.disabled);
    submit.textContent = editing ? "Save" : "Send";
    status.textContent = muted ? "The host muted you." : editing ? "Editing " + editing.name + "’s message" : "";
  }

  function reset(item) {
    editing = item || null;
    input.value = editing?.text || "";
    styles.forEach(b => {
      b.disabled = false;
      if ((b.getAttribute("aria-pressed") === "true") !== !!editing?.fmt.includes(b.textContent.toLowerCase())) b.click();
    });
    update();
    if (editing) input.focus();
  }

  function post() {
    if (pending || muted || !input.value.trim()) return;
    request({ id: editing?.id, text: input.value, fmt: format() });
  }

  function request(data) {
    if (pending) return;
    pending = data;
    update();
    var failed = () => { if (pending === data) receive({ error: "Could not confirm delivery." }); };
    timeout = setTimeout(failed, 10000);
    try { Promise.resolve(send({ t: "chat", team: Number(channels.value), ...data })).catch(failed); }
    catch { failed(); }
  }

  function badges() {
    open.textContent = unread.size ? "Chat •" : "Chat";
    for (var option of channels.options) {
      option.text = option.text.replace(/ •$/, "") + (unread.has(Number(option.value)) ? " •" : "");
    }
  }

  function paint() {
    var team = Number(channels.value), messages = logs.get(team);
    unread.delete(team);
    badges();
    var follow = log.scrollHeight - log.clientHeight - log.scrollTop < 36;
    var previous = log.scrollTop;
    log.replaceChildren();
    if (!messages?.size) log.append(el("p", "note", "No messages yet."));
    else messages.forEach(item => {
      var row = el("article"), heading = el("div", "chat-top");
      var label = item.author === -1 ? "Host" : item.name + (item.author === info.author ? " · You" : " · Player");
      heading.append(el("strong", "", label));
      if (host || item.author === info.author) {
        var edit = button("Edit", () => reset(item));
        edit.disabled = muted || !!pending;
        heading.append(edit, button("Delete", () => request({ id: item.id, remove: true })));
      }
      row.append(heading, PGNameStyle.name(item.text, item.fmt));
      if (item.edited) row.append(el("small", "note", item.edited));
      log.append(row);
    });
    log.scrollTop = follow ? log.scrollHeight : previous;
  }

  function receive(event) {
    if (event.closed) {
      clearTimeout(timeout);
      wide.removeEventListener("change", resize);
      logs.clear(); reset(); log.replaceChildren(); hide(); dialog.remove(); open.remove();
      return;
    }
    if (event.error || event.ack) {
      clearTimeout(timeout);
      var clear = pending && !pending.remove && event.ack;
      pending = null;
      if (clear) { reset(); if (dialog.open) input.focus(); }
      else update();
      if (event.error) status.textContent = event.error;
    }
    if (typeof event.muted === "boolean") { muted = event.muted; update(); if (dialog.open) paint(); }
    var item = event.item, team = event.team;
    if (!item || !Number.isInteger(item.id) || !Array.from(channels.options).some(o => Number(o.value) === team)) return;
    var messages = logs.get(team) || new Map();
    logs.set(team, messages);
    if (typeof item.text === "string") {
      messages.set(item.id, { ...item, fmt: PGNameStyle.clean(item.fmt) });
      if (messages.size > 50) messages.delete(messages.keys().next().value);
    } else messages.delete(item.id);
    if (editing && team === Number(channels.value) && !messages.has(editing.id)) reset();
    if (dialog.open && team === Number(channels.value)) paint();
    else { unread.add(team); badges(); }
  }
  return { receive };
}