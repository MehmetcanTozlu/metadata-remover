#!/usr/bin/env python3
"""Build the graded short-story library used by story-reader.js.

Downloads public-domain books from Project Gutenberg, cuts them into single
stories, estimates each story's CEFR level (A1-C2) and keeps the ones that take
about 5-10 minutes to read at that level. Writes stories/<level>.json and
stories/index.json.

Usage: python3 tools/build-stories.py [--cache DIR] [--out DIR]
"""

import argparse
import collections
import hashlib
import json
import math
import os
import re
import urllib.request

# (Gutenberg id, author shown to the reader, mode). mode "split" cuts the book
# at its uppercase story titles; a string is the title of a single-story book.
BOOKS = [
    (19994, "Aesop (retold for children)", "split"),
    (14838, "Beatrix Potter", "The Tale of Peter Rabbit"),
    (15077, "Beatrix Potter", "The Tale of Mr. Jeremy Fisher"),
    (473, "Sara Cone Bryant", "split"),
    (18442, "James Baldwin", "split"),
    (17208, "Charles Perrault", "split"),
    (7871, "William Elliot Griffis", "split"),
    (2591, "Brothers Grimm", "split"),
    (1597, "Hans Christian Andersen", "split"),
    (503, "Andrew Lang (ed.)", "split"),
    (2781, "Rudyard Kipling", "split"),
    (22693, "Jean Lang", "split"),
    (2776, "O. Henry", "split"),
    (7256, "O. Henry", "The Gift of the Magi"),
    (269, "Saki", "split"),
    (1477, "Saki", "split"),
    (160, "Kate Chopin", "split"),
    (710, "Jack London", "split"),
    (2814, "James Joyce", "split"),
    (13415, "Anton Chekhov", "split"),
    (508, "Nathaniel Hawthorne", "split"),
    (1952, "Charlotte Perkins Gilman", "The Yellow Wallpaper"),
    (2147, "Edgar Allan Poe", "split"),
    (2148, "Edgar Allan Poe", "split"),
]

# Editor's notes to teachers that open some stories.
TEACHER_NOTE = re.compile(r"^The following stor|^The [\w ]{0,40} stories[\w ,]{0,40} are adapted from|are given here with the hope|I venture to give")

# Books that mark syllables with hyphens for young readers.
SYLLABLE_MARKED = {18442}

LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2"]
# Reading speed of a learner at each level, in words per minute.
WPM = {"a1": 70, "a2": 90, "b1": 110, "b2": 140, "c1": 170, "c2": 200}
MIN_MINUTES, MAX_MINUTES = 4.5, 11
# Share of all stories per level, easiest first (stories are ranked by difficulty).
LEVEL_SHARE = [0.10, 0.15, 0.20, 0.20, 0.18, 0.17]
# Levels where several short stories from one book may be read as one set.
BUNDLE_LEVELS = {"a1", "a2", "b1"}

SKIP_TITLES = re.compile(
    r"^(CONTENTS|TABLE OF CONTENTS|PREFACE|INTRODUCTION|INTRODUCTORY|NOTE|AUTHOR.S NOTE|PREPARER.S NOTE|"
    r"FOOTNOTES?|POSTSCRIPT|THE END|FINIS|A LIST OF|ILLUSTRATIONS|PAGE|VOLUME|APPENDIX|GLOSSARY|INDEX|"
    r"CONCERNING|SOME SUGGESTIONS|STORIES FOR REPRODUCTION|STORY-TELLING|CHAPTER|BY |PRINTED|COPYRIGHT)",
    re.I,
)


def fetch(book_id, cache):
    path = os.path.join(cache, f"{book_id}.txt")
    if not os.path.exists(path) or os.path.getsize(path) < 1000:
        url = f"https://www.gutenberg.org/cache/epub/{book_id}/pg{book_id}.txt"
        with urllib.request.urlopen(url, timeout=60) as r, open(path, "wb") as f:
            f.write(r.read())
    return open(path, encoding="utf-8", errors="replace").read().replace("\r", "")


def body(text):
    s = re.search(r"\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n", text, re.I)
    e = re.search(r"\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG", text, re.I)
    return text[s.end() if s else 0: e.start() if e else len(text)]


def clean_title(t):
    t = re.sub(r"\[\d+\]|\(\*\d+\)|\s{2,}\d+$", "", t).strip(" .:")
    t = t.replace("’", "'")
    small = {"a", "an", "and", "the", "of", "in", "on", "to", "for", "at", "by", "with", "or", "his", "her", "from", "who"}
    words = t.lower().split()
    out = []
    for i, w in enumerate(words):
        if i and w in small:
            out.append(w)
        else:
            out.append("-".join(p[:1].upper() + p[1:] for p in w.split("-")))
    return " ".join(out)


