var PGInternet = (function () {
  "use strict";

  var STORAGE = "playgloss-signaling", delay = 1200, closes = [403, 404];
  var defaultEndpoint = "https://playgloss-signaling.playgloss.workers.dev";
  var website = "https://alexmcxofficial.github.io/playgloss/";
  var iceDeadline = 8000;

  function supported() {
    return typeof RTCPeerConnection === "function" && typeof RTCPeerConnection.prototype.createDataChannel === "function";
  }

  function endpoint() {
    try { return Link.signaling(localStorage.getItem(STORAGE)); }
    catch (err) { return ""; }
  }

  function invite(page, key, room, server) {
    var base = window.__TAURI__ ? website : location.href;
    var url = new URL(page, base);
    url.search = new URLSearchParams({ room, server });
    url.hash = Proto.b64e(key);
    return url.href;
  }

  function publicPage() {
    return new URL(location.pathname.split("/").pop() + location.search + location.hash, website).href;
  }

  async function request(url, method, secret, data, signal) {
    var headers = {}, controller = new AbortController(), expired = false;
    function cancel() { controller.abort(); }
    if (signal && signal.aborted) cancel();
    else if (signal) signal.addEventListener("abort", cancel, { once: true });
    var timer = setTimeout(function () { expired = true; cancel(); }, 12000);
    if (secret) headers.Authorization = "Bearer " + secret;
    if (data) headers["Content-Type"] = "application/json";
    try {
      var response = await fetch(url, { method, headers, signal: controller.signal,
        body: data && JSON.stringify(data), cache: "no-store", redirect: "error", keepalive: method === "DELETE" });
      var value = await response.json();
      if (!response.ok) throw Object.assign(new Error(value.error || "Signaling failed."), { status: response.status });
      return value;
    } catch (err) {
      if (expired) throw new Error("The signaling service did not respond.");
      throw err;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", cancel);
    }
  }

  async function route(servers, abort, serverUrl, hosting) {
    var turn = [], stun = [];
    for (var server of servers || []) {
      var urls = [].concat(server.urls || []).filter(url => typeof url === "string");
      var relay = urls.filter(url => /^turns?:/i.test(url));
      if (relay.length) turn.push({ urls: relay, username: server.username, credential: server.credential });
      stun.push(...urls.filter(url => /^stuns?:/i.test(url)));
    }
    if (turn.length) return { iceServers: turn, iceTransportPolicy: "relay" };
    if (abort.aborted) throw new Error("Connection closed.");
    var direct = { iceServers: stun.length ? [{ urls: stun }] : [], iceTransportPolicy: "all" };
    var preference = "playgloss-direct-consent:" + (hosting ? "host:" : "guest:") + serverUrl;
    try { if (localStorage.getItem(preference) === "1") return direct; } catch (err) {}
    var dialog = document.createElement("dialog");
    dialog.className = "room-password-dialog";
    dialog.setAttribute("aria-label", "Connect directly?");
    var risk = hosting ? "Anyone you share the invite with could see your public IP address before you approve them."
      : "The host could see your public IP address before approving you.";
    dialog.innerHTML = '<h2>Connect directly?</h2><p>No TURN relay is available for this room.</p><p><strong>' + risk +
      '</strong></p><p>Choose Cancel if you want to avoid sharing your IP with other players. Only continue with people you trust.</p>' +
      '<form method="dialog" class="row"><button class="small" autofocus>Cancel</button><button class="small" value="direct">Share IP and connect</button>' +
      '<button class="small" type="button" aria-pressed="false">Do not show this again</button></form>';
    var remember = dialog.querySelector("button[aria-pressed]");
    remember.onclick = function () {
      remember.setAttribute("aria-pressed", remember.getAttribute("aria-pressed") !== "true");
    };
    document.body.append(dialog);
    function cancel() { dialog.close(); }
    try {
      abort.addEventListener("abort", cancel);
      dialog.showModal();
      await new Promise(resolve => dialog.onclose = resolve);
      if (abort.aborted || dialog.returnValue !== "direct") throw new Error("Direct connection cancelled. Choose a service with a TURN relay.");
      if (remember.getAttribute("aria-pressed") === "true") {
        try { localStorage.setItem(preference, "1"); } catch (err) {}
      }
      return direct;
    } finally {
      abort.removeEventListener("abort", cancel);
      dialog.remove();
    }
  }

  function connection(config, abort) {
    if (abort.aborted) throw new Error("Connection closed.");
    var pc = new RTCPeerConnection(config);
    if (config.iceTransportPolicy === "relay" && pc.getConfiguration().iceTransportPolicy !== "relay") {
      pc.close();
      throw new Error("This browser cannot enforce relay-only connections.");
    }
    abort.addEventListener("abort", function () { pc.close(); }, { once: true });
    return pc;
  }

  async function description(pc, value, abort) {
    await pc.setLocalDescription(value);
    if (pc.iceGatheringState !== "complete" && !abort.aborted) {
      await new Promise(function (resolve) {
        var timer = setTimeout(done, iceDeadline);
        function done() {
          clearTimeout(timer);
          abort.removeEventListener("abort", done);
          pc.removeEventListener("icegatheringstatechange", change);
          resolve();
        }
        function change() { if (pc.iceGatheringState === "complete") done(); }
        abort.addEventListener("abort", done, { once: true });
        pc.addEventListener("icegatheringstatechange", change);
      });
    }
    if (abort.aborted) throw new Error("Connection closed.");
    var local = pc.localDescription;
    if (!/^a=candidate:/m.test(local.sdp)) {
      throw new Error("WebRTC found no network route. Ask the host to check the TURN relay.");
    }
    return { type: local.type, sdp: local.sdp };
  }

  function watch(pc, channel, disconnected) {
    var timer;
    function lost() {
      clearTimeout(timer);
      disconnected();
    }
    channel.onclose = lost;
    channel.onerror = lost;
    pc.oniceconnectionstatechange = function () {
      clearTimeout(timer);
      if (pc.iceConnectionState === "failed") lost();
      if (pc.iceConnectionState === "disconnected") timer = setTimeout(lost, 8000);
    };
    return function () {
      clearTimeout(timer);
      channel.onclose = channel.onerror = pc.oniceconnectionstatechange = null;
    };
  }

  async function host(options) {
    if (!supported()) throw new Error("This runtime cannot host WebRTC rooms. Open the PlayGloss website in a browser.");
    var server = options.server, controller = new AbortController(), abort = controller.signal;
    var api = server + "/v1/rooms", peers = new Map(), pending = new Set(), timer;
    var created = await request(api, "POST");
    var url = api + "/" + created.roomId, secret = created.secret, config;
    try { config = await route(created.iceServers, abort, server, true); }
    catch (err) { await stop(); throw err; }

    function drop(id, notify) {
      var peer = peers.get(id);
      if (!peer) return;
      peers.delete(id);
      clearTimeout(peer.timer);
      if (peer.unwatch) peer.unwatch();
      peer.controller.abort();
      if (notify && options.lost) options.lost(id);
    }

    async function answer(record) {
      var id = record.id, signal = Proto.open(options.key, record.offer);
      if (!signal || signal.id !== id || signal.type !== "offer" || !signal.sdp || peers.size >= options.limit) {
        await request(url + "/" + id, "DELETE", secret);
        return;
      }
      var controller = new AbortController(), peerAbort = controller.signal;
      var pc = connection(config, peerAbort);
      var peer = { controller, timer: setTimeout(function () { drop(id, true); }, 25000) };
      peers.set(id, peer);
      pc.ondatachannel = function (event) {
        var channel = event.channel;
        if (channel.label !== "playgloss" || peer.channel) { channel.close(); return; }
        peer.channel = channel;
        if (channel.readyState === "open") clearTimeout(peer.timer);
        else channel.onopen = function () { clearTimeout(peer.timer); };
        channel.onmessage = function (event) {
          if (typeof event.data === "string" && event.data.length <= 8192) options.receive(id, event.data);
          else drop(id, true);
        };
        peer.unwatch = watch(pc, channel, function () { drop(id, true); });
      };
      try {
        await pc.setRemoteDescription({ type: signal.type, sdp: signal.sdp });
        var local = await description(pc, await pc.createAnswer(), peerAbort);
        await request(url + "/" + id, "POST", secret, { signal: Proto.seal(options.key,
          { id, type: local.type, sdp: local.sdp }) }, peerAbort);
      } catch (err) {
        drop(id, true);
        await request(url + "/" + id, "DELETE", secret).catch(function () {});
      }
    }

    function stop() {
      if (abort.aborted) return Promise.resolve();
      clearTimeout(timer);
      controller.abort();
      peers.forEach(function (_, id) { drop(id); });
      return request(url, "DELETE", secret).catch(function () {});
    }

    async function poll() {
      try {
        var value = await request(url, "GET", secret, null, abort);
        if (abort.aborted) return;
        value.offers.forEach(function (record) {
          if (pending.has(record.id) || peers.has(record.id)) return;
          pending.add(record.id);
          answer(record).catch(function () {}).finally(function () { pending.delete(record.id); });
        });
      } catch (err) {
        if (closes.includes(err.status)) {
          stop();
          if (options.onClosed) options.onClosed(err.message);
          return;
        }
      }
      if (!abort.aborted) timer = setTimeout(poll, delay);
    }
    timer = setTimeout(poll, 0);

    return {
      invite: invite(options.page, options.key, created.roomId, server),
      send: function (id, text) {
        var peer = peers.get(id), channel = peer && peer.channel;
        if (!channel || channel.readyState !== "open") return;
        if (text.length > 24576 || channel.bufferedAmount > 1024 * 1024) drop(id, true);
        else try { channel.send(text); } catch (err) { drop(id, true); }
      },
      drop: function (id) { setTimeout(function () { drop(id, true); }, 500); },
      status: function () { return Array.from(peers.keys(), function (id) { return { id, idle: 0 }; }); },
      stop
    };
  }

  function guest(join, key, receive, onLost) {
    var active, url = join.server + "/v1/rooms/" + join.room;

    function close() {
      var peer = active;
      if (!peer) return;
      active = null;
      if (peer.unwatch) peer.unwatch();
      peer.controller.abort();
      if (peer.secret) request(peer.url, "DELETE", peer.secret).catch(function () {});
    }

    async function connect(id, hello) {
      close();
      if (!supported()) throw new Error("This runtime does not support WebRTC. Open the invite in a browser.");
      var controller = new AbortController(), abort = controller.signal;
      var peer = { controller, url: url + "/" + id };
      active = peer;
      var timedOut = false, timer = setTimeout(function () { timedOut = true; controller.abort(); }, 33000);
      try {
        var info = await request(peer.url, "POST", null, null, abort);
        peer.secret = info.secret;
        var pc = connection(await route(info.iceServers, abort, join.server), abort);
        var channel = peer.channel = pc.createDataChannel("playgloss");
        channel.onmessage = function (event) {
          if (active === peer && typeof event.data === "string" && event.data.length <= 24576) receive(event.data);
        };
        var opened = new Promise(function (resolve, reject) {
          var lost = function () { reject(new Error("WebRTC could not connect to the host.")); };
          abort.addEventListener("abort", lost, { once: true });
          channel.onopen = function () { abort.removeEventListener("abort", lost); resolve(); };
          peer.unwatch = watch(pc, channel, function () {
            lost();
            if (active === peer && peer.connected) {
              close();
              onLost("Connection closed. Check your internet connection and try joining again.");
            }
          });
        });
        opened.catch(function () {});
        var local = await description(pc, await pc.createOffer(), abort);
        await request(peer.url, "POST", peer.secret, { signal: Proto.seal(key,
          { id, type: local.type, sdp: local.sdp }) }, abort);
        while (!abort.aborted) {
          var value = await request(peer.url, "GET", peer.secret, null, abort);
          if (value.answer) {
            var answer = Proto.open(key, value.answer);
            if (!answer || answer.id !== id || answer.type !== "answer" || !answer.sdp) throw new Error("Invalid room answer.");
            await pc.setRemoteDescription({ type: answer.type, sdp: answer.sdp });
            break;
          }
          await new Promise(function (resolve) { setTimeout(resolve, delay); });
        }
        await opened;
        if (abort.aborted) throw new Error("Connection closed.");
        peer.connected = true;
        channel.send(hello);
        request(peer.url, "DELETE", peer.secret).catch(function () {});
        peer.secret = null;
      } catch (err) {
        if (active === peer) close();
        if (timedOut) throw new Error("WebRTC timed out. Check your network and ask the host to verify the TURN relay.");
        throw err;
      } finally { clearTimeout(timer); }
    }

    async function send(data) {
      var channel = active && active.channel;
      if (!channel || channel.readyState !== "open") throw new Error("Connection closed.");
      if (data.length > 8192 || channel.bufferedAmount > 1024 * 1024) throw new Error("The WebRTC channel is busy.");
      channel.send(data);
    }

    return { connect, send, close };
  }

  return { supported, endpoint, defaultEndpoint, storage: STORAGE, website, publicPage,
    host, guest };
})();
