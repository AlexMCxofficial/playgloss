use std::collections::{HashMap, VecDeque};
use std::io::{Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};

const MAX_CONN: usize = 24;
const MAX_PER_IP: usize = 10;
const MAX_PEERS: usize = 8;
const MAX_BODY: usize = 8 * 1024;
const MAX_SEND: usize = 24 * 1024;
const MAX_OUTBOX: usize = 64;
const MAX_HITS: usize = 40;
const MAX_IP_HITS: usize = 150;
const POLL_SECS: u64 = 20;

const ASSETS: [&str; 69] = [
    "/join.html",
    "/quiz-join.html",
    "/js/online/quiz.js",
    "/js/online/quiz-loot.js",
    "/js/probabilities.js",
    "/js/online/room-controls.js",
    "/js/online/quiz-join.js",
    "/js/online/quiz-flight.js",
    "/js/online/chat.js",
    "/js/online/quiz-view.js",
    "/js/online/transport.js",
    "/js/online/rtc.js",
    "/css/style.css",
    "/js/keys.js",
    "/js/theme.js",
    "/js/core/power.js",
    "/js/media.js",
    "/js/wallpaper.js",
    "/js/mkv.js",
    "/js/vendor/mediabunny.min.mjs",
    "/js/vendor/omggif.js",
    "/js/app.js",
    "/js/audio.js",
    "/js/vendor/nacl-fast.min.js",
    "/js/core/wheel.js",
    "/js/core/game.js",
    "/js/core/filter.js",
    "/js/name-style.js",
    "/js/color.js",
    "/js/profile.js",
    "/js/view.js",
    "/js/egg.js",
    "/js/overlays.js",
    "/js/online/proto.js",
    "/js/online/session.js",
    "/js/online/guest.js",
    "/js/online/link.js",
    "/js/join.js",
    "/logo.svg",
    "/img/heart.png",
    "/img/quiz-chest.webp",
    "/img/quiz-chest-open.webp",
    "/img/quiz-fish.webp",
    "/img/quiz-ripples.webp",
    "/img/fish/coelacanth.webp",
    "/img/fish/frenzy.webp",
    "/img/fish/grouper.webp",
    "/img/fish/jelly.webp",
    "/img/fish/koi.webp",
    "/img/fish/perch.webp",
    "/img/fish/ray.webp",
    "/img/fish/sprat.webp",
    "/img/fish/sunfin.webp",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/fonts/fira-code-latin-wght-normal.woff2",
    "/fonts/jetbrains-mono-latin-wght-normal.woff2",
    "/fonts/lato-latin-400-normal.woff2",
    "/fonts/lato-latin-700-normal.woff2",
    "/fonts/lato-latin-900-normal.woff2",
    "/audio/ui_click.wav",
    "/audio/wheel_spin.wav",
    "/audio/wheel_tick.wav",
    "/audio/round_result.wav",
    "/audio/question_open.wav",
    "/audio/answer_correct.wav",
    "/audio/answer_incorrect.wav",
    "/audio/reward.wav",
    "/audio/game_end.wav",
];

struct Peer {
    admitted: bool,
    address: IpAddr,
    out: VecDeque<(u64, String)>,
    next: u64,
    last: Instant,
    hits: VecDeque<Instant>,
}

impl Peer {
    fn new(address: IpAddr) -> Peer {
        Peer { admitted: false, address, out: VecDeque::new(), next: 0, last: Instant::now(), hits: VecDeque::new() }
    }
}

struct Shared {
    ip: Ipv4Addr,
    port: u16,
    running: AtomicBool,
    conns: AtomicUsize,
    quiz_players: usize,
    per_ip: Mutex<HashMap<IpAddr, usize>>,
    ip_hits: Mutex<HashMap<IpAddr, VecDeque<Instant>>>,
    peers: Mutex<HashMap<String, Peer>>,
    closed: Mutex<VecDeque<String>>,
}

#[derive(Default)]
pub struct Hub {
    cur: Mutex<Option<Arc<Shared>>>,
}

