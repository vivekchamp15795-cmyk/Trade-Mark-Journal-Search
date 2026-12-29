"""The working store: data/journals/<number>/ holds everything about one journal."""
import json
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from . import source
from .deadline import is_open, last_day_kept
from .images import add_images
from .parse import parse_pages, printed_date


def journals_dir(root: Path) -> Path:
    return root / "journals"


def load(folder: Path) -> dict:
    return json.loads((folder / "marks.json").read_text("utf8"))


def stored(root: Path) -> dict[int, Path]:
    d = journals_dir(root)
    return {int(p.name): p for p in d.iterdir() if p.is_dir() and p.name.isdigit()} if d.exists() else {}


def purge(root: Path, today: date) -> list[int]:
    """Deletes every journal whose window has closed, and any unfinished download.

    Needs no network, so an outage at the Registry can never keep an old journal alive.
    """
    gone = []
    shutil.rmtree(root / "tmp", ignore_errors=True)
    for no, folder in sorted(stored(root).items()):
        head = folder / "published.txt"
        if not head.exists():  # half-written: fetch it again
            shutil.rmtree(folder)
            continue
        published = date.fromisoformat(head.read_text().strip())
        if today > last_day_kept(published):
            shutil.rmtree(folder)
            gone.append(no)
    return gone


def _text(pdf: Path, mode: str) -> list[str]:
    r = subprocess.run(["pdftotext", mode, "-enc", "UTF-8", str(pdf), "-"], capture_output=True, check=True)
    return r.stdout.decode("utf8", "replace").split("\f")[:-1]


def ingest(root: Path, item: source.Listing) -> int:
    tmp_root = root / "tmp"
    tmp_root.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=tmp_root) as t:
        work = Path(t)
        out = work / "out"
        (out / "logo").mkdir(parents=True)
        pdfs = [work / f"{i}.pdf" for i in range(len(item.files))]
        with ThreadPoolExecutor(3) as pool:  # gentle on the Registry's server
            list(pool.map(source.download, item.files, pdfs))
        marks: dict[int, dict] = {}
        for i, pdf in enumerate(pdfs):
            layout = _text(pdf, "-layout")
            no, printed = printed_date("\n".join(layout[:12]))
            if no and (no != item.no or printed != item.published.isoformat()):
                raise RuntimeError(f"{item.files[i]} says it is No. {no} of {printed}, "
                                   f"the list says No. {item.no} of {item.published}")
            found = parse_pages(_text(pdf, "-raw"), layout)
            add_images(pdf, found, out / "logo")
            for r in found:
                r["file"] = i
                marks.setdefault(r["app"], r)
            pdf.unlink()
        if not marks:
            raise RuntimeError(f"no marks found in journal {item.no}; the PDF layout may have changed")
        (out / "marks.json").write_text(json.dumps(
            {"no": item.no, "published": item.published.isoformat(), "files": item.files,
             "marks": sorted(marks.values(), key=lambda r: r["page"])}, ensure_ascii=False), "utf8")
        (out / "published.txt").write_text(item.published.isoformat())
        final = journals_dir(root) / str(item.no)
        final.parent.mkdir(parents=True, exist_ok=True)
        shutil.rmtree(final, ignore_errors=True)
        out.rename(final)
    return len(marks)


def remember_list(root: Path, listing: list[source.Listing], today: date) -> None:
    """Keeps the open part of the official list, so the site can say what it is missing."""
    root.mkdir(parents=True, exist_ok=True)
    (root / "official.json").write_text(json.dumps({"checked": today.isoformat(), "open": [
        {"no": j.no, "published": j.published.isoformat()} for j in listing if is_open(j.published, today)]}))


def official(root: Path, today: date) -> dict:
    f = root / "official.json"
    if not f.exists():
        return {"checked": "", "open": []}
    d = json.loads(f.read_text())
    d["open"] = [j for j in d["open"] if is_open(date.fromisoformat(j["published"]), today)]
    return d


def wanted(root: Path, listing: list[source.Listing], today: date) -> list[source.Listing]:
    """Open journals not stored yet, or whose official files have changed. Soonest deadline first."""
    have = stored(root)
    need = [j for j in listing if is_open(j.published, today)
            and (j.no not in have or load(have[j.no])["files"] != j.files)]
    return sorted(need, key=lambda j: j.published)
