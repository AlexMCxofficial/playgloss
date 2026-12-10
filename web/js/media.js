// Local artwork storage and playback. MIT License.
var PGMedia = (function () {
  "use strict";
  var LIMIT = 15, MAX = 32 * 1024 * 1024, PREVIEW_FRAMES = 6, PREVIEW_SECONDS = 1.5;
  var types = { gif: "image/gif", mp3: "audio/mpeg", mp4: "video/mp4", mkv: "video/x-matroska", webm: "video/webm" };
  var ACCEPT = ".gif,.mp3,.mp4,.mkv,.webm";
  var HELP = "GIF (preferred), MP4, MKV and WebM show motion. MP3 plays audio in Preview. Playback loops through the first 15 seconds. Video codecs depend on your browser or app.";
  var database;
  function files(write, operation) {
    if (!database) database = new Promise(function (resolve, reject) {
      var request = indexedDB.open("playgloss-media", 1);
      request.onupgradeneeded = function () { request.result.createObjectStore("files"); };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { database = null; reject(request.error); }; // let the next call try again
    });
    return database.then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction("files", write ? "readwrite" : "readonly"), store = tx.objectStore("files");
        var result;
        tx.oncomplete = function () { resolve(result); };
        tx.onabort = function () { reject(tx.error || new Error("Storage is not available.")); };
        operation(store, function (value) { result = value; }, function (error) { reject(error); tx.abort(); });
      });
    });
  }
  function data(key, value) {
    var write = arguments.length > 1;
    return files(write, function (store, done) {
      var req = write ? value === null ? store.delete(key) : store.put(value, key) : store.get(key);
      req.onsuccess = function () { done(req.result); };
    });
  }
  function update(key, change) {
    return files(true, function (store, done, abort) {
      var req = store.get(key);
      req.onsuccess = function () {
        try {
          var next = change(req.result);
          store.put(next, key);
          done(next);
        } catch (err) { abort(err); }
      };
    });
  }

  function fileType(name) { return types[String(name).toLowerCase().split(".").pop()] || null; }
  function fileId() {
    // LAN guests can be on plain HTTP, where randomUUID is unavailable.
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), function (n) { return n.toString(16).padStart(2, "0"); }).join("");
  }
  function validId(id) { return typeof id === "string" && /^[a-f0-9]{24}$/.test(id); }
  function wait(el, event, start) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(failed, 5000);
      function stop() {
        clearTimeout(timer);
        el.removeEventListener(event, ready);
        el.removeEventListener("error", failed);
      }
      function ready() { stop(); resolve(); }
      function failed() { stop(); reject(new Error("This device could not decode that media. Try GIF, MP3, or an H.264 MP4.")); }
      el.addEventListener(event, ready);
      el.addEventListener("error", failed);
      try { start(); } catch (err) { failed(); }
    });
  }

  // Rewrite only GIF timing blocks and drop frames outside the loop window.
  async function clipGif(blob) {
    var bytes = new Uint8Array(await blob.arrayBuffer()), size = bytes.length;
    if (size < 14 || !/^GIF8[79]a$/.test(String.fromCharCode.apply(null, bytes.subarray(0, 6)))) throw new Error("That file is not a GIF.");
    var word = function (i) { return bytes[i] + 256 * bytes[i + 1]; };
    if (!word(6) || !word(8) || word(6) * word(8) > 12e6) throw new Error("Choose a GIF with at most 12 megapixels.");
    function skipBlocks(i) {
      while (i < size) {
        var n = bytes[i++];
        if (n === 0) return i;
        i += n;
      }
      throw new Error("This GIF is incomplete.");
    }
    var i = 13 + (bytes[10] & 128 ? 3 * (2 << (bytes[10] & 7)) : 0);
    var result = [bytes.subarray(0, i), Uint8Array.of(33, 255, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0)];
    var control, elapsed = 0, frames = 0;
    while (i < size && elapsed < LIMIT * 100 && frames < 750) {
      var at = i++, kind = bytes[at];
      if (kind === 59) break;
      if (kind === 33) {
        var label = bytes[i++];
        i = skipBlocks(i);
        if (label === 249 && i - at === 8) control = bytes.slice(at, i);
      } else if (kind === 44 && i + 9 < size) {
        var flags = bytes[i + 8];
        i = skipBlocks(i + 10 + (flags & 128 ? 3 * (2 << (flags & 7)) : 0));
        control = control || Uint8Array.of(33, 249, 4, 0, 10, 0, 0, 0);
        var delay = control[4] + 256 * control[5], duration = Math.min(LIMIT * 100 - elapsed, delay < 2 ? 10 : delay);
        control[4] = duration & 255; control[5] = duration >> 8;
        result.push(control, bytes.subarray(at, i)); control = null;
        elapsed += duration; frames++;
      } else throw new Error("This GIF is incomplete.");
    }
    if (!frames) throw new Error("No frames were found in the GIF.");
    result.push(Uint8Array.of(59));
    return { blob: new Blob(result, { type: types.gif }), duration: elapsed / 100 };
  }
  function image(url) {
    var img = new Image();
    return wait(img, "load", function () { img.src = url; }).then(function () { return img; });
  }
  function canvasFrame(source, max) {
    var c = document.createElement("canvas");
    var w = source.videoWidth || source.naturalWidth || source.displayWidth || source.width;
    var h = source.videoHeight || source.naturalHeight || source.displayHeight || source.height;
    var scale = Math.min(max / Math.max(w, h), 1);
    c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
    c.getContext("2d").drawImage(source, 0, 0, c.width, c.height);
    return c;
  }
  function audioCover() {
    var c = document.createElement("canvas"); c.width = 512; c.height = 256;
    var x = c.getContext("2d");
    x.fillStyle = "#263552"; x.fillRect(0, 0, 512, 256);
    x.fillStyle = "#e8f3ff";
    [24, 60, 100, 138, 84, 116, 52, 24].forEach(function (height, i) { x.fillRect(140 + i * 30, (256 - height) / 2, 19, height); });
    return c.toDataURL("image/jpeg", 0.83);
  }
  async function loadClip(file) {
    var type = fileType(file.name);
    if (!type || !file.size || file.size > MAX) throw new Error("Choose a supported media file up to 32 MB.");
    var clip = { original: file.slice(0, file.size, type), name: file.name, type: type };
    clip.blob = clip.original;
    if (type === types.gif) Object.assign(clip, await clipGif(clip.blob));
    if (type === types.mkv) {
      // The same Matroska stream can be accepted under different MIME labels by different webviews.
      clip.blob = file.slice(0, file.size, "video/webm");
    }
    var url = URL.createObjectURL(clip.blob), node;
    try {
      if (type === types.gif) {
        node = await image(url);
      } else {
        node = document.createElement(type === types.mp3 ? "audio" : "video");
        node.muted = true;
        try { await wait(node, "loadeddata", function () { node.src = url; }); }
        catch (err) {
          if (type !== types.mkv || typeof PGMkv === "undefined") throw err;
          URL.revokeObjectURL(url);
          clip.blob = await PGMkv.remux(clip.original);
          url = URL.createObjectURL(clip.blob);
          await wait(node, "loadeddata", function () { node.src = url; });
        }
        clip.duration = Math.min(LIMIT, Number.isFinite(node.duration) && node.duration > 0 ? node.duration : LIMIT);
      }
      if (type !== types.mp3 && node.videoWidth === 0) throw new Error("This file has no video track.");
      clip.poster = type === types.mp3 ? audioCover() : canvasFrame(node, 1280).toDataURL("image/jpeg", 0.86);
      return clip;
    } finally {
      if (node && node.pause) { node.pause(); node.removeAttribute("src"); node.load(); }
      URL.revokeObjectURL(url);
    }
  }
  async function sampleGif(clip) {
    if (typeof GifReader === "undefined") return [];
    var gif = new GifReader(new Uint8Array(await clip.blob.arrayBuffer()));
    var canvas = document.createElement("canvas");
    canvas.width = gif.width; canvas.height = gif.height;
    var ctx = canvas.getContext("2d"), pixels = ctx.createImageData(gif.width, gif.height);
    var frames = [], elapsed = 0, next = 0, interval = Math.min(PREVIEW_SECONDS, clip.duration) * 100 / PREVIEW_FRAMES;
    for (var i = 0; i < gif.numFrames() && elapsed < PREVIEW_SECONDS * 100 && frames.length < PREVIEW_FRAMES; i++) {
      var info = gif.frameInfo(i);
      var before = info.disposal === 3 ? pixels.data.slice() : null;
      gif.decodeAndBlitFrameRGBA(i, pixels.data);
      elapsed += info.delay;
      if (elapsed > next) {
        ctx.putImageData(pixels, 0, 0);
        frames.push(canvasFrame(canvas, 320));
        next = Math.ceil(elapsed / interval) * interval;
      }
      if (before) pixels.data.set(before);
      else if (info.disposal === 2) {
        for (var y = info.y; y < info.y + info.height; y++) {
          var start = (y * gif.width + info.x) * 4;
          pixels.data.fill(0, start, start + info.width * 4);
        }
      }
    }
    return frames.length > 1 ? frames : [];
  }
  async function samples(clip) {
    if (!clip || clip.type === types.mp3 || clip.duration < 0.25) return [];
    var frames = [], url, node;
    try {
      if (clip.type === types.gif) return await sampleGif(clip);
      url = URL.createObjectURL(clip.blob); node = document.createElement("video");
      node.muted = true;
      await wait(node, "loadeddata", function () { node.src = url; });
      frames.push(canvasFrame(node, 320));
      for (var k = 1; k < PREVIEW_FRAMES; k++) {
        var time = Math.min(PREVIEW_SECONDS, clip.duration) * k / PREVIEW_FRAMES;
        await wait(node, "seeked", function () { node.currentTime = time; });
        frames.push(canvasFrame(node, 320));
      }
    } catch (err) { return []; }
    finally {
      if (node) { node.removeAttribute("src"); node.load(); }
      if (url) URL.revokeObjectURL(url);
    }
    return frames.length > 1 ? frames : [];
  }
  function save(clip, filename) {
    var a = document.createElement("a"), url = URL.createObjectURL(clip.original || clip.blob);
    a.href = url; a.download = filename || clip.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function mount(container, clip, showControls) {
    var gif = clip.type === types.gif, audio = clip.type === types.mp3, url = URL.createObjectURL(clip.blob);
    var el = document.createElement(gif ? "img" : audio ? "audio" : "video");
    var frame = null, disposed = false;
    if (gif) el.alt = "";
    else {
      el.controls = !!showControls && audio;
      el.playsInline = true;
      el.muted = !audio;
      el.loop = true;
      function limit() {
        if (!disposed && el.currentTime >= LIMIT) el.currentTime = 0;
      }
      el.addEventListener("timeupdate", limit);
      if (el.requestVideoFrameCallback) {
        function tick() { if (!disposed) { limit(); frame = el.requestVideoFrameCallback(tick); } }
        frame = el.requestVideoFrameCallback(tick);
      }
    }
    el.src = url;
    container.replaceChildren(el);
    if (!gif) el.play().catch(function () {});
    // Moving pictures stop decoding while the page is hidden (minimized app, other tab) and carry on when it is back.
    var resume = false;
    function visibility() {
      if (gif || disposed) return;
      if (document.hidden) { resume = !el.paused; el.pause(); }
      else if (resume) { resume = false; el.play().catch(function () {}); }
    }
    document.addEventListener("visibilitychange", visibility);
    return function () {
      disposed = true;
      document.removeEventListener("visibilitychange", visibility);
      if (frame !== null) el.cancelVideoFrameCallback(frame);
      if (!gif) { el.pause(); el.removeAttribute("src"); el.load(); }
      el.remove(); URL.revokeObjectURL(url);
    };
  }
  return { data: data, update: update, id: fileId, validId: validId, fileType: fileType, loadClip: loadClip, clipGif: clipGif,
    samples: samples, save: save, mount: mount, ACCEPT: ACCEPT, HELP: HELP };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGMedia;
