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
    var scale = Math.max(width / img.naturalWidth, height / img.naturalHeight) * zoom;
    var sourceWidth = width / scale, sourceHeight = height / scale;
    context.drawImage(img, (img.naturalWidth - sourceWidth) * x, (img.naturalHeight - sourceHeight) * y,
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
  function jpegPreview(src, kind) {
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
        var height = word(i + 3), width = word(i + 5);
        return width >= kind.minWidth && width <= kind.previewWidth && width === height * kind.ratio ? src : null;
      }
      i += length;
    }
    return null;
  }

  function sanitizeArtwork(value, bannerKind) {
    if (!value || typeof value !== "object") return null;
    var avatar = jpegPreview(value.avatar, kinds.avatar), banner = jpegPreview(value.banner, bannerKind);
    return avatar || banner ? { avatar: avatar, banner: banner, shape: value.shape === "square" ? "square" : "circle" } : null;
  }

  function sanitize(value) { return sanitizeArtwork(value, kinds.banner); }
  function sanitizeQuiz(value) { return sanitizeArtwork(value, quizBanner); }

  async function load(quiz) {
    await Promise.allSettled(pending);
    var values = await Promise.all([entry("avatar"), entry("banner")]).catch(function () { return [{}, {}]; });
    var a = values[0], b = values[1];
    var banner = b.preview;
    if (quiz && b.src) {
      try {
        // Re-encode the saved crop so existing profiles also get the sharper preview.
        banner = thumbnail(node("canvas"), await image(b.src), quizBanner) || banner;
      } catch (err) {}
    }
    var shared = { avatar: a.preview, banner: banner, shape: a.shape };
    return {
      local: { avatar: a.src, banner: b.src, shape: a.shape },
      shared: quiz ? sanitizeQuiz(shared) : sanitize(shared)
    };
  }

  function localScope(mode, seat) { return "local/" + mode + "/" + seat; }

  function loadSeats(mode, count) {
    return Promise.all(Array.from({ length: count }, async function (_, seat) {
      var scope = localScope(mode, seat);
      try {
        var values = await Promise.all([entry("avatar", scope), entry("banner", scope)]);
        return { avatar: values[0].src, banner: values[1].src, shape: values[0].shape };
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
    var img = node("img", "profile-avatar" + (art.shape === "square" ? " profile-square" : ""));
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

  function decorate(el, art) {
    if (!art || !art.banner) return;
    el.classList.add("profile-card");
    el.style.setProperty("--profile-banner", 'url("' + art.banner + '")');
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
    file.type = "file"; file.accept = ".jpg,.jpeg,.png,.svg"; file.hidden = true;
    pick.type = save.type = clear.type = "button";
    row.append(pick, exportControls, clear, file);
    root.append(title, fields, preview, row, status);

    function paint() {
      select.value = state.width;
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
      working = true;
      pick.disabled = save.disabled = exportFormat.disabled = clear.disabled = select.disabled = shape.disabled = true;
      status.textContent = "";
      try {
        var next = await action();
        if (next) {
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
        var img = await decode(chosen);
        var area = key === "banner" || state.shape === "circle" ? await crop(img, kind, state.shape === "circle" && key === "avatar" ? "circle" : "rectangle") : [0.5, 0.5, 1];
        return area ? resize(Object.assign({}, state), img, area) : null;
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
      exportImage(state, "playgloss-" + key, exportFormat.value, kind.ratio, preview.firstElementChild)
        .catch(function () { status.textContent = "The image could not be exported."; });
    };
    clear.onclick = function () { update(function () { return { width: state.width, shape: state.shape }; }); };
    update(async function () { state = await entry(key, scope); });
    return function () { return working; };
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
    function busy() { return editing.some(function (isWorking) { return isWorking(); }); }
    done.onclick = function () { if (!busy()) dialog.close(); };
    dialog.oncancel = function (event) { if (busy()) event.preventDefault(); };
    dialog.onclose = function () { dialog.remove(); };
    dialog.appendChild(node("div", "row")).appendChild(done);
    document.body.append(dialog);
    dialog.showModal();
  }

  if (typeof document !== "undefined") document.querySelectorAll("[data-profile-editor]").forEach(function (root) {
    var purpose = root.dataset.profileEditor;
    root.append(node("p", "note", purpose === "guest"
      ? "Optional. Import a JPG, PNG, or SVG. The room sees smaller previews when you join."
      : "Import a JPG, PNG, or SVG for online play. The full-size artwork stays on this device. LAN rooms receive smaller previews."));
    editor(root.appendChild(node("section", "profile-editor")), "avatar");
    editor(root.appendChild(node("section", "profile-editor")), "banner");
  });

  return { load: load, loadSeats: loadSeats, editSeat: editSeat, sanitize: sanitize, sanitizeQuiz: sanitizeQuiz,
    avatar: avatar, identity: identity, decorate: decorate };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGProfile;
