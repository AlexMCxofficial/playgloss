// Portable Custom Name Filter lists. Matching options travel with the full game configuration. MIT License (see LICENSE).
var PGNameFilterFiles = (function () {
  "use strict";
  var ACCEPT = ".txt,.md,.odt,.csv,.ods,text/plain,text/markdown,text/csv,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.spreadsheet";

  function markdown(terms) {
    return terms.map(function (term) {
      return "- " + term.replace(/[!-/:-@\[-`{-~]/g, "\\$&");
    }).join("\n") + "\n";
  }

  function fromMarkdown(text) {
    return text.replace(/^\uFEFF/, "").split(/\r\n?|\n/).map(function (line) {
      if (/^\s*#{1,6}(?:\s|$)/.test(line)) return "";
      return line.replace(/^\s*(?:[-+*]|[0-9]+[.)])\s+/, "").replace(/\\([!-/:-@\[-`{-~])/g, "$1");
    });
  }

  function fromTable(rows) {
    return rows.filter(function (row, i) {
      return !(i === 0 && String(row[0]).trim().toLowerCase() === "term");
    }).map(function (row) { return row[0] || ""; });
  }

  function cleanLines(lines) {
    return lines.map(function (line) { return line.replace(/\s+/g, " ").trim(); }).filter(Boolean);
  }

  function parse(text, options) {
    var lines = cleanLines(String(text).replace(/^\uFEFF/, "").split(/\r\n?|\n/));
    if (lines.length > Filter.MAX_TERMS) return { ok: false, error: "The file has more than " + Filter.MAX_TERMS + " terms." };
    if (lines.some(function (line) { return line.length > Filter.MAX_TERM; })) {
      return { ok: false, error: "One or more terms exceed " + Filter.MAX_TERM + " characters." };
    }
    var terms = Filter.custom(lines, options);
    return terms.length ? { ok: true, terms: terms } : { ok: false, error: "No filter terms found." };
  }

  async function readFile(file) {
    var suffix = file.name.split(".").pop().toLowerCase(), lines;
    if (suffix === "ods") lines = fromTable(await PGOpenDocument.read(file, "ods", Filter.MAX_TERMS + 1, 1));
    else if (suffix === "odt") lines = await PGOpenDocument.read(file, "odt", Filter.MAX_TERMS);
    else if (suffix === "csv") lines = fromTable(PGTable.readCsv(await file.text()));
    else if (suffix === "md") lines = fromMarkdown(await file.text());
    else if (suffix === "txt") return file.text();
    else throw new Error("Choose a TXT, MD, ODT, CSV or ODS file.");
    return cleanLines(lines).join("\n");
  }

  function formats(terms) {
    var stem = "playgloss-name-filters.", rows = [["term"]].concat(terms.map(function (item) { return [item]; }));
    return [
      { label: "Text (.txt)", filename: stem + "txt", mime: "text/plain", text: terms.join("\n") + "\n" },
      { label: "Markdown (.md)", filename: stem + "md", mime: "text/markdown", text: markdown(terms) },
      { label: "OpenDocument Text (.odt)", filename: stem + "odt", mime: PGOpenDocument.MIME.odt, make: function () { return PGOpenDocument.write("odt", terms); } },
      { label: "CSV (.csv)", filename: stem + "csv", mime: "text/csv", text: PGTable.csv(rows) },
      { label: "OpenDocument Spreadsheet (.ods)", filename: stem + "ods", mime: PGOpenDocument.MIME.ods, make: function () { return PGOpenDocument.write("ods", rows); } }
    ];
  }

  return { ACCEPT: ACCEPT, formats: formats, readFile: readFile, parse: parse };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGNameFilterFiles;
