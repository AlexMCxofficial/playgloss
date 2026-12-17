import { upgrade, accept, forward, disconnect } from "./relay.mjs";
import { DurableObject } from "cloudflare:workers";
import { allowed, apply, failure, headersFor, openRoom, readSignal, roomId, route, signalingOptions } from "./signaling.mjs";

const creationHeader = "X-PlayGloss-Create";
const peerPrefix = "peer:";
const peerKey = id => peerPrefix + id;

async function deleteKeys(tx, keys) {
  const batchSize = 128;
  for (let i = 0; i < keys.length; i += batchSize) await tx.delete(keys.slice(i, i + batchSize));
}

async function readPeers(tx, id) {
  if (!id) return tx.list({ prefix: peerPrefix });
  const key = peerKey(id), peer = await tx.get(key);
  return peer ? new Map([[key, peer]]) : new Map();
}
const reply = ({ status, data }) =>
  new Response(data === undefined ? null : JSON.stringify(data), { status, headers: headersFor(status) });

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    if (!allowed(origin, signalingOptions(env).extraOrigins)) return reply(failure(403, "Origin denied."));
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith("/v2/")) return upgrade(request, env, roomId);
    const response = await signal(request, env, pathname);
    return new Response(response.body, { status: response.status, headers: headersFor(response.status, origin) });
  }
};

async function signal(request, env, pathname) {
  if (env.RELAY_ONLY && pathname !== "/") return reply(failure(410, "Update PlayGloss to use the shared relay."));
  const path = route(request.method, new URL(request.url).pathname);
  if (path.status) return reply(path);
  const headers = new Headers();
  if (request.headers.has("Authorization")) headers.set("Authorization", request.headers.get("Authorization"));
  const id = path.roomId || roomId();
  if (!path.roomId) headers.set(creationHeader, id);
  try { return await env.ROOMS.getByName(id).fetch(new Request("https://room.internal" + pathname, { method: request.method, body: request.body, duplex: "half", headers })); }
  catch { return reply(failure(503, "Signaling is busy. Try again shortly.")); }
}

export class SignalingRoom extends DurableObject {
  webSocketMessage(ws, data) { forward(this.ctx, ws, data); }
  webSocketClose(ws) { disconnect(this.ctx, ws); }
  webSocketError(ws) { disconnect(this.ctx, ws); }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.hostname === "room.internal" && request.headers.get("Upgrade") === "websocket") {
      return accept(this.ctx, url.pathname, roomId);
    }
    const path = route(request.method, new URL(request.url).pathname);
    if (path.status) return reply(path);
    const storage = this.ctx.storage, options = signalingOptions(this.env);
    if (!path.roomId) {
      const { room, response } = openRoom(request.headers.get(creationHeader), options, Date.now());
      await storage.transaction(async tx => {
        await tx.put("room", room.meta);
        await tx.setAlarm(room.meta.expires);
      });
      return reply(response);
    }

    const { method } = request, auth = request.headers.get("Authorization");
    const payload = method === "POST" && path.peerId && auth ? await readSignal(request.body) : null;
    const response = await storage.transaction(async tx => {
      const now = Date.now(), meta = await tx.get("room");
      if (!meta || meta.expires <= now) return failure(404, "The room has closed or the invite has expired.");
      const reserving = method === "POST" && !auth;
      const stored = await readPeers(tx, reserving ? null : path.peerId);
      const peers = new Map(Array.from(stored, ([key, value]) => [key.slice(peerPrefix.length), value]));
      const room = { meta, peers };
      const response = apply(room, { method, auth, peerId: path.peerId, payload }, options, now);
      if (room.meta !== meta) {
        if (room.meta) await tx.put("room", room.meta);
        else await tx.delete("room");
      }
      const removed = Array.from(stored.keys()).filter(key => !peers.has(key.slice(peerPrefix.length)));
      await deleteKeys(tx, removed);
      for (const [id, peer] of peers) if (peer !== stored.get(peerKey(id))) await tx.put(peerKey(id), peer);
      return response;
    });
    return reply(response);
  }

  async alarm() {
    const storage = this.ctx.storage;
    await storage.transaction(async tx => {
      const meta = await tx.get("room");
      if (meta?.expires > Date.now()) {
        await tx.setAlarm(meta.expires);
      } else {
        const peers = await tx.list({ prefix: peerPrefix });
        await deleteKeys(tx, ["room", ...peers.keys()]);
      }
    });
  }
}
