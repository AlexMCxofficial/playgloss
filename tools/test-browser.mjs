import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { createSignalingServer } from "../online/server.mjs";

async function test(server) {
  const key = Proto.newKey(), frame = document.querySelector("iframe");
  let transport, requests = 0;
  const host = new Session.Host({
    Proto, Filter, K: key, rnd: () => nacl.randomBytes(12),
    send: (id, data) => transport.send(id, data), drop: id => transport.drop(id),
    onEvent(event) { if (event.t === "request") host.approve(event.id, 1); }
  });
  host.setSeats([{ name: "Host" }, { name: "Guest", open: true }]);
  localStorage.setItem("playgloss-hide-direct-warning", "1");
  transport = await PGInternet.host({ server, key, page: "join.html", limit: 8,
    receive(id, text) { requests++; host.receive(id, text); } });
  await new Promise(resolve => { frame.onload = resolve; frame.src = transport.invite; });
  const get = id => frame.contentDocument.getElementById(id);
  get("join-name").value = "Mia";
  get("join-go").click();
  for (let i = 0; i < 400 && !get("lobby-seats").textContent.includes("This is you"); i++) {
    await new Promise(resolve => setTimeout(resolve, 100));
    if (/could not|failed|expired/i.test(get("join-status").textContent)) throw Error(get("join-status").textContent);
  }
  if (host.name(1) !== "Mia" || !get("lobby-seats").textContent.includes("This is you")) throw Error("Seat missing");
  frame.contentWindow.dispatchEvent(new Event("focus"));
  await new Promise(resolve => setTimeout(resolve, 500));
  if (requests !== 1) throw Error("Extra seat request");
  await transport.stop();
  const open = page => new Promise(resolve => { frame.onload = resolve; frame.src = page + ".html"; });
  await open("play");
  const { PGQuiz, PGQuizSetup } = frame.contentWindow, settings = PGQuiz.defaults(24, "castle");
  const root = frame.contentDocument.createElement("section");
  PGQuizSetup.draw(root, settings, 24, () => PGQuiz.config(settings, 24));
  root.querySelector("#quiz-setting-1").click();
  const cell = i => root.querySelector(".castle-map").children[i].click();
  cell(0); cell(48);
  root.querySelector(".quiz-team").click();
  cell(32);
  if (String(settings.castles) !== "32,48") throw Error("Moving Castle 1 changed Castle 2");
  cell(48); cell(11);
  if (String(settings.castles) !== "32,11") throw Error("Selecting Castle 2 failed");
  await open("settings");
  for (let i = 0; i < 6; i++) get("build").click();
  if (localStorage.getItem("playgloss-dino")) throw Error("Dino unlocked early");
  get("build").click();
  await open("index");
  if (!get("dino").offsetWidth) throw Error("Dino missing from Home");
  await open("dino");
  if (get("parts").children.length !== 5 || !get("palette").querySelector(".cp")) throw Error("Dino colors missing");
  get("disable").click();
  if (localStorage.getItem("playgloss-dino") === "1") throw Error("Dino still enabled");
}

const origins = [], signal = createSignalingServer({ extraOrigins: origins, stunUrls: [] });
async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}
const endpoint = await listen(signal);
const scripts = ["vendor/nacl-fast.min", "core/filter", "core/power", "online/proto", "online/session", "online/rtc"];
const page = '<!doctype html><meta charset="utf-8"><iframe></iframe>' + scripts.map(s => '<script src="js/' + s + '.js"></script>').join("") +
  '<script>(' + test + ')("' + endpoint + '").then(()=>fetch("/pass"),e=>fetch("/fail",{method:"POST",body:e.message}))</script>';
let finish;
const result = new Promise(resolve => { finish = resolve; });
const site = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (req.headers.host !== "127.0.0.1:" + site.address().port) return res.writeHead(403).end();
  if (path === "/fail") req.once("data", data => console.error(JSON.stringify(String(data).slice(0,200))));
  if (path === "/pass" || path === "/fail") { res.end(); return finish(path === "/pass"); }
  if (path === "/") return res.writeHead(200, { "Content-Type": "text/html" }).end(page);
  if (!/^\/[\w/-]+(?:\.min)?\.(js|html|css|woff2|png|svg|wav)$/.test(path)) return res.writeHead(404).end();
  try {
    const data = readFileSync(new URL("../web" + path, import.meta.url));
    res.writeHead(200, { "Content-Type": path.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/" + path.split(".").pop() }).end(data);
  } catch { res.writeHead(404).end(); }
});
const origin = await listen(site);
origins.push(origin);
const profile = mkdtempSync(join(tmpdir(), "pg-browser-"));
const browser = process.argv[2] || "firefox";
const args = /firefox|librewolf/.test(browser) ? ["-headless", "-no-remote", "-profile", profile] :
  ["--headless", "--no-first-run", "--disable-background-networking", "--user-data-dir=" + profile];
const child = spawn(browser, [...args, origin], { stdio: "ignore" });
child.on("error", err => { console.error(err.message); finish(false); });
child.on("exit", () => finish(false));
const timer = setTimeout(() => finish(false), 50000);
const passed = await result;
clearTimeout(timer);
if (child.pid && child.exitCode === null && !child.signalCode) {
  const done = once(child, "exit");
  child.kill();
  await done;
}
for (const server of [site, signal]) { server.close(); server.closeAllConnections(); }
rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
if (!passed) throw Error("Browser checks failed");
console.log("ok  real WebRTC, encrypted join, approval, seat, tab focus, castle placement and Dino Run");