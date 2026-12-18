var PGTable = (function () {
  "use strict";
  var formula = /^[\s']*[=+\-@]/;

  function csv(rows) {
    return rows.map(function (row) {
      return row.map(function (value) {
        var cell = String(value);
        if (formula.test(cell)) cell = "'" + cell;
        return /[",\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell;
      }).join(",");
    }).join("\r\n") + "\r\n";
  }

  function readCsv(text, maxRows = Infinity, maxColumns = Infinity) {
    text = String(text).replace(/^\uFEFF/, "");
    var rows = [], row = [], cell = "", quoted = false, closed = false;
    function addCell() {
      if (row.length < maxColumns) row.push(cell.charAt(0) === "'" && formula.test(cell.slice(1)) ? cell.slice(1) : cell);
      cell = "";
      closed = false;
    }
    function addRow() {
      addCell();
      if (row.some(function (item) { return item !== ""; })) rows.push(row);
      if (rows.length > maxRows) throw new Error("The CSV has too many rows.");
      row = [];
    }
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === ",") addCell();
      else if (c === "\r" || c === "\n") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        addRow();
      } else if (!closed && c === '"' && !cell) quoted = true;
      else if (closed || c === '"') throw new Error("A CSV cell has an unexpected quote or text after a quote.");
      else cell += c;
    }
    if (quoted) throw new Error("A CSV cell has an unclosed quote.");
    addRow();
    return rows;
  }

  return { csv, readCsv };
})();
if (typeof module !== "undefined" && module.exports) module.exports = PGTable;
