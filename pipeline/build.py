"""Writes the finished site to dist/. It is rebuilt from nothing every time, so
only journals that are in the store now can be in it."""
import hashlib
import json
import re
import shutil
from collections import defaultdict
from datetime import date
from pathlib import Path

from .deadline import is_open, last_day_kept, oppose_by
from .store import load, official, stored

SHARD = 100
STOP = set("and the for all other than not with from use used being included class goods services "
           "their thereof its such etc relating namely made are any".split())


def _dump(path: Path, obj) -> str:
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, "utf8")
    return hashlib.sha256(text.encode()).hexdigest()[:10]


def build(root: Path, web: Path, dist: Path, today: date) -> dict:
    shutil.rmtree(dist, ignore_errors=True)
    shutil.copytree(web, dist)
    (dist / "data" / "j").mkdir(parents=True)
    journals = []
    for no, folder in sorted(stored(root).items(), reverse=True):
        j = load(folder)
        published = date.fromisoformat(j["published"])
        if not is_open(published, today):
            continue
        out = dist / "data" / "j" / str(no)
        (out / "d").mkdir(parents=True)
        marks = j["marks"]
        # flags: 1 = has a picture, 2 = name read from the picture by software
        rows = [[m["app"], m["name"], m["proprietor"], m["classes"], m["page"],
                 (1 if m.get("logo") else 0) | (2 if m.get("read") else 0)] for m in marks]
        words = defaultdict(list)
        for i, m in enumerate(marks):
            for w in set(re.findall(r"[a-z]{3,}", m["goods"].lower())) - STOP:
                words[w].append(i)
        v = _dump(out / "index.json", rows) + _dump(out / "goods.json", words)
        for s in range(0, len(marks), SHARD):
            v += _dump(out / "d" / f"{s // SHARD}.json", [
                [m["filed"], m["kind"], m["goods"], m["used"], m["office"], m["intl"], m["file"], m["pdf_page"]]
                for m in marks[s:s + SHARD]])
        if (folder / "logo").exists():
            shutil.copytree(folder / "logo", out / "logo")
        journals.append({"no": no, "published": j["published"], "oppose_by": oppose_by(published).isoformat(),
                         "last_day": last_day_kept(published).isoformat(), "marks": len(marks),
                         "pictures": sum(1 for m in marks if not m["name"] or m.get("read")),
                         "unnamed": sum(1 for m in marks if not m["name"]), "files": j["files"],
                         "v": hashlib.sha256(v.encode()).hexdigest()[:10]})
    known, have = official(root, today), {j["no"] for j in journals}
    manifest = {"built": today.isoformat(), "checked": known["checked"], "journals": journals,
                "missing": [j["no"] for j in known["open"] if j["no"] not in have]}
    _dump(dist / "data" / "manifest.json", manifest)
    (dist / ".nojekyll").touch()
    return manifest
