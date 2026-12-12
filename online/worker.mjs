import { DurableObject } from "cloudflare:workers";
import { apply, failure, headersFor, openRoom, readSignal, roomId, route, signalingOptions } from "./signaling.mjs";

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
    const path = route(request.method, new URL(request.url).pathname);
    if (path.status) return reply(path);
    const headers = new Headers(request.headers);
    headers.delete(creationHeader);
    const id = path.roomId || roomId();
    if (!path.roomId) headers.set(creationHeader, id);
    try { return await env.ROOMS.getByName(id).fetch(new Request(request, { headers })); }
    catch { return reply(failure(503, "Signaling is busy. Try again shortly.")); }
  }
};

export class SignalingRoom extends DurableObject {
  async fetch(request) {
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
      // Reservations need the outstanding count. Offer, answer, and cleanup requests for a peer only need that peer's record.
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