struct Req {
    method: String,
    path: String,
    query: String,
    headers: HashMap<String, String>,
    body: Vec<u8>,
}


#[tauri::command]
pub fn lan_start(app: AppHandle, hub: State<'_, Hub>) -> Result<String, String> {
    start(app, &hub, 0)
}

#[tauri::command]
pub fn lan_start_quiz(app: AppHandle, hub: State<'_, Hub>, max_players: usize) -> Result<String, String> {
    let limit = crate::quiz::quiz_capacity();
    if !(1..=limit).contains(&max_players) {
        return Err("Choose a room size within this device’s limit.".to_string());
    }
    start(app, &hub, max_players)
}

fn start(app: AppHandle, hub: &Hub, quiz_players: usize) -> Result<String, String> {
    let mut cur = hub.cur.lock().map_err(|_| "busy".to_string())?;
    if let Some(old) = cur.take() {
        old.running.store(false, Ordering::SeqCst);
        if let Ok(mut p) = old.peers.lock() {
            p.clear();
        }
    }
    let ip = lan_ip().ok_or_else(|| "No local IPv4 address found. Turn on your hotspot, connect to Wi-Fi or choose Internet hosting.".to_string())?;
    let listener = TcpListener::bind((ip, 0u16)).map_err(|e| format!("Could not open a port: {}", e))?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let sh = Arc::new(Shared {
        ip,
        port,
        running: AtomicBool::new(true),
        conns: AtomicUsize::new(0),
        quiz_players,
        per_ip: Mutex::new(HashMap::new()),
        ip_hits: Mutex::new(HashMap::new()),
        peers: Mutex::new(HashMap::new()),
        closed: Mutex::default(),
    });
    let sh2 = Arc::clone(&sh);
    thread::spawn(move || accept_loop(listener, sh2, app));
    *cur = Some(sh);
    Ok(format!("{{\"ip\":\"{}\",\"ips\":[\"{}\"],\"port\":{}}}", ip, ip, port))
}

#[tauri::command]
pub fn lan_stop(hub: State<'_, Hub>) {
    let taken = match hub.cur.lock() {
        Ok(mut g) => g.take(),
        Err(_) => None,
    };
    if let Some(sh) = taken {
        sh.running.store(false, Ordering::SeqCst);
        if let Ok(mut p) = sh.peers.lock() {
            p.clear();
        }
    }
}

fn admit(peers: &mut HashMap<String, Peer>, id: &str, limit: usize) -> Result<(), String> {
    if peers.values().filter(|p| p.admitted).count() >= limit {
        return Err("room full".into());
    }
    let peer = peers.get_mut(id).ok_or("unknown guest")?;
    if peer.admitted || peer.last.elapsed().as_secs() >= 5 {
        return Err("invalid join".into());
    }
    peer.admitted = true;
    Ok(())
}

#[tauri::command]
pub fn lan_admit(hub: State<'_, Hub>, id: String) -> Result<(), String> {
    let sh = current(&hub).ok_or("not hosting")?;
    let mut peers = sh.peers.lock().map_err(|_| "busy")?;
    let limit = if sh.quiz_players > 0 { sh.quiz_players * 2 + 16 } else { MAX_PEERS };
    admit(&mut peers, &id, limit)
}

#[tauri::command]
pub fn lan_send(hub: State<'_, Hub>, id: String, data: String) -> Result<(), String> {
    if !valid_id(&id) || data.is_empty() || data.len() > MAX_SEND || !is_safe_text(&data) {
        return Err("bad message".to_string());
    }
    let sh = current(&hub).ok_or_else(|| "not hosting".to_string())?;
    let mut peers = sh.peers.lock().map_err(|_| "busy".to_string())?;
    let p = peers.get_mut(&id).ok_or_else(|| "unknown guest".to_string())?;
    if !p.admitted || p.out.len() >= MAX_OUTBOX {
        return Err("guest not ready".into());
    }
    p.next += 1;
    let n = p.next;
    p.out.push_back((n, data));
    Ok(())
}

