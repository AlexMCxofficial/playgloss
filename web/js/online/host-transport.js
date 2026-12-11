var PGHostTransport = (function () {
  "use strict";

  async function start(options) {
    if (options.server) return PGInternet.host(options);
    var tauri = window.__TAURI__, invoke = tauri.core.invoke, queues = new Map(), listeners = [], stopped = false;

    function listen(name, handler) {
      listeners.push(tauri.event.listen(name, function (event) {
        var value = event.payload;
        if (typeof value === "string") {
          try { value = JSON.parse(value); } catch (err) { return; }
        }
        if (!stopped && value && typeof value.id === "string") handler(value);
      }));
    }

    function queue(id, command, args) {
      var next = (queues.get(id) || Promise.resolve()).then(function () { return invoke(command, args); }).catch(function () {});
      queues.set(id, next);
      next.then(function () { if (queues.get(id) === next) queues.delete(id); });
    }

    function unlisten() {
      stopped = true;
      listeners.forEach(function (listener) {
        Promise.resolve(listener).then(function (remove) { if (typeof remove === "function") remove(); }).catch(function () {});
      });
    }

    var info, relayStarted = false;
    try {
      listen("lan-msg", function (value) { if (typeof value.data === "string") options.receive(value.id, value.data); });
      if (options.lost) listen("lan-close", function (value) { options.lost(value.id); });
      await Promise.all(listeners);
      var result = await (options.maxPlayers ? invoke("lan_start_quiz", { maxPlayers: options.maxPlayers }) : invoke("lan_start"));
      relayStarted = true;
      info = typeof result === "string" ? JSON.parse(result) : result;
    } catch (error) {
      unlisten();
      if (relayStarted) await invoke("lan_stop").catch(function () {});
      throw error;
    }

    return {
      invite: info.ips && info.ips[0] ? "http://" + info.ips[0] + ":" + info.port + "/" + options.page + "#" + Proto.b64e(options.key) : "",
      send: function (id, data) { if (!stopped) queue(id, "lan_send", { id: id, data: data }); },
      drop: function (id) {
        setTimeout(function () { if (!stopped) queue(id, "lan_close", { id: id }); }, 2500);
      },
      status: async function () {
        var result = await invoke("lan_status"), value = typeof result === "string" ? JSON.parse(result) : result;
        return value.peers || [];
      },
      stop: async function () {
        if (stopped) return;
        unlisten();
        await Promise.all(queues.values());
        await new Promise(function (resolve) { setTimeout(resolve, 300); });
        await invoke("lan_stop").catch(function () {});
      }
    };
  }
  return { start: start };
})();
