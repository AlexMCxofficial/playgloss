// Device-local profile artwork and bounded previews for LAN rooms. MIT License (see LICENSE).
var PGProfile = (function () {
  "use strict";
  var avatarSizes = [128, 256, 512], bannerSizes = [512, 1024, 2048];
  var jpeg = "data:image/jpeg;base64,";
  var kinds = {
    avatar: { label: "Profile picture", sizes: avatarSizes, ratio: 1, previewWidth: 48, minWidth: 16, limit: 1400 },
    banner: { label: "Banner", sizes: bannerSizes, ratio: 2, previewWidth: 96, minWidth: 24, limit: 2100 }
  };
  // Keep the banner and avatar under the relay's 8 KiB encrypted join limit.
  var quizBanner = { ratio: 2, previewWidth: 320, minWidth: kinds.banner.minWidth, limit: 4400,
    step: 32, qualities: [0.86, 0.66, 0.46] };
  var database, pending = new Set();

  function open() {
    if (!database) database = new Promise(function (resolve, reject) {
      var request = indexedDB.open("playgloss-profile", 1);
      request.onupgradeneeded = function () { request.result.createObjectStore("profile"); };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
    return database;
  }

  async function entry(kind, scope, value) {
    var db = await open(), write = value !== undefined;
    var key = scope ? scope + "/" + kind : kind;
    return new Promise(function (resolve, reject) {
      var tx = db.transaction("profile", write ? "readwrite" : "readonly"), store = tx.objectStore("profile");
      var request = write ? store.put(value, key) : store.get(key);
      tx.oncomplete = function () { resolve(write ? value : request.result || { width: kinds[kind].sizes[0], shape: "circle" }); };
      tx.onabort = function () { reject(tx.error); };
    });
  }

  function image(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("This image could not be opened.")); };
      img.src = src;
    });
  }

  function draw(canvas, img, width, height, x, y, zoom, fill) {
    canvas.width = width;
    canvas.height = height;
    var context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    if (fill) {
      context.fillStyle = "#272933";
      context.fillRect(0, 0, width, height);
    }
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var scale = Math.max(width / iw, height / ih) * zoom;
    var sourceWidth = width / scale, sourceHeight = height / scale;
    context.drawImage(img, (iw - sourceWidth) * x, (ih - sourceHeight) * y,
      sourceWidth, sourceHeight, 0, 0, width, height);
  }

  function thumbnail(canvas, img, kind) {
    var step = kind.step || 8, qualities = kind.qualities || [0.68, 0.42, 0.22];
    for (var width = kind.previewWidth; width >= kind.minWidth; width -= step) {
      draw(canvas, img, width, width / kind.ratio, 0.5, 0.5, 1, true);
      for (var quality of qualities) {
        var src = canvas.toDataURL("image/jpeg", quality);
        if (jpegPreview(src, kind)) return src;
      }
    }
    return null;
  }

  // Only accept small JPEGs with the expected dimensions. SVG imports are rasterized on the sending device.
  function motionPreview(frames, kind) {
    if (!frames || frames.length < 2) return null;
    var sheet = node("canvas"), frame = node("canvas");
    var ideal = Math.min(kind.previewWidth, kind.ratio === 1 ? 48 : 192);
    var variants = [frames.length, 4, 3, 2].filter(function (count, index, list) {
      return count <= frames.length && list.indexOf(count) === index;
    });
    for (var count of variants) {
      var sample = Array.from({ length: count }, function (_, i) { return frames[Math.floor(i * frames.length / count)]; });
      for (var width = ideal; width >= kind.minWidth; width -= 8) {
        // Keep multiple readable frames when available. Use fewer frames for detailed artwork.
        if (count > 2 && width < Math.max(kind.minWidth, ideal / 2)) break;
        var height = width / kind.ratio;
        sheet.width = width * count; sheet.height = height;
        var context = sheet.getContext("2d");
        sample.forEach(function (source, i) {
          draw(frame, source, width, height, 0.5, 0.5, 1, true);
          context.drawImage(frame, i * width, 0);
        });
        for (var quality of [0.78, 0.58, 0.4, 0.28]) {
          var src = sheet.toDataURL("image/jpeg", quality);
          if (jpegPreview(src, kind, count)) return { src: src, frames: count };
        }
      }
    }
    return null;
  }
  function jpegPreview(src, kind, frames) {
    if (typeof src !== "string" || src.length > kind.limit || !src.startsWith(jpeg)) return null;
    var data;
    try { data = atob(src.slice(jpeg.length)); } catch (err) { return null; }
    if (!data.startsWith("\xff\xd8") || !data.endsWith("\xff\xd9") || !/^[A-Za-z0-9+/]+={0,2}$/.test(src.slice(jpeg.length))) return null;
    var byte = function (i) { return data.charCodeAt(i); };
    var word = function (i) { return byte(i) * 256 + byte(i + 1); };
    for (var i = 2; i + 8 < data.length;) {
      if (byte(i++) !== 255) return null;
      var marker = byte(i++), length = word(i);
      if (length < 2 || i + length > data.length || marker === 218) return null;
      if (marker === 192 || marker === 194) {
        if (length < 8) return null;
        var height = word(i + 3), width = word(i + 5) / (frames || 1);
        return Number.isInteger(width) && width >= kind.minWidth && width <= kind.previewWidth && width === height * kind.ratio ? src : null;
      }
      i += length;
    }
    return null;
  }

  function sanitizeArtwork(value, bannerKind) {
    if (!value || typeof value !== "object") return null;
    function frames(key) { var count = value[key]; return Number.isInteger(count) && count >= 2 && count <= 6 ? count : 1; }
    var af = frames("avatarFrames"), bf = frames("bannerFrames");
    var avatar = jpegPreview(value.avatar, kinds.avatar, af), banner = jpegPreview(value.banner, bannerKind, bf);
    if (!(avatar || banner)) return null;
    var out = { avatar: avatar, banner: banner, shape: value.shape === "square" ? "square" : "circle" };
    if (avatar && af > 1) out.avatarFrames = af;
    if (banner && bf > 1) out.bannerFrames = bf;
    return out;
  }

  function sanitize(value) { return sanitizeArtwork(value, kinds.banner); }
  function sanitizeQuiz(value) { return sanitizeArtwork(value, quizBanner); }

  async function load(quiz) {
    await Promise.allSettled(pending);
    var values = await Promise.all([entry("avatar"), entry("banner")]).catch(function () { return [{}, {}]; });
    var a = values[0], b = values[1];
    var banner = b.preview;
    if (quiz && b.src && !b.motion) {
      try {
        // Re-encode the saved crop so existing profiles also get the sharper preview.
        banner = thumbnail(node("canvas"), await image(b.src), quizBanner) || banner;
      } catch (err) {}
    }
    var shared = { avatar: a.motion || a.preview, banner: (quiz ? b.quizMotion : b.motion) || banner, shape: a.shape };
    if (a.motion) shared.avatarFrames = a.frames;
    if (quiz ? b.quizMotion : b.motion) shared.bannerFrames = quiz ? b.quizFrames : b.frames;
    return {
      local: { avatar: a.src, banner: b.src, shape: a.shape, avatarClip: a.clip, bannerClip: b.clip },
      shared: quiz ? sanitizeQuiz(shared) : sanitize(shared)
    };
  }

  function localScope(mode, seat) { return "local/" + mode + "/" + seat; }

  function loadSeats(mode, count) {
    return Promise.all(Array.from({ length: count }, async function (_, seat) {
      var scope = localScope(mode, seat);
      try {
        var values = await Promise.all([entry("avatar", scope), entry("banner", scope)]);
        return { avatar: values[0].src, banner: values[1].src, shape: values[0].shape,
          avatarClip: values[0].clip, bannerClip: values[1].clip };
      } catch (err) {
        return null;
      }
    }));
  }

  function node(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  function avatar(art) {
    if (!art || !art.avatar) return null;
    var cls = "profile-avatar" + (art.shape === "square" ? " profile-square" : "");
    if (art.avatarFrames > 1) return sprite(art.avatar, art.avatarFrames, cls);
    if (art.avatarClip && !art.avatarClip.type.startsWith("audio/")) {
      var animation = node("span", cls + " profile-clip");
      animation.style.backgroundImage = 'url("' + art.avatar + '")';
      mountVisible(animation, art.avatarClip); return animation;
    }
    var img = node("img", cls);
    img.src = art.avatar;
    img.alt = "";
    return img;
  }

  function identity(label, art) {
    var img = avatar(art);
    if (!img) return label;
    var el = node("div", "profile-identity");
    el.append(img, label);
    return el;
  }

  var live = new Map(), watcher;
  function mountVisible(container, clip) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!watcher) {
      watcher = new MutationObserver(function () {
        live.forEach(function (cleanup, target) { if (!target.isConnected) { cleanup(); live.delete(target); } });
      });
      watcher.observe(document.body, { subtree: true, childList: true });
    }
    queueMicrotask(function () {
      if (container.isConnected) live.set(container, PGMedia.mount(container, clip, false));
    });
  }
  function sprite(src, count, cls) {
    var strip = node("span", cls + " profile-sprite");
    strip.style.backgroundImage = 'url("' + src + '")';
    strip.style.setProperty("--sprite-frames", count);
    strip.style.setProperty("--sprite-size", (count * 100) + "%");
    strip.setAttribute("aria-hidden", "true");
    return strip;
  }
  function bannerPreview(art) {
    if (!art || !art.banner) return null;
    if (art.bannerFrames > 1) return sprite(art.banner, art.bannerFrames, "profile-banner-preview");
    var img = node("img", "profile-banner-preview"); img.src = art.banner; img.alt = "Banner preview";
    return img;
  }
  function decorate(el, art) {
    if (!art || !art.banner) return;
    el.classList.add("profile-card");
    if (art.bannerFrames > 1 || (art.bannerClip && !art.bannerClip.type.startsWith("audio/"))) {
      el.classList.add("profile-moving-card");
      if (art.bannerFrames > 1) el.prepend(sprite(art.banner, art.bannerFrames, "profile-card-motion"));
      else {
        var motion = node("span", "profile-card-motion profile-clip");
        motion.style.backgroundImage = 'url("' + art.banner + '")';
        el.prepend(motion); mountVisible(motion, art.bannerClip);
      }
    } else el.style.setProperty("--profile-banner", 'url("' + art.banner + '")');
  }

  async function decode(file) {
    var extension = /\.(jpe?g|png|svg)$/i.exec(file.name);
    if (!extension) throw new Error("Choose a JPG, PNG, or SVG image.");
    if (file.size > 16 * 1024 * 1024) throw new Error("Choose an image up to 16 MB.");
    var type = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", svg: "image/svg+xml" }[extension[1].toLowerCase()];
    var contents = file.slice(0, file.size, type);
    var src = await new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error("This image could not be read.")); };
      reader.readAsDataURL(contents);
    });
    var img = await image(src);
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 50e6) {
      throw new Error("Choose an image with at most 50 megapixels.");
    }
    return img;
  }

  function crop(img, kind, shape) {
    return new Promise(function (resolve) {
      var dialog = node("dialog", "xfer profile-crop"), title = node("h2", "", "Crop " + kind.label.toLowerCase());
      dialog.setAttribute("aria-label", title.textContent);
      var frame = node("canvas", shape === "circle" ? "profile-circle-crop" : "");
      frame.setAttribute("role", "img");
      frame.setAttribute("aria-label", "Crop preview");
      var settings = node("div", "profile-crop-settings"), row = node("div", "row");
      var apply = node("button", "small act", "Use crop"), cancel = node("button", "small", "Cancel");
      var values = [50, 50, 100], result = null;
      function paint() { draw(frame, img, 240, 240 / kind.ratio, values[0] / 100, values[1] / 100, values[2] / 100); }
      ["Horizontal position", "Vertical position", "Zoom"].forEach(function (text, i) {
        var label = node("label", "", text), input = node("input");
        input.type = "range"; input.min = i === 2 ? 100 : 0; input.max = i === 2 ? 300 : 100; input.value = values[i];
        input.oninput = function () { values[i] = input.valueAsNumber; paint(); };
        label.append(input); settings.append(label);
      });
      apply.onclick = function () { result = [values[0] / 100, values[1] / 100, values[2] / 100]; dialog.close(); };
      cancel.onclick = function () { dialog.close(); };
      row.append(cancel, apply);
      dialog.append(title, frame, settings, row);
      dialog.onclose = function () { dialog.remove(); resolve(result); };
      document.body.append(dialog);
      paint();
      dialog.showModal();
    });
  }

  async function exportImage(state, filename, format, ratio, preview) {
    var width = state.width, height = width / ratio;
    var src = state.src, mime = "image/png", payload;

    if (format === "svg") {
      mime = "image/svg+xml";
      // The saved crop is raster artwork. Wrap its PNG so every input format exports at the exact size.
      payload = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
        'width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' +
        '<image width="' + width + '" height="' + height + '" xlink:href="' + src + '"/></svg>';
    } else {
      if (format === "jpg") {
        mime = "image/jpeg";
        var canvas = node("canvas");
        canvas.width = width; canvas.height = height;
        var context = canvas.getContext("2d");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, width, height);
        var img = preview && preview.complete && preview.naturalWidth ? preview : await image(src);
        context.drawImage(img, 0, 0, width, height);
        src = canvas.toDataURL(mime, 0.92);
        if (!src.startsWith("data:image/jpeg;base64,")) throw new Error("JPEG export is unavailable.");
      }
      var data = atob(src.slice(src.indexOf(",") + 1)), bytes = new Uint8Array(data.length);
      for (var i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
      payload = bytes;
    }
    var file = new File([payload], filename + "." + format, { type: mime });
    if (navigator.share && navigator.canShare && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (err) { if (err.name === "AbortError") return; }
    }
    var a = node("a"), url = URL.createObjectURL(file);
    a.href = url; a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function editor(root, key, scope) {
    var kind = kinds[key], title = node("h3", "", kind.label), select = node("select"), shape = node("select");
    var sizeLabel = node("label", "", "Size"), shapeLabel = node("label", "", "Shape");
    kind.sizes.forEach(function (width) {
      var option = node("option", "", width + " × " + width / kind.ratio);
      option.value = width; select.append(option);
    });
    ["Circle", "Square"].forEach(function (text) {
      var option = node("option", "", text);
      option.value = text.toLowerCase(); shape.append(option);
    });
    sizeLabel.append(select); shapeLabel.append(shape);
    var fields = node("div", "profile-fields");
    if (key === "avatar") fields.append(shapeLabel);
    fields.append(sizeLabel);
    var file = node("input"), pick = node("button", "small", "Import " + kind.label.toLowerCase());
    var save = node("button", "small", "Export"), clear = node("button", "small", "Remove");
    var play = node("button", "small", "Play preview"), mediaPane = node("div", "profile-motion-preview"), stop;
    var original = node("option", "", "Original media"); original.value = "original";
    var exportFormat = node("select");
    exportFormat.setAttribute("aria-label", kind.label + " export format");
    ["PNG", "JPG", "SVG"].forEach(function (label) {
      var option = node("option", "", label);
      option.value = label.toLowerCase();
      exportFormat.append(option);
    });
    var exportControls = node("div", "profile-export");
    exportControls.append(save, exportFormat);
    var preview = node("div", "profile-preview"), row = node("div", "row"), status = node("p", "note");
    status.setAttribute("role", "status");
    var state, working = false;
    file.type = "file"; file.accept = ".jpg,.jpeg,.png,.svg," + PGMedia.ACCEPT; file.hidden = true;
    pick.type = save.type = clear.type = play.type = "button";
    row.append(pick, play, exportControls, clear, file);
    root.append(title, node("p", "note", "JPG, PNG and SVG import as still images. " + PGMedia.HELP), fields, preview, mediaPane, row, status);
    function stopPlayback() {
      if (stop) stop();
      stop = null; preview.hidden = false; play.textContent = "Play preview";
    }
    play.onclick = function () {
      if (stop) return stopPlayback();
      if (!state.clip) return;
      var target = node("div", key === "avatar" ? "profile-motion-avatar" + (state.shape === "circle" ? " circle" : "") : "profile-motion-banner");
      if (state.clip.type.startsWith("audio/")) target.className = "";
      mediaPane.replaceChildren(target);
      stop = PGMedia.mount(target, state.clip, true);
      preview.hidden = !state.clip.type.startsWith("audio/");
      play.textContent = "Stop preview";
    };

    function paint() {
      select.value = state.width;
      play.hidden = !state.clip;
      if (state.clip && !original.parentNode) { exportFormat.append(original); exportFormat.value = "original"; }
      if (!state.clip && original.parentNode) { original.remove(); exportFormat.value = "png"; }
      shape.value = state.shape || "circle";
      var img = key === "avatar" ? avatar({ avatar: state.src, shape: state.shape }) : state.src && node("img", "profile-banner-preview");
      if (img) {
        img.src = state.src;
        img.alt = kind.label + " preview";
        preview.replaceChildren(img);
      } else preview.textContent = "No " + kind.label.toLowerCase() + " selected.";
    }

    function update(action) {
      var work = commit(action);
      pending.add(work);
      work.finally(function () { pending.delete(work); });
    }

    async function commit(action) {
      working = true; stopPlayback();
      pick.disabled = save.disabled = exportFormat.disabled = clear.disabled = select.disabled = shape.disabled = true;
      status.textContent = "";
      try {
        var next = await action();
        if (next) {
          delete next.ref;
          state = await entry(key, scope, next);
          status.textContent = "Saved on this device.";
        }
      } catch (err) { status.textContent = err.message || "The change could not be saved."; }
      working = false;
      if (!state) return;
      paint();
      pick.disabled = select.disabled = shape.disabled = false;
      save.disabled = exportFormat.disabled = clear.disabled = !state.src;
    }

    async function resize(next, img, area) {
      var canvas = node("canvas");
      draw(canvas, img, next.width, next.width / kind.ratio, area[0], area[1], area[2]);
      next.src = canvas.toDataURL("image/png");
      if (!scope) next.preview = thumbnail(canvas, await image(next.src), kind);
      return next;
    }

    pick.onclick = function () { file.click(); };
    file.onchange = function () {
      var chosen = file.files[0];
      file.value = "";
      if (!chosen) return;
      update(async function () {
        if (PGMedia.fileType(chosen.name)) {
          var clip = await PGMedia.loadClip(chosen);
          var frames = scope ? [] : await PGMedia.samples(clip);
          var result = await resize({ width: state.width, shape: state.shape, clip: clip }, await image(clip.poster), [0.5, 0.5, 1]);
          if (frames.length) {
            var motion = motionPreview(frames, kind), quizMotion = key === "banner" && motionPreview(frames, quizBanner);
            if (motion) { result.frames = motion.frames; result.motion = motion.src; }
            if (quizMotion) { result.quizFrames = quizMotion.frames; result.quizMotion = quizMotion.src; }
          }
          return result;
        }
        var img = await decode(chosen);
        var area = key === "banner" || state.shape === "circle" ? await crop(img, kind, state.shape === "circle" && key === "avatar" ? "circle" : "rectangle") : [0.5, 0.5, 1];
        return area ? resize({ width: state.width, shape: state.shape }, img, area) : null;
      });
    };
    shape.onchange = function () { update(function () { return Object.assign({}, state, { shape: shape.value }); }); };
    select.onchange = function () {
      update(async function () {
        var next = Object.assign({}, state, { width: Number(select.value) });
        return state.src ? resize(next, await image(state.src), [0.5, 0.5, 1]) : next;
      });
    };
    save.onclick = function () {
      if (exportFormat.value === "original" && state.clip) return PGMedia.save(state.clip);
      exportImage(state, "playgloss-" + key, exportFormat.value, kind.ratio, preview.firstElementChild)
        .catch(function () { status.textContent = "The image could not be exported."; });
    };
    clear.onclick = function () { update(function () { return { width: state.width, shape: state.shape }; }); };
    update(async function () { state = await entry(key, scope); });
    return { busy: function () { return working; }, stop: stopPlayback };
  }

  function editSeat(mode, seat, label) {
    var scope = localScope(mode, seat);
    var dialog = node("dialog", "xfer local-art-dialog"), title = node("h2", "", label + " artwork");
    var done = node("button", "small act", "Done");
    done.type = "button";
    dialog.setAttribute("aria-label", title.textContent);
    dialog.append(title, node("p", "note", "Saved for this player slot in this local mode."));
    var editing = ["avatar", "banner"].map(function (kind) {
      return editor(dialog.appendChild(node("section", "profile-editor")), kind, scope);
    });
    function busy() { return editing.some(function (control) { return control.busy(); }); }
    done.onclick = function () { if (!busy()) dialog.close(); };
    dialog.oncancel = function (event) { if (busy()) event.preventDefault(); };
    dialog.onclose = function () { editing.forEach(function (control) { control.stop(); }); dialog.remove(); };
    dialog.appendChild(node("div", "row")).appendChild(done);
    document.body.append(dialog);
    dialog.showModal();
  }

  if (typeof document !== "undefined") document.querySelectorAll("[data-profile-editor]").forEach(function (root) {
    var purpose = root.dataset.profileEditor;
    root.append(node("p", "note", purpose === "guest"
      ? "Optional. The host and approved players can see smaller previews when you join."
      : "Full-size artwork stays on this device. LAN rooms receive smaller previews without audio."));
    editor(root.appendChild(node("section", "profile-editor")), "avatar");
    editor(root.appendChild(node("section", "profile-editor")), "banner");
  });

  async function referenceArtwork() {
    await Promise.allSettled(pending);
    var result = {};
    for (var kind of Object.keys(kinds)) {
      var state = await entry(kind);
      if (!state.src) continue;
      var id = state.ref;
      if (!PGMedia.validId(id)) {
        id = PGMedia.id();
        state = Object.assign({}, state, { ref: id });
        await PGMedia.data("artwork/" + id, state);
        await entry(kind, "", state);
      }
      result[kind] = id;
    }
    return result;
  }
  async function restoreArtwork(refs) {
    await Promise.allSettled(pending);
    refs = refs && typeof refs === "object" ? refs : {};
    var values = await Promise.all(Object.keys(kinds).map(async function (kind) {
      var id = refs[kind], state = PGMedia.validId(id) ? await PGMedia.data("artwork/" + id) : null;
      return { kind: kind, missing: !!id && !state, state: state || { width: kinds[kind].sizes[0], shape: "circle" } };
    }));
    var db = await open();
    await new Promise(function (resolve, reject) {
      var tx = db.transaction("profile", "readwrite"), store = tx.objectStore("profile");
      values.forEach(function (v) { store.put(v.state, v.kind); });
      tx.oncomplete = resolve; tx.onabort = function () { reject(tx.error); };
    });
    return !values.some(function (v) { return v.missing; });
  }
  return { load: load, referenceArtwork: referenceArtwork, restoreArtwork: restoreArtwork, bannerPreview: bannerPreview, loadSeats: loadSeats, editSeat: editSeat, sanitize: sanitize, sanitizeQuiz: sanitizeQuiz,
    avatar: avatar, identity: identity, decorate: decorate };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGProfile;