#[tauri::command]
pub fn lan_close(hub: State<'_, Hub>, id: String) {
    if !valid_id(&id) {
        return;
    }
    if let Some(sh) = current(&hub) {
        if let Ok(mut peers) = sh.peers.lock() {
            if peers.remove(&id).is_some() {
                if let Ok(mut closed) = sh.closed.lock() {
                    closed.push_back(id);
                    if closed.len() > 64 { closed.pop_front(); }
                }
            }
        }
    }
}

#[tauri::command]
pub fn lan_status(hub: State<'_, Hub>) -> String {
    let off = "{\"running\":false,\"peers\":[]}".to_string();
    let sh = match current(&hub) {
        Some(s) => s,
        None => return off,
    };
    let peers = match sh.peers.lock() {
        Ok(p) => p,
        Err(_) => return off,
    };
    let list: Vec<String> = peers
        .iter()
        .filter(|(_, p)| p.admitted)
        .map(|(id, p)| format!("{{\"id\":\"{}\",\"idle\":{}}}", id, p.last.elapsed().as_secs()))
        .collect();
    format!(
        "{{\"running\":{},\"ip\":\"{}\",\"port\":{},\"peers\":[{}]}}",
        sh.running.load(Ordering::SeqCst),
        sh.ip,
        sh.port,
        list.join(",")
    )
}

fn current(hub: &Hub) -> Option<Arc<Shared>> {
    match hub.cur.lock() {
        Ok(g) => g.as_ref().cloned(),
        Err(_) => None,
    }
}


pub(crate) fn local_address(ip: Ipv4Addr) -> bool {
    ip.is_private() || ip.is_link_local() || matches!(ip.octets(), [100, 64..=127, _, _])
}

fn lan_ip() -> Option<Ipv4Addr> {
    #[cfg(target_os = "android")]
    if let Some(ip) = android_lan_ip() {
        return Some(ip);
    }

    for target in ["192.168.1.1:9", "192.168.0.1:9", "10.0.0.1:9", "172.16.0.1:9", "8.8.8.8:9"] {
        if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
            if sock.connect(target).is_ok() {
                if let Ok(SocketAddr::V4(a)) = sock.local_addr() {
                    let ip = *a.ip();
                    if local_address(ip) {
                        return Some(ip);
                    }
                }
            }
        }
    }
    None
}

#[cfg(target_os = "android")]
fn android_lan_ip() -> Option<Ipv4Addr> {
    use std::ffi::CStr;
    use std::ptr;

    let mut interfaces = ptr::null_mut();
    // SAFETY: getifaddrs initializes the list on success. Its entries and strings live until freeifaddrs.
    if unsafe { libc::getifaddrs(&mut interfaces) } != 0 {
        return None;
    }
    let mut found = None;
    let mut current = interfaces;
    while !current.is_null() {
        // SAFETY: current is an entry in the list. The family check precedes the IPv4 cast.
        let iface = unsafe { &*current };
        current = iface.ifa_next;
        if iface.ifa_addr.is_null() || iface.ifa_name.is_null() ||
            iface.ifa_flags & libc::IFF_UP as u32 == 0 ||
            unsafe { (*iface.ifa_addr).sa_family } as i32 != libc::AF_INET {
            continue;
        }
        let name = unsafe { CStr::from_ptr(iface.ifa_name) }.to_bytes();
        let address = unsafe { &*iface.ifa_addr.cast::<libc::sockaddr_in>() };
        let ip = Ipv4Addr::from(address.sin_addr.s_addr.to_ne_bytes());
        if !local_address(ip) {
            continue;
        }
        let priority = if [b"ap".as_slice(), b"softap", b"swlan", b"sap", b"wifi_ap", b"wlan_ap"].iter().any(|p| name.starts_with(p)) {
            3
        } else if name.starts_with(b"wlan") {
            2
        } else if name.starts_with(b"eth") || name.starts_with(b"rndis") {
            1
        } else if [b"rmnet".as_slice(), b"ccmni", b"pdp", b"wwan"].iter().any(|p| name.starts_with(p)) {
            0
        } else {
            continue;
        };
        if found.map_or(true, |(best, _)| priority > best) {
            found = Some((priority, ip));
        }
    }
    // SAFETY: interfaces is the unchanged head returned by getifaddrs.
    unsafe { libc::freeifaddrs(interfaces) };
    found.map(|(_, ip)| ip)
}