def is_heading(lines, i):
    s = lines[i].strip()
    return (
        2 < len(s) <= 70
        and re.search(r"[A-Z]", s)
        and s == s.upper()
        and not re.fullmatch(r"[IVXLC]+\.?|\d+\.?|\*.*", s)
        and (i == 0 or not lines[i - 1].strip())
        and (i + 1 >= len(lines) or not lines[i + 1].strip())
    )


def paragraphs(text):
    text = re.sub(r"\[Illustration[^\]]*\]", " ", text, flags=re.I | re.S)
    text = re.sub(r"\[(Footnote|Note)[^\]]*\]", " ", text, flags=re.I | re.S)
    text = re.sub(r"\[\d+\]|\(\*\d+\)", "", text)
    text = text.replace("_", "")
    paras = []
    for block in re.split(r"\n\s*\n", text):
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        if not lines:
            continue
        p = " ".join(lines)
        p = re.sub(r"\s+", " ", p).strip()
        if re.fullmatch(r"[IVXLC]+\.?|\*[\s*]*|THE END\.?|FINIS\.?", p):
            paras.append("* * *")
            continue
        paras.append(p)
    while paras and paras[-1] == "* * *":
        paras.pop()
    while paras and paras[0] == "* * *":
        paras.pop(0)
    return paras


def split_book(text):
    lines = text.split("\n")
    heads = [i for i in range(len(lines)) if is_heading(lines, i)]
    stories = []
    for n, i in enumerate(heads):
        end = heads[n + 1] if n + 1 < len(heads) else len(lines)
        stories.append((lines[i].strip(), "\n".join(lines[i + 1: end])))
    return stories


WORD = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")


def syllables(w):
    w = w.lower()
    groups = re.findall(r"[aeiouy]+", w)
    n = len(groups)
    if w.endswith("e") and n > 1 and not w.endswith(("le", "ee")):
        n -= 1
    return max(1, n)


def unmark_syllables(stories):
    """Join words that a children's reader split into syllables (Sep-tem-ber → September)."""
    plain = collections.Counter()
    for s in stories:
        for p in s["paragraphs"]:
            plain.update(w.lower() for w in re.findall(r"(?<![-'])\b[A-Za-z]+\b(?![-'])", p))

    def fix(m):
        tok = m.group(0)
        joined = re.sub(r"[-']", "", tok)
        if joined.lower() in plain or tok[0].isupper() or tok.count("-") >= 2 or "'" in tok:
            return joined
        return tok

    for s in stories:
        if s["source"] in SYLLABLE_MARKED:
            s["paragraphs"] = [re.sub(r"\b[A-Za-z]+(?:['-][a-z]+)+\b", fix, p) for p in s["paragraphs"]]


def collect():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(os.path.dirname(__file__), ".cache"))
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "stories"))
    args = ap.parse_args()
    os.makedirs(args.cache, exist_ok=True)
    os.makedirs(args.out, exist_ok=True)

    raw = []
    for book_id, author, mode in BOOKS:
        text = body(fetch(book_id, args.cache))
        if mode == "split":
            parts = split_book(text)
        else:
            # Single-story book: drop the title page (everything up to the first long paragraph).
            m = re.search(r"\n\n([^\n]+\n){2,}", text)
            parts = [(mode, text[m.start():] if m else text)]
        seen = {}
        for title, txt in parts:
            if SKIP_TITLES.match(title) or re.match(r"^(\d+|[IVXLC]+)\.\s", title):
                continue  # front matter, or one numbered part of a longer tale
            paras = paragraphs(txt)
            credit = ""
            if paras and re.match(r"^(From|Adapted from|By) ", paras[0]) and len(paras[0]) < 220:
                credit = paras.pop(0)
            if paras and TEACHER_NOTE.search(paras[0]):
                paras.pop(0)  # an editor's note to teachers, not part of the story
            words = sum(len(WORD.findall(p)) for p in paras)
            if words < 120:
                continue
            key = title.upper()
            if key in seen and seen[key]["words"] >= words:
                continue  # duplicate (e.g. a title repeated in a table of contents)
            item = {"title": clean_title(title) if mode == "split" else mode, "author": author,
                    "source": book_id, "paragraphs": paras, "words": words, "credit": credit}
            seen[key] = item
        raw.extend(seen.values())
    unmark_syllables(raw)
    for s in raw:
        s["words"] = sum(len(WORD.findall(p)) for p in s["paragraphs"])
    return args, raw


