// The host socket itself owns the room. Only a fresh random room can get a host.
// Socket tags survive hibernation. No player metadata or messages go to storage.
export const relayRoute = /^\/v2\/relay(?:\/([a-f0-9]{32}))?$/;
const opaque = /^[A-Za-z0-9_-]{54,24576}$/;

export async function upgrade(request, env, randomId) {
  const url = new URL(request.url);
  const match = relayRoute.exec(url.pathname);
  if (!match || url.search || request.method !== "GET" ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response(null, { status: 400 });
  const room = match[1] || randomId();
  const role = match[1] ? "guest" : "host";
  // Rebuild the request so no client headers, cookies or cf metadata are passed on.
  try {
    return await env.ROOMS.getByName("relay:" + room).fetch("https://room.internal/" + role + "/" + room,
      { headers: { Upgrade: "websocket" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}

function socket(ctx, tag) {
  return ctx.getWebSockets(tag).find(ws => ws.readyState === 1);
}

export function accept(ctx, path, randomId) {
  const [, role, room] = path.split("/");
  const host = role === "host";
  if (host ? ctx.getWebSockets().length : !socket(ctx, "host")) return new Response(null, { status: 404 });
  if (ctx.getWebSockets().length >= 265) return new Response(null, { status: 429 });
  const [client, server] = Object.values(new WebSocketPair());
  ctx.acceptWebSocket(server, [host ? "host" : randomId()]);
  server.send("ready:" + room);
  return new Response(null, { status: 101, webSocket: client });
}

function close(ws) {
  try { ws.close(1008, "Relay closed"); } catch {}
}

export function forward(ctx, ws, data) {
  if (typeof data !== "string" || data.length > 24609) return close(ws);
  const [tag] = ctx.getTags(ws);
  try {
    if (data === "ping") return ws.send("pong");
    if (tag === "host") {
      const id = data.slice(0, 32), body = data.slice(33);
      if (!/^[a-f0-9]{32}$/.test(id) || data[32] !== ":" || (body && !opaque.test(body))) return close(ws);
      const target = socket(ctx, id);
      if (target) {
        try { if (body) target.send(body); else close(target); }
        catch { close(target); }
      }
    } else {
      const host = socket(ctx, "host");
      if (!host || data.length > 8192 || !opaque.test(data)) return close(ws);
      host.send(tag + ":" + data);
    }
  } catch { close(ws); }
}

export function disconnect(ctx, ws) {
  const [tag] = ctx.getTags(ws);
  if (tag === "host") {
    for (const peer of ctx.getWebSockets()) if (peer !== ws) close(peer);
  } else {
    try { socket(ctx, "host")?.send(tag + ":"); } catch {}
  }
  close(ws);
}
