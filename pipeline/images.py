"""Pulls each mark's picture out of the PDF and reads any name in it (OCR).

Tesseract goes first because it is quick. What it cannot read goes to RapidOCR,
which is slower but better at logos. Either may be missing; the other still works.
"""
import re
import shutil
import subprocess
import tempfile
import threading
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from os import cpu_count, environ
from pathlib import Path

from PIL import Image, ImageOps

try:
    import numpy
    from rapidocr_onnxruntime import RapidOCR
except ImportError:
    RapidOCR = None

Image.MAX_IMAGE_PIXELS = 60_000_000
SIZE = (320, 200)


def pick_images(listing: str) -> dict[int, tuple[int, int]]:
    """pdfimages -list output -> {pdf page: (area, image number)}, without repeated page furniture."""
    rows = []
    for line in listing.splitlines()[2:]:
        p = line.split()
        if len(p) >= 12 and p[2] == "image":
            obj = next((f"{a} {b}" for a, b in zip(p[9:], p[10:]) if a.isdigit() and b.isdigit()), p[1])
            rows.append((int(p[0]), int(p[1]), int(p[3]) * int(p[4]), obj))
    pages = Counter(obj for _, obj in {(pg, o) for pg, _, _, o in rows})
    best: dict[int, tuple[int, int]] = {}
    for pg, num, area, obj in rows:
        if pages[obj] <= 5 and area > best.get(pg, (0, 0))[0]:
            best[pg] = (area, num)
    return best


def clean_ocr(tsv: str, sure: int = 60) -> str:
    words = []
    for line in tsv.splitlines()[1:]:
        p = line.split("\t")
        if len(p) == 12 and float(p[10]) >= sure:
            w = re.sub(r"^\W+|\W+$", "", p[11])
            if len(re.sub(r"\W", "", w)) >= 2 or w.isdigit():
                words.append(w)
    s = " ".join(words[:12])
    return s if len(re.sub(r"[\W\d_]", "", s)) >= 3 else ""


def _read(im: Image.Image, tmp: Path) -> str:
    grey = im.convert("L")
    grey.thumbnail((1000, 1000))
    if max(grey.size) < 600:
        k = 600 / max(grey.size)
        grey = grey.resize((max(1, round(grey.width * k)), max(1, round(grey.height * k))))
    grey = ImageOps.expand(ImageOps.autocontrast(grey), 20, fill=grey.getpixel((0, 0)))
    # Scattered words first; then light-on-dark, and one block of text.
    for image, mode, sure in ((grey, "11", 60), (ImageOps.invert(grey), "11", 60), (grey, "6", 70)):
        image.save(tmp)
        r = subprocess.run(["tesseract", str(tmp), "-", "--psm", mode, "-l", "eng", "tsv"],
                           capture_output=True, text=True, timeout=60, env={**environ, "OMP_THREAD_LIMIT": "1"})
        if r.returncode == 0 and (text := clean_ocr(r.stdout, sure)):
            return text
    return ""


_local = threading.local()


def read_logo(im: Image.Image) -> str:
    if RapidOCR is None:
        return ""
    if not hasattr(_local, "engine"):
        _local.engine = RapidOCR(intra_op_num_threads=1)
    im = im.copy()
    im.thumbnail((400, 400))
    im = ImageOps.expand(im, 40, fill=im.getpixel((0, 0)))  # it misses letters that touch the edge
    found, _ = _local.engine(numpy.array(im)[:, :, ::-1])
    words = [t.strip() for _, t, sure in (found or []) if float(sure) >= 0.6]
    return " ".join([w for w in words if len(re.sub(r"\W", "", w)) >= 2][:8])


def _one(src: Path, dest: Path, ocr: bool) -> str:
    try:
        with Image.open(src) as im:
            if im.mode in ("LA", "PA", "RGBA"):
                im = im.convert("RGBA")
                bg = Image.new("RGB", im.size, "white")
                bg.paste(im, mask=im.getchannel("A"))
                im = bg
            im = im.convert("RGB")
            text = ""
            if ocr:
                if shutil.which("tesseract"):
                    text = _read(im, src.with_suffix(".ocr.png"))
                text = text or read_logo(im)
            im.thumbnail(SIZE)
            im.save(dest, "WEBP", quality=55, method=4)
            return text
    except Exception:  # one damaged picture must not stop a journal
        return ""


def add_images(pdf: Path, records: list[dict], logo_dir: Path) -> None:
    listing = subprocess.run(["pdfimages", "-list", str(pdf)], capture_output=True, text=True, check=True).stdout
    on_page = pick_images(listing)
    first_num: dict[int, int] = {}
    for p in (l.split() for l in listing.splitlines()[2:]):
        first_num.setdefault(int(p[0]), int(p[1]))
    logo_dir.mkdir(parents=True, exist_ok=True)

    # A long list of goods pushes the picture on to a later page of the same record.
    jobs = defaultdict(list)
    for r in records:
        found = [(*on_page[pg], pg) for pg in range(r["pdf_page"], r["last_page"] + 1) if pg in on_page]
        if found:
            _, num, pg = max(found)
            jobs[(pg - 1) // 60].append((r, pg, num))

    def chunk(k: int) -> None:
        first, last = k * 60 + 1, (k + 1) * 60
        # pdfimages numbers its output from 0 at the first page asked for.
        base = min(n for pg, n in first_num.items() if first <= pg <= last)
        with tempfile.TemporaryDirectory(dir=logo_dir.parent) as tmp:
            subprocess.run(["pdfimages", "-png", "-p", "-f", str(first), "-l", str(last), str(pdf), f"{tmp}/i"],
                           capture_output=True, check=True)
            for r, pg, num in jobs[k]:
                src = next(Path(tmp).glob(f"i-*{pg:03d}-{num - base:03d}.png"), None)
                if src:
                    dest = logo_dir / f"{r['app']}.webp"
                    text = _one(src, dest, not r["name"])
                    r["logo"] = dest.exists()
                    if text:
                        r["name"], r["read"] = text, True

    with ThreadPoolExecutor(cpu_count() or 2) as pool:
        list(pool.map(chunk, sorted(jobs)))
