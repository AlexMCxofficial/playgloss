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
      var next = (queues.get(id) || Promise.resolve(true)).then(async function (ok) {
        if (!ok) return false;
        try {
          await invoke(command, args);
          return true;
        } catch (err) {
          if (command === "lan_send") {
            try { await invoke("lan_close", { id }); } catch (closeError) {
              if (!stopped) options.onClosed("Could not close a failed LAN connection.");
              return false;
            }
            if (!stopped) options.lost(id);
          }
          return false;
        }
      });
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
      listen("lan-msg", async function ({ id, data, first }) {
        if (typeof data !== "string") return;
        if (first) {
          if (!Proto.hostReadHello(options.key, data)) return queue(id, "lan_close", { id });
          try { await invoke("lan_admit", { id }); } catch (err) { return queue(id, "lan_close", { id }); }
        }
        if (!stopped) options.receive(id, data);
      });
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
      send: function (id, data) { if (!stopped) queue(id, "lan_send", { id, data }); },
      drop: function (id) {
        setTimeout(function () { if (!stopped) queue(id, "lan_close", { id }); }, 2500);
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
  return { start };
})();