fn allowed_peer(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(v) => local_address(*v) || v.is_loopback(),
        IpAddr::V6(_) => false,
    }
}


fn accept_loop(listener: TcpListener, sh: Arc<Shared>, app: AppHandle) {
    let max_conn = if sh.quiz_players > 0 { sh.quiz_players * 2 + MAX_CONN } else { MAX_CONN };
    let max_per_ip = if sh.quiz_players > 0 { sh.quiz_players + MAX_PER_IP } else { MAX_PER_IP };
    while sh.running.load(Ordering::SeqCst) {
        match listener.accept() {
            Ok((mut stream, addr)) => {
                let ip = addr.ip();
                if !allowed_peer(&ip) {
                    continue;
                }
                if sh.conns.load(Ordering::SeqCst) >= max_conn {
                    reply(&mut stream, 503, "text/plain", b"", &[]);
                    continue;
                }
                let too_many = match sh.per_ip.lock() {
                    Ok(mut m) => {
                        let c = m.entry(ip).or_insert(0);
                        if *c >= max_per_ip {
                            true
                        } else {
                            *c += 1;
                            false
                        }
                    }
                    Err(_) => true,
                };
                if too_many {
                    reply(&mut stream, 429, "text/plain", b"", &[]);
                    continue;
                }
                sh.conns.fetch_add(1, Ordering::SeqCst);
                let sh2 = Arc::clone(&sh);
                let app2 = app.clone();
                let worker = thread::Builder::new().spawn(move || {
                    handle(stream, ip, &sh2, &app2);
                    release_connection(&sh2, ip);
                });
                if worker.is_err() {
                    release_connection(&sh, ip);
                }
            }
            Err(_) => thread::sleep(Duration::from_millis(40)),
        }
    }
}

fn release_connection(sh: &Shared, ip: IpAddr) {
    sh.conns.fetch_sub(1, Ordering::SeqCst);
    if let Ok(mut m) = sh.per_ip.lock() {
        if let Some(c) = m.get_mut(&ip) {
            *c -= 1;
            if *c == 0 {
                m.remove(&ip);
            }
        }
    }
}

fn handle(mut s: TcpStream, ip: IpAddr, sh: &Arc<Shared>, app: &AppHandle) {
    let _ = s.set_nonblocking(false);
    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = s.set_write_timeout(Some(Duration::from_secs(10)));
    let _ = s.set_nodelay(true);

    let req = match read_request(&mut s) {
        Ok(r) => r,
        Err(code) => {
            reply(&mut s, code, "text/plain", b"", &[]);
            return;
        }
    };

    if !sh.running.load(Ordering::SeqCst) {
        return;
    }
    let me = format!("{}:{}", sh.ip, sh.port);
    let host_ok = req.headers.get("host").map_or(false, |h| h.eq_ignore_ascii_case(&me));
    if !host_ok {
        reply(&mut s, 421, "text/plain", b"", &[]);
        return;
    }
    if let Some(o) = req.headers.get("origin") {
        if !o.eq_ignore_ascii_case(&format!("http://{}", me)) {
            reply(&mut s, 403, "text/plain", b"", &[]);
            return;
        }
    }
    let api = req.path.starts_with("/m/") || req.path.starts_with("/p/");
    let navigate = req.method == "GET" && req.headers.get("sec-fetch-mode").map_or(false, |m| m == "navigate");
    if let Some(f) = req.headers.get("sec-fetch-site") {
        if f != "same-origin" && f != "none" && (api || !navigate) {
            reply(&mut s, 403, "text/plain", b"", &[]);
            return;
        }
    }

    let ip_limit = if sh.quiz_players > 0 { MAX_IP_HITS + sh.quiz_players * 20 } else { MAX_IP_HITS };
    let ok = match sh.ip_hits.lock() {
        Ok(mut m) => {
            let window = Duration::from_secs(10);
            m.retain(|_, q| q.back().is_some_and(|last| last.elapsed() < window));
            hit(m.entry(ip).or_insert_with(VecDeque::new), ip_limit, window)
        }
        Err(_) => false,
    };
    if !ok {
        reply(&mut s, 429, "text/plain", b"", &[]);
        return;
    }

    if req.method == "POST" && req.path.starts_with("/m/") {
        post_msg(&mut s, &req, sh, app, ip);
    } else if req.method == "GET" && req.path.starts_with("/p/") {
        poll(&mut s, &req, sh, ip);
    } else if req.method == "GET" {
        match asset(app, &req.path) {
            Some((mime, bytes)) => {
                let csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; frame-src 'none'; object-src 'none'";
                if mime.starts_with("text/html") {
                    reply(&mut s, 200, &mime, &bytes, &[("Content-Security-Policy", csp), ("X-Frame-Options", "DENY"), ("Permissions-Policy", "camera=(), microphone=(), geolocation=()")]);
                } else {
                    reply(&mut s, 200, &mime, &bytes, &[]);
                }
            }
            None => reply(&mut s, 404, "text/plain", b"", &[]),
        }
    } else {
        reply(&mut s, 405, "text/plain", b"", &[]);
    }
}

