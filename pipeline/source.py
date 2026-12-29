"""Reads the official journal list and downloads its PDF files."""
import html
import re
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

BASE = "https://search.ipindia.gov.in/IPOJournal/Journal"
AGENT = "Mozilla/5.0 (compatible; journal-window-indexer)"


@dataclass
class Listing:
    no: int
    published: date
    files: list[str] = field(default_factory=list)


def parse_list(page: str) -> list[Listing]:
    out = []
    for row in re.split(r"<tr[^>]*>", page):
        cells = [c.strip() for c in re.findall(r"<td>([^<]*)</td>", row)]
        files = [html.unescape(f) for f in re.findall(r'name="FileName" value="([^"]*)"', row)]
        if len(cells) < 4 or not cells[1].isdigit() or not files:
            continue
        try:
            published = datetime.strptime(cells[2], "%d/%m/%Y").date()
        except ValueError:
            continue
        out.append(Listing(int(cells[1]), published, files))
    return out


def _open(url: str, data: bytes | None = None, timeout: int = 300):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": AGENT})
    return urllib.request.urlopen(req, timeout=timeout)


def fetch_list() -> list[Listing]:
    last = None
    for attempt in range(3):
        try:
            with _open(f"{BASE}/Trademark", timeout=120) as r:
                found = parse_list(r.read().decode("utf-8", "replace"))
            if found:
                return found
            last = RuntimeError("the official list had no journals in it; its layout may have changed")
        except OSError as e:
            last = e
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"could not read the official journal list: {last}")


def download(file_name: str, to: Path) -> None:
    body = urllib.parse.urlencode({"FileName": file_name}).encode()
    last = None
    for attempt in range(3):
        try:
            with _open(f"{BASE}/ViewJournal", body) as r, to.open("wb") as f:
                while chunk := r.read(1 << 20):
                    f.write(chunk)
            with to.open("rb") as f:
                head = f.read(5)
                f.seek(max(0, to.stat().st_size - 2048))
                tail = f.read()
            if head == b"%PDF-" and b"%%EOF" in tail:
                return
            last = RuntimeError("not a complete PDF")
        except OSError as e:
            last = e
        time.sleep(5 * (attempt + 1))
    to.unlink(missing_ok=True)
    raise RuntimeError(f"could not download {file_name}: {last}")
