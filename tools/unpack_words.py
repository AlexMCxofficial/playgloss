#!/usr/bin/env python3
"""Rebuild tools/data/words.json without executing JavaScript."""
import base64
import json
from pathlib import Path
import struct
import zlib

from pack_words import LOADER, ROOT

def decode(value, limit):
    stream = zlib.decompressobj()
    result = stream.decompress(base64.b64decode(value, validate=True), limit + 1)
    if not stream.eof or stream.unused_data or len(result) > limit:
        raise ValueError("Invalid or oversized word data")
    return result

def main():
    text = (ROOT / "web/js/words.js").read_text(encoding="utf-8").rstrip()
    if not text.startswith(LOADER) or not text.endswith(");"):
        raise ValueError("Unexpected word file format")
    levels, packed = json.loads("[" + text[len(LOADER):-2] + "]")
    table = decode(packed, 16 * 1024 * 1024).decode().split("\n")
    data = {}
    for level, (count, value) in levels.items():
        raw = decode(value, 10 * count)
        if len(raw) != 10 * count:
            raise ValueError("Wrong row count")
        data[level] = [
            dict(word=table[w], meaning=table[m], wrong=[table[i] for i in wrong])
            for w, m, *wrong in struct.iter_unpack("<5H", raw)
        ]
    out = ROOT / "tools/data/words.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(f"Wrote {len(data)} levels to {out}")

if __name__ == "__main__":
    main()
