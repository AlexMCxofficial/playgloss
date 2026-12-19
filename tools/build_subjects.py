"""Run python3 tools/build_subjects.py path/to/wordnet-db/dict (npm wordnet-db@3.1.14)."""
import json, re, sys
from pathlib import Path
from pack_words import ROOT, encode

# WordNet noun lexicographer file numbers and topic pointers.
sources = {
    "Science": ({5, 8, 19, 22, 27}, "biology chemistry physics astronomy botany zoology ecology anatomy"),
    "Math": ({23, 24, 25}, "mathematics geometry statistics algebra arithmetic calculus trigonometry probability topology logic"),
    "Social": ({14}, "politics government law economics history sociology anthropology finance commerce religion education"),
    "Geography": ({15, 17}, "geography geology meteorology cartography oceanography"),
}
exclude = re.compile((
    r"menage a trois|peepshow|ejacul|sperm|\bsex\b|sexual|genital|offensive|derogatory|vulgar|slang|"
    r"prostitut|pornograph|obscene|penis|vagina|suicide|racist|ethnic slur|excrement|testicle|erection|"
    r"intercourse|\b(?:urine|feces|rape|nazi|breast|anal|anus|semen|abortion|cock|ass|shit|fuck)\b"), re.I)

def generate(folder):
    frequency, nouns = {}, {}
    for line in (folder / "index.sense").read_text().splitlines():
        key, offset, _, count = line.split()
        if "%1:" in key:
            frequency[offset] = frequency.get(offset, 0) + int(count)
    for line in (folder / "data.noun").read_text().splitlines():
        if line.startswith(" "):
            continue
        raw, gloss = line.split(" | ", 1)
        index, category, _, _, lemma = raw.split()[:5]
        meaning = gloss.split(";")[0].strip()
        nouns[index] = (int(category), lemma.replace("_", " "), meaning, re.findall(r";c (\d+) n", raw), re.findall(r"@i? (\d+) n", raw))
    for line in (folder / "data.adj").read_text().splitlines():
        if line.startswith(" "):
            continue
        raw, gloss = line.split(" | ", 1)
        index, _, _, _, lemma = raw.split()[:5]
        links = re.findall(r";c (\d+) n", raw)
        if links:
            nouns["a" + index] = (0, lemma.replace("_", " "), gloss.split(";")[0].strip(), links, [])
    packs = {}
    for name, (classes, topics) in sources.items():
        candidates = []
        topics = set(topics.split())
        focus = {
            "Math": (
                "number|angle|triangle|ratio|measure|line|curve|equation|value|function|unit|point|set|shape|sum|"
                "square|product|quantity|volume|length|frequency|circle|symbol|mass|amount|scale|degree|digit|"
                "distance|size|surface|segment|coordinate|space|area|weight|rate|metric|system|solid|plane|"
                "expression|notation|division|capacity|fraction|percent|group|interval|time|factor|axis|multiple|"
                "width|proportion|extent|figure|total|magnitude|difference|position|direction|parallel|part|round|"
                "data|speed|meter|liter|gram|second|linear|pair|arithmetic|decimal|per|period"),
            "Science": (
                "cell|body|tissue|animal|plant|element|energy|atom|molecule|chemical|force|organ|metal|gas|blood|"
                "water|light|particle"),
            "Geography": "capital|river|ocean|coast|mountain|continent|country|land|lake|island|region|sea|water|valley|climate|map|earth",
            "Social": (
                "people|group|society|political|economic|government|legal|law|state|country|social|organization|"
                "public|system|community|trade|money|rights"),
        }[name]
        for index, (category, word, meaning, links, parents) in nouns.items():
            topic = any(nouns[k][1] in topics for k in links)
            if name == "Math" and category in {6, 7, 9, 10, 11, 19, 22, 23, 24, 25, 28} and re.search((
                r"\b(integer|algebraic|polynomial|geometric|equation|numerical|mathematical|logarithm|trigonometric|"
                r"probability|statistical|arithmetic|decimal|fraction|triangle|polygon|calculus|numeral|coordinates|"
                r"ratio)\b"), meaning):
                topic = True
            if name == "Social" and category in {4, 7, 9, 10, 11, 14, 18, 21, 26} and re.search((
                r"\b(government|economic|political|election|legislation|parliament|democracy|citizens|constitution|"
                r"taxation|society|diplomacy|trade(?! name)|civil rights|economy|voting|market|commerce|culture)\b"), meaning):
                topic = True
            if name == "Math" and re.search((
                r"\b(square|cubic|perpendicular|angle|radius|diameter|percentage|metric|multiplication|subtraction|"
                r"division|addition|measurement|frequency|velocity|distance|logarithmic|calculation|magnitude|mean|"
                r"digit|binary|matrix|parallel|symmetry|divided by|multiplied by|arithmetic|mean value|statistic)s?\b"), meaning) and category in {7, 9, 23, 24, 25}:
                topic = True
            if not topic and category not in classes:
                continue
            parent = " ".join(nouns[k][1] for k in parents)
            if name == "Geography" and not topic and not re.search((
                r"\b(coast|region|land|river|ocean|sea|mountain|water|island|geographical|capital|country|continent|"
                r"town|city|lake|peninsula|valley|desert|terrain|map|earth|geology|glacier|volcano|forest|plain|rock|"
                r"soil|plateau|climate|border|bay|ridge|stream|surface|province)s?\b"), meaning + " " + parent, re.I):
                continue
            if name == "Math" and category == 24 and not topic and not re.search((
                "number|ratio|quantity|measure|unit|angle|value|proportion|rate|amount|scale|percent|time|distance|"
                "frequency|degree|division|fraction|index"), meaning):
                continue
            if name == "Social" and re.search((
                "trade name|medicine|medication|drug |genus|species|terrorist|extremist|white supremacist|Ku Klux|"
                "militant|fascist|terrorism"), meaning + word):
                continue
            if name == "Science" and (word in {"toilet roll", "aa"} or word[0].isupper() or "genus" in parent):
                continue
            if name == "Geography" and re.search("star|constellation|astronomy|planet|celestial|stone formed|body of a", meaning):
                continue
            if name == "Math" and re.search((
                "container|person who|stockholder|small indefinite|large indefinite|golf|currency|"
                "basic unit of money|monetary|grammar|grammatical|linguistic|verb |tense |noun |pronoun|inflection|"
                "adjective|syntactic|conjunction|plural|symbiosis|biological|coin|kinship|relative of|"
                "relationship between people|spoonful"), meaning):
                continue
            meaning = re.sub(r"^\([^)]*\) ", "", meaning)
            if not re.fullmatch("[a-zA-Z][a-zA-Z -]{1,30}", word) or not 12 <= len(meaning) <= 115:
                continue
            if word.lower() in meaning.lower() or exclude.search(word + " " + meaning):
                continue
            # Prefer frequently attested, concise words and definitions.
            rank = len(word) * 3 + len(meaning) / 5 - min(40, frequency.get(index, 0) * 4)
            core = re.search(r"\b(" + focus + r")s?\b", word + " " + meaning + " " + parent, re.I)
            if name in {"Math", "Social"} and not (topic or core):
                continue
            if name == "Math" and word == "one":
                meaning = "the first positive integer"
            candidates.append((rank - 25 * topic - 24 * bool(core), word, meaning))
        words, meanings, rows = set(), set(), []
        for _, word, meaning in sorted(candidates):
            if word.lower() not in words and meaning.lower() not in meanings:
                rows.extend([word, meaning])
                words.add(word.lower())
                meanings.add(meaning.lower())
            if len(words) == 1400:
                break
        print(name, len(words), rows[:20:2], rows[-10::2])
        if len(words) != 1400:
            raise ValueError(f"Insufficient {name} terms")
        packs[name] = encode("\n".join(rows).encode())
    return packs

