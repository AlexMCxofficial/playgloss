// Traditional room controller. MIT License (see LICENSE).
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
      Proto: Proto, Filter: me.o.cfg.nameFilter, profiles: PGProfile, profile: me.o.cfg.profile,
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
        onClosed: function () { if (me.running) me.stop(); }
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
      if (me.o.cfg.server) me.session.kick(id, "Connection closed");
      return;
    }
    c.away = true;
    me.o.ui.onLobbyUpdate(me.session.seats, me.session.phase);
  };

  Host.prototype.pollStatus = function () {
    var me = this;
    if (!me.running) return;
    Promise.resolve(me.transport.status()).then(function (peers) {
      if (!me.running || !me.session) return;
      var changed = false;
      peers.forEach(function (peer) {
        var guest = me.session.conns[peer.id];
        if (!guest) return;
        if (guest.state !== "ok") {
          if (peer.idle > 30) me.session.refuse(peer.id, "The join request expired.");
          return;
        }
        var away = peer.idle > 30;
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

  // Called by the UI whenever the game changes. data = { g, sd, msg, busy, spin, egg, drawOffer, pu, q }.
  // The player's overlays go only to the guest in the active seat.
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

  Host.prototype.stop = async function () {
    if (!this.running) return;
    this.running = false;
    clearInterval(this.statusTimer);
    this.session.closeAll();
    this.session = null;
    if (this.o.cfg.server) await new Promise(function (resolve) { setTimeout(resolve, 300); });
    await this.transport.stop();
    this.o.ui.onStop();
  };

  return Host;
})();
if (typeof module !== "undefined" && module.exports) module.exports = Host;
