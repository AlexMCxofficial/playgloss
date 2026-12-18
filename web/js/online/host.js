var Host = (function () {
  "use strict";
  function Host(o) {
    this.o = o;
    this.session = null;
    this.running = false;
  }

  Host.prototype.start = async function () {
    var me = this;
    me.K = me.o.K || Proto.newKey();
    me.session = new Session.Host({
      Proto, Filter: me.o.cfg.nameFilter, profiles: PGProfile, profile: me.o.cfg.profile,
      password: me.o.cfg.password, lateJoin: me.o.cfg.lateJoin, canTake: me.o.ui.canTake,
      hasFinished: me.o.ui.hasFinished, K: me.K,
      send: function (id, text) { me.transport.send(id, text); },
      drop: function (id) { me.transport.drop(id); },
      onEvent: function (e) { me.onSessionEvent(e); },
      onAction: function (seat, a) { me.o.ui.onAction(seat, a); },
      rnd: me.o.rnd || function () { return nacl.randomBytes(12); }
    });
    if (me.o.cfg.run) me.session.setRules(me.o.cfg.run);
    me.session.setSeats(me.o.cfg.seats);
    try {
      me.transport = await PGHostTransport.start({
        key: me.K, page: "join.html", server: me.o.cfg.server, limit: 12,
        receive: function (id, text) { if (me.session && me.transport) me.session.receive(id, text); },
        lost: function (id) { if (me.session && me.transport) me.onRelayClose(id); },
        onClosed: function (message) { if (me.running) me.stop(message); }
      });
      me.running = true;
      me.statusTimer = setInterval(function () { me.pollStatus(); }, 5000);
      me.o.ui.onLobbyUpdate(me.session.seats, "lobby");
      return me.transport;
    } catch (err) {
      if (me.running) await me.stop();
      me.session = null;
      throw err;
    }
  };

  Host.prototype.onRelayClose = function (id) {
    var me = this;
    var c = me.session.conns[id];
    if (!c) return;
    if (c.state !== "ok" || c.seat < 0) {
      me.session.kick(id, "Connection closed");
      return;
    }
    if (c.away) return;
    c.away = true;
    me.o.ui.onLobbyUpdate(me.session.seats, me.session.phase);
  };

  Host.prototype.pollStatus = function () {
    var me = this;
    if (!me.running) return;
    var session = me.session, guests = Object.values(session.conns);
    Promise.resolve(me.transport.status()).then(function (peers) {
      if (!me.running || session !== me.session) return;
      var changed = false;
      var idle = new Map(peers.map(peer => [peer.id, peer.idle]));
      guests.forEach(function (guest) {
        var id = guest.id;
        if (session.conns[id] !== guest) return;
        if (!idle.has(id)) return me.onRelayClose(id);
        if (guest.state !== "ok") {
          if (idle.get(id) > 30) me.session.refuse(id, "The join request expired.");
          return;
        }
        var away = idle.get(id) > 30;
        if (away && guest.seat < 0) return me.onRelayClose(id);
        if (!!guest.away !== away) { guest.away = away; changed = true; }
      });
      if (changed) me.o.ui.onLobbyUpdate(me.session.seats, me.session.phase);
    }).catch(function () {});
  };

  Host.prototype.onSessionEvent = function (e) {
    var me = this;
    if (e.t === "request") {
      me.o.ui.onGuestRequest(e.id, e.name, e.profile);
    } else if (e.t === "lobby") {
      me.o.ui.onLobbyUpdate(me.session.seats, me.session.phase);
      if (me.session.phase === "game" && me.o.ui.onResync) me.o.ui.onResync();
    }
  };

  Host.prototype.approve = function (id, seat) {
    var approved = this.session.approve(id, seat);
    return approved;
  };

  Host.prototype.refuse = function (id, why) {
    this.session.refuse(id, why);
  };

  Host.prototype.kick = function (id) {
    this.session.kick(id, "Removed by the host");
  };

  Host.prototype.startGame = function () {
    this.session.setPhase("game");
    this.o.ui.onGameStart();
  };

  var PRIVATE = ["pu", "q", "egg"];
  Host.prototype.broadcastSnap = function (data, privSeat) {
    var s = this.session;
    if (!s || s.phase !== "game") return;
    Object.keys(s.conns).forEach(function (id) {
      var c = s.conns[id];
      if (c.state !== "ok") return;
      var msg = { t: "snap" };
      for (var k in data) {
        if (PRIVATE.indexOf(k) >= 0 && c.seat !== privSeat) continue;
        msg[k] = data[k];
      }
      s.tell(id, msg);
    });
  };

  Host.prototype.stop = async function (message) {
    if (!this.running) return;
    this.running = false;
    clearInterval(this.statusTimer);
    this.session.closeAll();
    this.session = null;
    if (this.o.cfg.server) await new Promise(function (resolve) { setTimeout(resolve, 300); });
    await this.transport.stop();
    this.o.ui.onStop(message);
  };

  return Host;
})();
if (typeof module !== "undefined" && module.exports) module.exports = Host;
