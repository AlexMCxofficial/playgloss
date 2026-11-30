// Run: node tests/test_filter_files.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const filter = fs.readFileSync(path.join(__dirname, "../web/js/core/filter.js"), "utf8");
global.Filter = new Function(filter + "\nreturn Filter;")();
global.PGTable = require("../web/js/table");
global.PGOpenDocument = require("../web/js/opendocument");
const files = require("../web/js/name-filter-files");

async function main() {
  const capitals = Filter.forTerms(["Frick"]);
  for (const name of ["Frick", "FRICK", "frick", "FrIcK"]) assert(capitals.bad(name));
  assert(!capitals.bad("Fr1ck"));
  assert(!Filter.forTerms(["Frick"], { ignoreCase: false }).bad("FRICK"));
  assert.deepEqual(Filter.custom(["Frick", "FRICK"], { ignoreCase: false }), ["Frick", "FRICK"]);

  const rules = { symbolSwaps: true, ignoreSeparators: true, ignoreRepeatedLetters: true, ignoreLatinAccents: true };
  const flexible = Filter.forTerms(["Frick", "Bass", "Rose", "résumé", "ไม่อนุญาต", "ก่า"], rules);
  for (const name of ["FRR.-1_CK", "F(r)ick", "FR!CK", "Ba55", "R05e", "RÉÉ.S_U-M-€", "ทีมไม่อนุญาต"]) assert(flexible.bad(name), name);
  assert(!flexible.bad("กา"), "Latin accents do not strip Thai tone marks");
  assert(!flexible.bad("Luna"));
  assert(flexible.bad("stfu"), "built-in filter remains active");
  assert(!Filter.forTerms(["--"], rules).bad("Luna"), "empty alternate keys do not match");

  const terms = ["=locked", "'=quote", "no, thanks", 'a "quote"', "# heading", "2. bullet", "no\\way", "不可以", "ไม่อนุญาต"];
  const formats = files.formats(terms);
  assert.deepEqual(formats.map(item => item.filename.split(".").at(-1)), ["txt", "md", "odt", "csv", "ods"]);
  for (const format of formats.filter(item => !item.make)) {
    const file = new File([format.text], format.filename.toUpperCase(), { type: format.mime });
    const result = files.parse(await files.readFile(file));
    assert.deepEqual(result, { ok: true, terms }, format.filename);
  }
  assert.deepEqual(files.parse(await files.readFile(new File(["# Filters\n1. First\n- Second\nPlain\n"], "list.md"))).terms,
    ["First", "Second", "Plain"]);
  assert(!files.parse("a\n".repeat(101)).ok);
  assert(!files.parse("a".repeat(81)).ok);
  assert.throws(() => PGTable.readCsv('term\n"abc'), /unclosed/);
  assert.deepEqual(PGTable.readCsv(PGTable.csv([["=A1", "'=A1", "\t@foo", "line\nbreak", '"ok"']])),
    [["=A1", "'=A1", "\t@foo", "line\nbreak", '"ok"']]);

  for (const format of formats.filter(item => item.make)) {
    const blob = format.make(), archive = Buffer.from(await blob.arrayBuffer());
    assert.equal(blob.type, format.mime);
    assert.equal(archive.readUInt32LE(0), 0x04034b50);
    assert.equal(archive.readUInt16LE(8), 0, "the media type is stored");
    assert.equal(archive.readUInt16LE(28), 0, "the media type has no extra fields");
    assert.equal(archive.toString("utf8", 30, 38), "mimetype");
    assert.equal(archive.toString("utf8", 38, 38 + format.mime.length), format.mime);
    assert(archive.includes("<text:p>=locked</text:p>"), "a formula-like term remains plain text");
    assert(archive.includes("META-INF/manifest.xml"));
  }
  console.log("ok  stackable filters, TXT/MD/CSV round trips, and ODT/ODS export packages");
}
main().catch(err => { console.error(err); process.exitCode = 1; });