loader = '''// Generated by tools/build_subjects.py from WordNet 3.1. See CREDITS.md.
var subjectWords = (function (packs) {
  var levels = Words.levels(), sizes = [500,300,200,150,100,75,50,25];
  return function (name) {
    if (!Object.hasOwn(packs, name)) return Words;
    if (typeof packs[name] === "string") {
      var bytes = Uint8Array.from(atob(packs[name]), c => c.charCodeAt(0));
      packs[name] = new TextDecoder().decode(pako.inflate(bytes)).split("\\n");
    }
    var rows = packs[name];
    var starts = [0];
    sizes.forEach(n => starts.push(starts[starts.length-1] + n));
    function count(id) { return sizes[levels.indexOf(id)] || 0; }
    function index(id, k) { return 2 * (starts[levels.indexOf(id)] + k); }
    return {
      count, word: (id, extreme, k) => rows[index(id, k)],
      get(id, extreme, k) {
        var i = index(id, k);
        return { word: rows[i], meaning: rows[i+1],
          wrong: [137, 421, 809].map(n => rows[(i + 2*n + 1) % rows.length]) };
      }
    };
  };
})('''
if __name__ == "__main__":
    data = generate(Path(sys.argv[1]))
    (ROOT / "web/js/subjects.js").write_text(loader + json.dumps(data) + ");\n")
