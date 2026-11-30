// Read and write the OpenDocument tables and paragraphs used for PlayGloss imports. MIT License (see LICENSE).
var PGOpenDocument = (function () {
  "use strict";
  var MIME = {
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    odt: "application/vnd.oasis.opendocument.text"
  };
  var NS = {
    office: "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
    table: "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
    text: "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
    manifest: "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"
  };
  var MAX_XML = 8 * 1024 * 1024, MAX_CELL = 64 * 1024;
  var declaration = '<?xml version="1.0" encoding="UTF-8"?>';
  var utf8 = new TextEncoder(), decode = new TextDecoder("utf-8", { fatal: true });

  var crcTable = Array.from({ length: 256 }, function (_, n) {
    for (var i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });

  function crc32(bytes) {
    var crc = -1;
    for (var byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
    return (crc ^ -1) >>> 0;
  }

  function view(bytes) { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }

  // The first entry is the uncompressed ODF media type. The small XML entries are also stored.
  function pack(entries) {
    var files = [], directory = [], offset = 0, centralSize = 0;
    entries.forEach(function (pair) {
      var name = utf8.encode(pair[0]), body = utf8.encode(pair[1]), crc = crc32(body);
      var local = new Uint8Array(30 + name.length), central = new Uint8Array(46 + name.length);
      var a = view(local), b = view(central);
      a.setUint32(0, 0x04034b50, true); a.setUint16(4, 20, true); a.setUint16(12, 33, true);
      a.setUint32(14, crc, true); a.setUint32(18, body.length, true); a.setUint32(22, body.length, true);
      a.setUint16(26, name.length, true); local.set(name, 30);
      b.setUint32(0, 0x02014b50, true); b.setUint16(4, 20, true); b.setUint16(6, 20, true); b.setUint16(14, 33, true);
      b.setUint32(16, crc, true); b.setUint32(20, body.length, true); b.setUint32(24, body.length, true);
      b.setUint16(28, name.length, true); b.setUint32(42, offset, true); central.set(name, 46);
      files.push(local, body); directory.push(central);
      offset += local.length + body.length; centralSize += central.length;
    });
    var end = new Uint8Array(22), e = view(end);
    e.setUint32(0, 0x06054b50, true);
    e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true);
    e.setUint32(12, centralSize, true); e.setUint32(16, offset, true);
    return new Blob(files.concat(directory, end), { type: entries[0][1] });
  }

  function inflate(bytes, size) {
    var result = new Uint8Array(size), length = 0;
    var codec = typeof module !== "undefined" && module.exports ? require("./vendor/pako_inflate.min") : pako;
    var stream = new codec.Inflate({ raw: true });
    stream.onData = function (chunk) {
      if (length + chunk.length > size) throw new Error("An OpenDocument entry exceeds its declared size.");
      result.set(chunk, length);
      length += chunk.length;
    };
    if (!stream.push(bytes, true) || stream.err || length !== size) throw new Error("An OpenDocument entry is damaged.");
    return result;
  }

  function readPackage(bytes, kind) {
    var a = view(bytes), get16 = function (at) { return a.getUint16(at, true); };
    var get32 = function (at) { return a.getUint32(at, true); };
    var invalid = function () { throw new Error("This is not a valid OpenDocument package."); };
    var end = bytes.length - 22, earliest = Math.max(0, end - 65535);
    while (end >= earliest && (get32(end) !== 0x06054b50 || end + 22 + get16(end + 20) !== bytes.length)) end--;
    if (end < earliest || get16(end + 4) || get16(end + 6) || get16(end + 8) !== get16(end + 10)) invalid();
    var count = get16(end + 10), start = get32(end + 16), finish = start + get32(end + 12);
    if (finish > end || start >= finish || count > 4096) invalid();
    var files = new Map();
    for (var k = 0, at = start; k < count; k++) {
      if (at + 46 > finish || get32(at) !== 0x02014b50) invalid();
      var nameSize = get16(at + 28), next = at + 46 + nameSize + get16(at + 30) + get16(at + 32);
      if (next > finish) invalid();
      var nameBytes = bytes.subarray(at + 46, at + 46 + nameSize);
      // Only the two ASCII names we use matter. Other entries, including images, are never decompressed.
      var name = nameSize < 16 ? String.fromCharCode.apply(null, nameBytes) : "";
      if (name === "content.xml" || name === "mimetype") {
        if (files.has(name)) invalid();
        var flags = get16(at + 8), method = get16(at + 10), crc = get32(at + 16);
        var compressed = get32(at + 20), size = get32(at + 24), offset = get32(at + 42);
        if (size > (name === "mimetype" ? 128 : MAX_XML)) throw new Error("The OpenDocument contents are too large.");
        if (flags & 1 || (method !== 0 && method !== 8)) throw new Error("Encrypted or unsupported OpenDocument entries cannot be imported.");
        if (offset + 30 > start || get32(offset) !== 0x04034b50 || get16(offset + 8) !== method || get16(offset + 26) !== nameSize) invalid();
        var dataStart = offset + 30 + nameSize + get16(offset + 28);
        if (dataStart + compressed > start || !nameBytes.every(function (byte, i) { return byte === bytes[offset + 30 + i]; })) invalid();
        var data = bytes.subarray(dataStart, dataStart + compressed);
        if (method === 8) data = inflate(data, size);
        if (data.length !== size || crc32(data) !== crc) invalid();
        files.set(name, decode.decode(data));
      }
      at = next;
    }
    if (files.get("mimetype") !== MIME[kind] || !files.get("content.xml")) {
      throw new Error("Choose a valid " + kind.toUpperCase() + " file.");
    }
    return files.get("content.xml");
  }

  function namespace(prefix) { return ' xmlns:' + prefix + '="' + NS[prefix] + '"'; }

  function escape(text) {
    return String(text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function paragraph(value) {
    var content = escape(value).replace(/ +|\r\n|[\t\r\n]/g, function (space) {
      if (space[0] === " ") return space.length === 1 ? "<text:s/>" : '<text:s text:c="' + space.length + '"/>';
      return space === "\t" ? "<text:tab/>" : "<text:line-break/>";
    });
    return "<text:p>" + content + "</text:p>";
  }

  function write(kind, data) {
    var body = kind === "ods"
      ? '<office:spreadsheet><table:table table:name="PlayGloss">' + data.map(function (row) {
        return "<table:table-row>" + row.map(function (value) {
          return '<table:table-cell office:value-type="string">' + paragraph(value) + "</table:table-cell>";
        }).join("") + "</table:table-row>";
      }).join("") + "</table:table></office:spreadsheet>"
      : "<office:text>" + data.map(paragraph).join("") + "</office:text>";
    var xml = declaration + '<office:document-content' + namespace("office") + namespace("text") + namespace("table") +
      ' office:version="1.3"><office:body>' + body + '</office:body></office:document-content>';
    var manifest = declaration + '<manifest:manifest' + namespace("manifest") + ' manifest:version="1.3">' +
      '<manifest:file-entry manifest:full-path="/" manifest:media-type="' + MIME[kind] + '" manifest:version="1.3"/>' +
      '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>';
    return pack([["mimetype", MIME[kind]], ["content.xml", xml], ["META-INF/manifest.xml", manifest]]);
  }

  function is(node, prefix, name) { return node.namespaceURI === NS[prefix] && node.localName === name; }
  function find(node, prefix, name) {
    return Array.from(node.children).find(function (item) { return is(item, prefix, name); });
  }

  function repeat(node, prefix, name, limit) {
    var value = node.getAttributeNS(NS[prefix], name);
    return value && /^[1-9][0-9]*$/.test(value) ? Math.min(Number(value), limit) : 1;
  }

  function paragraphText(node) {
    var chunks = [], pending = [node], length = 0;
    while (pending.length) {
      var item = pending.pop(), value;
      if (item.nodeType === 3 || item.nodeType === 4) value = item.nodeValue;
      else if (is(item, "text", "s")) value = " ".repeat(repeat(item, "text", "c", MAX_CELL + 1));
      else if (is(item, "text", "tab")) value = "\t";
      else if (is(item, "text", "line-break")) value = "\n";
      else {
        if (is(item, "office", "annotation") || is(item, "text", "note")) continue;
        for (var child = item.lastChild; child; child = child.previousSibling) pending.push(child);
        continue;
      }
      length += value.length;
      if (length > MAX_CELL) throw new Error("An OpenDocument value is too long.");
      chunks.push(value);
    }
    return chunks.join("");
  }

  function readSheet(sheet, maxRows, maxColumns) {
    var rows = [], pending = 0, size = 0;
    var groups = ["table-header-rows", "table-rows", "table-row-group"];
    function addRow(row) {
      var values = [], width = 0, repeated = repeat(row, "table", "number-rows-repeated", maxRows + 1);
      for (var cell of row.children) {
        if (width >= maxColumns) break;
        if (!is(cell, "table", "table-cell") && !is(cell, "table", "covered-table-cell")) continue;
        var times = repeat(cell, "table", "number-columns-repeated", maxColumns - width);
        if (cell.hasAttributeNS(NS.table, "formula")) throw new Error("Replace spreadsheet formulas with their values before importing.");
        var value = "", hasParagraph = false;
        for (var paragraph of cell.children) {
          if (!is(paragraph, "text", "p")) continue;
          value += (hasParagraph ? "\n" : "") + paragraphText(paragraph);
          if (value.length > MAX_CELL) throw new Error("An OpenDocument value is too long.");
          hasParagraph = true;
        }
        if (!hasParagraph) value = cell.getAttributeNS(NS.office, "string-value") || cell.getAttributeNS(NS.office, "value") || "";
        for (var i = 0; i < times; i++) values[width++] = value;
      }
      if (!values.some(function (value) { return value.trim(); })) { pending = Math.min(pending + repeated, maxRows + 1); return; }
      if (rows.length + pending + repeated > maxRows) throw new Error("The spreadsheet has too many rows.");
      size += repeated * values.reduce(function (total, value) { return total + value.length; }, 0);
      if (size > MAX_XML) throw new Error("The spreadsheet contents are too large.");
      while (pending > 0) { rows.push([]); pending--; }
      for (var j = 0; j < repeated; j++) rows.push(values.slice());
    }
    var stack = [sheet.firstElementChild];
    while (stack.length) {
      var node = stack.pop();
      if (!node) continue;
      stack.push(node.nextElementSibling);
      if (is(node, "table", "table-row")) addRow(node);
      else if (groups.some(function (group) { return is(node, "table", group); })) stack.push(node.firstElementChild);
    }
    return rows;
  }

  async function read(file, kind, maxRows, maxColumns) {
    if (file.size > MAX_XML) throw new Error("The OpenDocument file is too large.");
    var xml = readPackage(new Uint8Array(await file.arrayBuffer()), kind);
    if (/<!DOCTYPE\b/i.test(xml)) throw new Error("OpenDocument type declarations are unsupported.");
    var doc = new DOMParser().parseFromString(xml, "application/xml");
    var body = find(doc.documentElement, "office", "body");
    var content = body && find(body, "office", kind === "ods" ? "spreadsheet" : "text");
    if (!content || doc.getElementsByTagNameNS("*", "parsererror").length) throw new Error("The OpenDocument contents are invalid.");
    if (kind === "ods") {
      var sheet = find(content, "table", "table");
      if (!sheet) throw new Error("There is no sheet to import.");
      return readSheet(sheet, maxRows, maxColumns);
    }

    var paragraphs = [], size = 0;
    var containers = ["list", "list-item", "list-header", "section"];
    var stack = [content.firstElementChild];
    while (stack.length) {
      var item = stack.pop();
      if (!item) continue;
      stack.push(item.nextElementSibling);
      if (is(item, "text", "p")) {
        var line = paragraphText(item);
        if (!line.trim()) continue;
        size += line.length;
        if (size > MAX_XML || paragraphs.length >= maxRows) throw new Error("The document has too much text to import.");
        paragraphs.push(line);
      } else if (containers.some(function (container) { return is(item, "text", container); })) stack.push(item.firstElementChild);
    }
    return paragraphs;
  }

  return { MIME: MIME, MAX_ARCHIVE: MAX_XML, read: read, write: write };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGOpenDocument;
