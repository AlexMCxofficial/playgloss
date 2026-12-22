import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { disconnect, forward, relayRoute } from "./relay.mjs";
import { allowed, roomId } from "./signaling.mjs";

const rooms = new Map();
const wsServer = new WebSocketServer({ noServer: true, maxPayload: 24609, clientTracking: false });
const origins = (process.env.PLAYGLOSS_ORIGINS || "").split(",").map(value => value.trim());
const server = createServer((req, res) => res.writeHead(404).end());

server.on("upgrade", (req, socket, head) => {
  const origin = req.headers.origin;
  if (!origin || !allowed(origin, origins)) return socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
  const match = relayRoute.exec((req.url || "").replace(/^\/relay(?=\/v2\/relay)/, ""));
  if (!match) return socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
  const host = !match[1];
  const id = match[1] || roomId();
  const peers = host ? new Map() : rooms.get(id);
  if (!peers) return socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
  if ((host && rooms.size >= 100) || peers.size >= 265) {
    return socket.end("HTTP/1.1 429 Too Many Requests\r\n\r\n");
  }

  wsServer.handleUpgrade(req, socket, head, ws => {
    const tag = host ? "host" : roomId();
    const peer = {
      get readyState() { return ws.readyState; },
      close(code, reason) { ws.close(code, reason); },
      send(message) {
        if (ws.bufferedAmount > 1024 * 1024) throw new Error("Relay send queue is full");
        ws.send(message);
      }
    };
    const context = {
      getTags: () => [tag],
      getWebSockets: key => key ? [peers.get(key)].filter(Boolean) : Array.from(peers.values())
    };
    if (host) rooms.set(id, peers);
    peers.set(tag, peer);
    ws.on("error", () => ws.terminate());
    ws.once("close", () => {
      peers.delete(tag);
      if (host) rooms.delete(id);
      disconnect(context, peer);
    });
    ws.on("message", (data, binary) => forward(context, peer, binary ? null : data.toString()));
    peer.send("ready:" + id);
  });
});

server.listen(Number(process.env.PORT || 8788), "127.0.0.1", () => {
  console.log(`PlayGloss relay listening on ${server.address().port}`);
});