fn post_msg(s: &mut TcpStream, req: &Req, sh: &Arc<Shared>, app: &AppHandle, ip: IpAddr) {
    let cid = &req.path[3..];
    let data = std::str::from_utf8(&req.body).unwrap_or("");
    if !valid_id(cid) || data.is_empty() || !is_safe_text(data) {
        reply(s, 400, "text/plain", b"", &[]);
        return;
    }
    let mut first = false;
    let code: u16 = match sh.peers.lock() {
        Ok(mut peers) => {
            peers.retain(|_, p| p.last.elapsed().as_secs() < if p.admitted { 90 } else { 5 });
            first = !peers.contains_key(cid);
            if !sh.running.load(Ordering::SeqCst) {
                503
            } else if first && peers.values().filter(|p| !p.admitted).count() >= sh.quiz_players + MAX_CONN {
                429
            } else if first && sh.closed.lock().map_or(true, |ids| ids.iter().any(|id| id == cid)) {
                403
            } else {
                let p = peers.entry(cid.to_string()).or_insert_with(|| Peer::new(ip));
                if !first && !p.admitted {
                    429
                } else if p.address != ip {
                    403
                } else if hit(&mut p.hits, MAX_HITS, Duration::from_secs(10)) {
                    p.last = Instant::now();
                    204
                } else {
                    429
                }
            }
        }
        Err(_) => 503,
    };
    if code == 204 {
        if app.emit("lan-msg", format!("{{\"id\":\"{}\",\"data\":\"{}\",\"first\":{}}}", cid, data, first)).is_err() {
            reply(s, 503, "text/plain", b"", &[]);
            return;
        }
    }
    reply(s, code, "text/plain", b"", &[]);
}

