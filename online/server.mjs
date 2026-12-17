import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { allowed, apply, failure, headersFor, openRoom, readSignal, roomId, route, signalingOptions } from "./signaling.mjs";

export function createSignalingServer(options = {}) {
  const rooms = new Map();

  function reap(now) {
    for (const [id, room] of rooms) if (now >= room.meta.expires) rooms.delete(id);
  }

  async function handle(req) {
    const { method } = req;
    const path = route(method, new URL(req.url, "http://localhost").pathname);
    if (path.status) return path;
    if (!path.roomId) {
      const now = Date.now();
      reap(now);
      if (rooms.size >= (options.maxRooms ?? 100)) return failure(503, "Signaling is busy. Try again shortly.");
      const id = roomId(), { room, response } = openRoom(id, options, now);
      rooms.set(id, room);
      return response;
    }
    const auth = req.headers.authorization;
    const payload = method === "POST" && path.peerId && auth ? await readSignal(req) : null;
    const room = rooms.get(path.roomId);
    const response = apply(room, { method, auth, peerId: path.peerId, payload }, options, Date.now());
    if (room && !room.meta) rooms.delete(path.roomId);
    return response;
  }

  const server = createServer(async (req, res) => {
    const origin = req.headers.origin;
    const accepted = allowed(origin, options.extraOrigins);
    const response = accepted ? await handle(req).catch(() => failure(500, "Signaling failed."))
      : failure(403, "Origin denied.");
    if (res.destroyed || res.headersSent) return;
    for (const [name, value] of Object.entries(headersFor(response.status, accepted && origin))) res.setHeader(name, value);
    res.writeHead(response.status).end(response.data === undefined ? undefined : JSON.stringify(response.data));
  });
  server.requestTimeout = 15_000;
  const cleanup = setInterval(() => reap(Date.now()), 30_000);
  cleanup.unref();
  server.once("close", () => clearInterval(cleanup));
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const env = process.env;
  const port = Number(env.PORT || 8787);
  createSignalingServer(signalingOptions(env))
    .listen(port, env.HOST || "127.0.0.1", () => console.log("PlayGloss signaling is listening on port " + port));
}
