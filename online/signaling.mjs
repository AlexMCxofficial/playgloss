import { Buffer } from "node:buffer";
import { createHmac, randomBytes } from "node:crypto";

const roomLease = 90_000;
const negotiationLease = 40_000;
const signalLimit = 64 * 1024;
const maxRoomPlayers = 128;
const routePattern = /^\/v1\/rooms(?:\/([a-f0-9]{32})(?:\/([a-f0-9]{32}))?)?$/;
const origins = ["https://playgloss.pages.dev", "https://alexmcxofficial.github.io",
  "tauri://localhost", "https://tauri.localhost", "http://tauri.localhost"];

export function allowed(origin, extra = []) {
  return origin == null || origins.includes(origin) ||
    (origin !== "null" && origin !== "*" && !!origin && extra.includes(origin));
}
const token = () => randomBytes(32).toString("base64url");

export const roomId = () => randomBytes(16).toString("hex");
export const result = (status, data) => ({ status, data });
export const failure = (status, message) => result(status, { error: message });

export function signalingOptions(env) {
  return {
    extraOrigins: env.PLAYGLOSS_ORIGINS?.split(",").map(s => s.trim()),
    stunUrls: env.PLAYGLOSS_STUN_URLS?.split(",").filter(Boolean),
    turnUrls: env.PLAYGLOSS_TURN_URLS?.split(",").filter(Boolean),
    turnSecret: env.PLAYGLOSS_TURN_SECRET
  };
}

function iceServers({ stunUrls = ["stun:stun.l.google.com:19302"], turnUrls = [], turnSecret }, now) {
  const urls = turnUrls.map(url => url.trim()).filter(url => /^turns?:/i.test(url));
  if (turnSecret && urls.length) {
    const username = Math.floor(now / 1000 + 3600) + ":" + roomId();
    const credential = createHmac("sha1", turnSecret).update(username).digest("base64");
    return [{ urls, username, credential }];
  }
  return stunUrls.length ? [{ urls: stunUrls }] : [];
}

export function route(method, path) {
  if (method === "GET" && path === "/") return result(200, { service: "PlayGloss signaling", status: "ok" });
  const match = routePattern.exec(path);
  if (!match) return failure(404, "Signaling route not found.");
  if (method === "OPTIONS") return result(204);
  if (!match[1] && method !== "POST") return failure(405, "Method not allowed.");
  return { roomId: match[1], peerId: match[2] };
}

export function headersFor(status, origin) {
  const commonHeaders = { "Cache-Control": "no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" };
  if (origin) commonHeaders["Access-Control-Allow-Origin"] = origin;
  if (status !== 204) return { ...commonHeaders, "Content-Type": "application/json; charset=utf-8" };
  return {
    ...commonHeaders,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600"
  };
}

export async function readSignal(body) {
  let length = 0;
  const chunks = [];
  for await (const chunk of body || []) {
    length += chunk.length;
    if (length > signalLimit) return failure(413, "Signaling message is too large.");
    chunks.push(chunk);
  }
  try {
    const record = JSON.parse(Buffer.concat(chunks));
    return typeof record?.signal === "string" && record.signal.length ? { signal: record.signal } : failure(400, "Missing signal.");
  } catch { return failure(400, "Invalid JSON."); }
}

export function openRoom(id, options, now) {
  const meta = { secret: token(), expires: now + roomLease };
  return {
    room: { meta, peers: new Map() },
    response: result(201, { roomId: id, secret: meta.secret, iceServers: iceServers(options, now) })
  };
}

export function apply(room, { method, auth, peerId, payload }, options, now) {
  if (!room?.meta || now >= room.meta.expires) return failure(404, "The room has closed or the invite has expired.");
  for (const [id, peer] of room.peers) if (now >= peer.expires) room.peers.delete(id);

  const host = auth === "Bearer " + room.meta.secret;
  if (!peerId) {
    if (!host) return failure(403, "Invalid room credentials.");
    if (method === "DELETE") {
      room.meta = null;
      room.peers.clear();
      return result(200, {});
    }
    if (method !== "GET") return failure(405, "Method not allowed.");
    room.meta = { ...room.meta, expires: now + roomLease };
    const offers = [];
    for (const [id, peer] of room.peers) if (peer.offer) offers.push({ id, offer: peer.offer });
    return result(200, { offers });
  }

  const peer = room.peers.get(peerId);
  if (method === "POST" && !auth) {
    if (peer) return failure(409, "That connection already exists.");
    if (room.peers.size >= (options.maxPeers ?? maxRoomPlayers) * 2 + 8) return failure(503, "The room is busy. Try again shortly.");
    const secret = token();
    room.peers.set(peerId, { secret, expires: now + negotiationLease });
    return result(201, { secret, iceServers: iceServers(options, now) });
  }
  if (!peer) return failure(404, "The connection has expired.");
  if (!host && auth !== "Bearer " + peer.secret) return failure(403, "Invalid connection credentials.");
  if (method === "DELETE") {
    room.peers.delete(peerId);
    return result(200, {});
  }
  if (method === "GET" && !host) return result(200, { answer: peer.answer });
  if (method === "POST") {
    if (payload.status) return payload;
    if (host && !peer.offer) return failure(409, "No pending offer.");
    if (!host && (peer.offer || peer.answer)) return failure(409, "An offer already exists.");
    room.peers.set(peerId, host ? { ...peer, offer: null, answer: payload.signal } : { ...peer, offer: payload.signal });
    return result(200, {});
  }
  return failure(405, "Method not allowed.");
}
