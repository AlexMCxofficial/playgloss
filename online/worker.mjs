import { DurableObject } from "cloudflare:workers";
import { apply, failure, headersFor, openRoom, readSignal, roomId, route, signalingOptions } from "./signaling.mjs";

const creationHeader = "X-PlayGloss-Create";
const peerPrefix = "peer:";
const peerKey = id => peerPrefix + id;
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
      const stored = await tx.list({ prefix: peerPrefix });
      const peers = new Map(Array.from(stored, ([key, value]) => [key.slice(peerPrefix.length), value]));
      const room = { meta, peers };
      const response = apply(room, { method, auth, peerId: path.peerId, payload }, options, now);
      if (room.meta !== meta) {
        if (room.meta) await tx.put("room", room.meta);
        else await tx.delete("room");
      }
      const removed = Array.from(stored.keys()).filter(key => !peers.has(key.slice(peerPrefix.length)));
      if (removed.length) await tx.delete(removed);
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
        await tx.delete(["room", ...peers.keys()]);
      }
    });
  }
}