def score_all(stories):
    # Word frequencies across the whole library; names (mostly capitalized) are ignored.
    freq = collections.Counter()
    caps = collections.Counter()
    for s in stories:
        for p in s["paragraphs"]:
            for w in WORD.findall(p):
                freq[w.lower()] += 1
                if w[0].isupper():
                    caps[w.lower()] += 1
    rank = {w: i for i, (w, _) in enumerate(freq.most_common())}
    stories_with = collections.Counter()
    for s in stories:
        stories_with.update({w.lower() for p in s["paragraphs"] for w in WORD.findall(p)})
    names = {w for w in freq if caps[w] / freq[w] > 0.8}

    for s in stories:
        text = " ".join(s["paragraphs"])
        words = [w for w in WORD.findall(text)]
        sentences = max(1, len(re.findall(r"[.!?]+[\"'”’)]*(\s|$)", text)))
        asl = len(words) / sentences
        asw = sum(syllables(w) for w in words) / max(1, len(words))
        fk = 0.39 * asl + 11.8 * asw - 15.59
        content = [w.lower() for w in words if w.lower() not in names]
        rare = sum(1 for w in content if rank.get(w, 10 ** 6) > 2500) / max(1, len(content))
        s["metrics"] = {"fk": round(fk, 2), "rare": round(rare, 4), "asl": round(asl, 1)}
        s["unique"] = sum(1 for w in words if stories_with[w.lower()] == 1) / max(1, len(words))

    # Combine sentence complexity and vocabulary into one difficulty score.
    def z(key):
        vals = [s["metrics"][key] for s in stories]
        m = sum(vals) / len(vals)
        sd = math.sqrt(sum((v - m) ** 2 for v in vals) / len(vals)) or 1
        return {id(s): (s["metrics"][key] - m) / sd for s in stories}

    zf, zr = z("fk"), z("rare")
    for s in stories:
        s["difficulty"] = 0.45 * zf[id(s)] + 0.55 * zr[id(s)]
        # Many words found in no other story means dialect or phonetic spelling.
        s["dialect"] = s["unique"] > 0.075


def assign_levels(stories):
    ranked = sorted(stories, key=lambda s: s["difficulty"])
    bounds, acc = [], 0
    for share in LEVEL_SHARE:
        acc += share
        bounds.append(round(acc * len(ranked)))
    for i, s in enumerate(ranked):
        s["level"] = LEVELS[next(k for k, b in enumerate(bounds) if i < b)]


def fit_length(stories):
    out = {lv: [] for lv in LEVELS}
    by_book_level = collections.defaultdict(list)
    for s in stories:
        lv = s["level"]
        minutes = s["words"] / WPM[lv]
        if MIN_MINUTES <= minutes <= MAX_MINUTES:
            out[lv].append(s)
        elif minutes < MIN_MINUTES and lv in BUNDLE_LEVELS:
            by_book_level[(s["source"], lv)].append(s)

    # Read several short stories (e.g. fables) as one set.
    for (source, lv), items in by_book_level.items():
        group = []
        for s in items + [None]:
            if s is not None:
                group.append(s)
            words = sum(g["words"] for g in group)
            if group and (s is None or words / WPM[lv] >= MIN_MINUTES):
                if words / WPM[lv] >= MIN_MINUTES and words / WPM[lv] <= MAX_MINUTES:
                    paras = []
                    for g in group:
                        paras.append("## " + g["title"])
                        paras.extend(g["paragraphs"])
                    titles = [g["title"] for g in group]
                    out[lv].append({
                        "title": f"{len(group)} short stories: " + ", ".join(titles[:3]) + ("…" if len(titles) > 3 else ""),
                        "author": group[0]["author"], "source": source, "paragraphs": paras, "words": words,
                        "difficulty": sum(g["difficulty"] for g in group) / len(group), "level": lv,
                    })
                group = []
    return out


def main():
    args, stories = collect()
    score_all(stories)
    dropped = [s["title"] for s in stories if s["dialect"]]
    if dropped:
        print("Skipped (dialect/phonetic spelling):", ", ".join(dropped))
    stories = [s for s in stories if not s["dialect"]]
    assign_levels(stories)
    library = fit_length(stories)

    index = {"levels": {}, "wpm": WPM}
    for lv in LEVELS:
        items = []
        for s in sorted(library[lv], key=lambda x: x["difficulty"]):
            sid = hashlib.sha1(f'{s["source"]}:{s["title"]}'.encode()).hexdigest()[:10]
            items.append({
                "id": sid, "title": s["title"], "author": s["author"], "level": lv.upper(),
                "words": s["words"], "minutes": max(1, round(s["words"] / WPM[lv])),
                "source": f"https://www.gutenberg.org/ebooks/{s['source']}",
                "credit": s.get("credit", ""),
                "paragraphs": s["paragraphs"],
            })
        with open(os.path.join(args.out, f"{lv}.json"), "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, separators=(",", ":"))
        index["levels"][lv.upper()] = len(items)
        print(f"{lv.upper()}: {len(items):3d} stories")
    with open(os.path.join(args.out, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, indent=1)


if __name__ == "__main__":
    main()