fn poll(s: &mut TcpStream, req: &Req, sh: &Arc<Shared>, ip: IpAddr) {
    let cid = &req.path[3..];
    if !valid_id(cid) {
        reply(s, 400, "text/plain", b"", &[]);
        return;
    }
    let after: u64 = req
        .query
        .split('&')
        .find_map(|kv| kv.strip_prefix("a="))
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let end = Instant::now() + Duration::from_secs(POLL_SECS);
    loop {
        let mut status: u16 = 0;
        let mut body = String::new();
        match sh.peers.lock() {
            Ok(mut peers) => match peers.get_mut(cid) {
                None => status = 404,
                Some(p) if p.address != ip => status = 403,
                Some(p) => {
                    if !p.admitted {
                        if p.last.elapsed().as_secs() >= 5 { status = 403; }
                    } else if after > p.next {
                        status = 400;
                    } else {
                        p.last = Instant::now();
                        while p.out.front().is_some_and(|(n, _)| *n <= after) {
                            p.out.pop_front();
                        }
                        let mut bytes = 64;
                        let items: Vec<_> = p.out.iter().take_while(|it| {
                            bytes += it.1.len() + 3;
                            bytes <= 64 * 1024
                        }).collect();
                        if let Some(lastit) = items.last() {
                            let list: Vec<String> = items.iter().map(|it| format!("\"{}\"", it.1)).collect();
                            body = format!("{{\"n\":{},\"m\":[{}]}}", lastit.0, list.join(","));
                            status = 200;
                        }
                    }
                }
            },
            Err(_) => status = 503,
        }
        if status != 0 {
            reply(s, status, "application/json", body.as_bytes(), &[]);
            return;
        }
        if !sh.running.load(Ordering::SeqCst) || Instant::now() >= end {
            let empty = format!("{{\"n\":{},\"m\":[]}}", after);
            reply(s, 200, "application/json", empty.as_bytes(), &[]);
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
}

fn asset(app: &AppHandle, path: &str) -> Option<(String, Vec<u8>)> {
    let wanted = if path == "/" { "/join.html" } else { path };
    let name = ASSETS.iter().find(|a| a.eq_ignore_ascii_case(wanted))?;
    let resolver = app.asset_resolver();
    let found = resolver
        .get(name.to_string())
        .or_else(|| resolver.get(name.trim_start_matches('/').to_string()))?;
    let mime = if name.ends_with(".mjs") {
        "text/javascript".into()
    } else if name.ends_with(".woff2") {
        "font/woff2".into()
    } else if name.ends_with(".webp") {
        "image/webp".into()
    } else {
        found.mime_type
    };
    Some((mime, found.bytes))
}


fn valid_id(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

fn is_safe_text(s: &str) -> bool {
    s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.')
}

fn hit(q: &mut VecDeque<Instant>, limit: usize, window: Duration) -> bool {
    let now = Instant::now();
    while q.front().map_or(false, |t| now.duration_since(*t) > window) {
        q.pop_front();
    }
    if q.len() >= limit {
        return false;
    }
    q.push_back(now);
    true
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    hay.windows(needle.len()).position(|w| w == needle)
}

fn read_request(s: &mut impl Read) -> Result<Req, u16> {
    let deadline = Instant::now() + Duration::from_secs(10);
    let mut buf: Vec<u8> = Vec::with_capacity(1024);
    let mut tmp = [0u8; 1024];
    let head_end = loop {
        if let Some(p) = find(&buf, b"\r\n\r\n") {
            if p + 4 > 8192 { return Err(431); }
            break p + 4;
        }
        if buf.len() >= 8192 {
            return Err(431);
        }
        if Instant::now() >= deadline { return Err(408); }
        match s.read(&mut tmp) {
            Ok(0) => return Err(400),
            Ok(n) => buf.extend_from_slice(&tmp[..n]),
            Err(_) => return Err(408),
        }
    };
    let head = std::str::from_utf8(&buf[..head_end]).map_err(|_| 400u16)?;
    let mut lines = head.split("\r\n");
    let first = lines.next().unwrap_or("");
    let mut parts = first.split(' ');
    let method = parts.next().unwrap_or("").to_string();
    let target = parts.next().unwrap_or("").to_string();
    let version = parts.next().unwrap_or("");
    if !matches!(version, "HTTP/1.0" | "HTTP/1.1") || parts.next().is_some()
        || !target.starts_with('/') || target.len() > 300 || target.bytes().any(|b| b.is_ascii_control()) {
        return Err(400);
    }
    let mut headers: HashMap<String, String> = HashMap::new();
    for (index, line) in lines.enumerate() {
        if line.is_empty() { break; }
        if index >= 40 { return Err(431); }
        let (key, value) = line.split_once(':').ok_or(400u16)?;
        if key.is_empty() || !key.bytes().all(|b| b.is_ascii_alphanumeric() || b"!#$%&'*+-.^_`|~".contains(&b))
            || value.bytes().any(|b| b.is_ascii_control() && b != b'\t') {
            return Err(400);
        }
        let key = key.to_ascii_lowercase();
        if matches!(key.as_str(), "host" | "content-length" | "origin" | "sec-fetch-site" | "sec-fetch-mode")
            && headers.contains_key(&key) {
            return Err(400);
        }
        headers.insert(key, value.trim().to_string());
    }
    if headers.contains_key("transfer-encoding") { return Err(400); }
    let len = match headers.get("content-length") {
        Some(s) if s.bytes().all(|b| b.is_ascii_digit()) => s.parse::<usize>().map_err(|_| 400u16)?,
        Some(_) => return Err(400),
        None => 0,
    };
    if len > MAX_BODY {
        return Err(413);
    }
    let mut body: Vec<u8> = buf[head_end..].to_vec();
    while body.len() < len {
        if Instant::now() >= deadline { return Err(408); }
        match s.read(&mut tmp) {
            Ok(0) => return Err(400),
            Ok(n) => body.extend_from_slice(&tmp[..n]),
            Err(_) => return Err(408),
        }
        if body.len() > MAX_BODY {
            return Err(413);
        }
    }
    body.truncate(len);
    let (path, query) = match target.split_once('?') {
        Some((p, q)) => (p.to_string(), q.to_string()),
        None => (target.clone(), String::new()),
    };
    Ok(Req { method, path, query, headers, body })
}

fn reply(s: &mut TcpStream, code: u16, ctype: &str, body: &[u8], extra: &[(&str, &str)]) {
    let text = match code {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        408 => "Request Timeout",
        413 => "Payload Too Large",
        421 => "Misdirected Request",
        429 => "Too Many Requests",
        431 => "Request Header Fields Too Large",
        503 => "Service Unavailable",
        _ => "Error",
    };
    let mut head = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n",
        code,
        text,
        ctype,
        body.len()
    );
    for (k, v) in extra {
        head.push_str(&format!("{}: {}\r\n", k, v));
    }
    head.push_str("\r\n");
    let _ = s.write_all(head.as_bytes());
    if !body.is_empty() {
        let _ = s.write_all(body);
    }
    let _ = s.flush();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_admitted_peers_count_toward_capacity() {
        let mut peers = HashMap::new();
        for n in 0..=MAX_PEERS {
            peers.insert(n.to_string(), Peer::new(Ipv4Addr::LOCALHOST.into()));
        }
        assert!(admit(&mut peers, "missing", MAX_PEERS).is_err());
        let mut expired = Peer::new(Ipv4Addr::LOCALHOST.into());
        expired.last -= Duration::from_secs(6);
        peers.insert("expired".into(), expired);
        assert!(admit(&mut peers, "expired", MAX_PEERS).is_err());
        for n in 0..MAX_PEERS {
            assert!(admit(&mut peers, &n.to_string(), MAX_PEERS).is_ok());
        }
        assert!(admit(&mut peers, &MAX_PEERS.to_string(), MAX_PEERS).is_err());
    }

    #[test]
    fn request_framing() {
        fn parse(headers: &str) -> Result<Req, u16> {
            let request = format!("POST /m/id HTTP/1.1\r\nHost: 10.0.0.1:1234\r\n{headers}\r\n\r\nabc");
            read_request(&mut request.as_bytes())
        }
        assert_eq!(parse("Content-Length: 3").unwrap().body, b"abc");
        for bad in [
            "HOST: other", "Origin: one\r\norigin: two", "Content-Length: 3\r\nContent-Length: 1",
            "Content-Length: +3", "Content-Length: 4", "Transfer-Encoding: chunked", "Broken header",
        ] {
            assert!(matches!(parse(bad), Err(400)));
        }
        assert!(matches!(parse("Content-Length: 8193"), Err(413)));
        assert!(matches!(parse(&format!("X-Pad: {}", "a".repeat(8192))), Err(431)));
    }
}