"""Turns journal text into one record per advertised application.

The Registry has used two layouts inside the current window:
  * labelled ("Application Number: 123 ..."), from 5 October 2026
  * positional (number and date on one line, then fixed-order lines), before it
"""
import re
from datetime import datetime

OFFICES = {"DELHI", "MUMBAI", "CHENNAI", "KOLKATA", "AHMEDABAD", "IR DIVISION"}
OLD_NO = re.compile(r"^\s*(\d{5,8})\s+(\d\d/\d\d/\d{4})\s*$", re.M)
NEW_NO = re.compile(r"Application Number:\s*(\d{5,8})")
OLD_HEAD = re.compile(r"Trade Marks Journal No:\s*\d+\s*,\s*[\d/]+(?:.*?Class\s+(\d+))?")
MARK_TITLE = re.compile(r"Advertised Trade Mark[ \t]*")


def _iso(s: str) -> str:
    for f in ("%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(s, f).date().isoformat()
        except ValueError:
            pass
    return ""


def _flat(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def _value(s: str) -> str:
    """Drops the start of the next label, printed in Hindi with a trailing slash."""
    lines = s.rstrip().splitlines()
    if len(lines) > 1 and re.search(r"[\u0900-\u097f][^\n]*/\s*$", lines[-1]):
        lines.pop()
    return _flat(" ".join(lines))


def _page_no(text: str) -> tuple[str, int]:
    """Cuts the printed page number off the foot of a page."""
    m = re.search(r"\n?[ \t]*(\d{1,5})\s*$", text)
    return (text[: m.start()], int(m[1])) if m else (text, 0)


def _used(s: str) -> str:
    m = re.search(r"\d\d/\d\d/\d{4}", s)
    return _iso(m[0]) if m else ""


def _name(lines: list[str]) -> str:
    # Damaged Devanagari comes out as private-use characters: not a usable name.
    s = _flat(" ".join(lines))
    s = re.sub(r"[\ue000-\uf8ff\ufffd\x00-\x1f]", "", s)
    return s if re.search(r"\w", s) else ""


def _record(app, filed, page, pdf_page, **kw) -> dict:
    r = dict(app=int(app), filed=filed, name="", proprietor="", kind="", classes=[], goods="",
             used="", office="", intl="", page=page, pdf_page=pdf_page)
    r.update(kw)
    return r


def _between(t: str, start: str, *ends: str) -> str:
    m = re.search(start, t)
    if not m:
        return ""
    rest = t[m.end():]
    # Each value stops at the line that holds the next label (which starts in Hindi).
    stops = [e.start() for p in ends if (e := re.search(r"\n[^\n]*" + p, rest))]
    return rest[: min(stops)] if stops else rest


def _new(text: str, page: int, pdf_page: int) -> dict:
    app = NEW_NO.search(text)[1]
    filed = re.search(r"Date of Filing:\s*(\d\d-\d\d-\d{4})", text)
    cls = _between(text, r"(?m)^[^\n]*/\s*Class[ \t]+(?=\d)", r"Description of")
    goods = _between(text, r"Goods/Services", r"/\s*Used Since", r"Advertised Trade Mark")
    classes = [int(c) for c in re.findall(r"\d+", cls.split("(")[0]) if 1 <= int(c) <= 45]
    if not classes:
        classes = [int(c) for c in re.findall(r"(?m)^\s*Class\s*(\d{1,2})\s*:", goods) if 1 <= int(c) <= 45]
    mark = MARK_TITLE.split(text, 1)
    intl = re.search(r"International Registration No\.?\s*(\d+)", text)
    return _record(
        app, _iso(filed[1]) if filed else "", page, pdf_page,
        name=_name(mark[1].splitlines()) if len(mark) > 1 else "",
        proprietor=_value(_between(text, r"Proprietor/Applicant(?!\s*Address)", r"Proprietor/Applicant Address",
                                   r"Type of Applicant")),
        kind=_flat(_between(text, r"Type of Applicant", r"/\s*Class")),
        classes=sorted(set(classes)), goods=re.sub(r"\bClass\s*(\d{1,2})\s*:\s*", r"Class \1: ", _flat(goods)),
        used=_used(_between(text, r"Used Since", r"/\s*Jurisdiction")),
        office=_flat(_between(text, r"/\s*Jurisdiction", r"Condition And")),
        intl=intl[1] if intl else "")


def _old(text: str, page: int, pdf_page: int) -> dict:
    m = OLD_NO.search(text)
    head = OLD_HEAD.search(text)
    cls = int(head[1]) if head and head[1] else 0
    before = [l.strip() for l in text[head.end() if head else 0: m.start()].splitlines() if l.strip()]
    before = [l for l in before if not re.match(r"Priority claimed|International Registration designating", l)]
    lines = [l.strip() for l in text[m.end():].splitlines() if l.strip()]
    intl = ""
    if lines and (x := re.search(r"International Registration No\.\s*:\s*(\d+)", lines[0])):
        intl, lines = x[1], lines[1:]
    office_at = next((i for i, l in enumerate(lines) if l.upper() in OFFICES), None)
    used_at = next((i for i, l in enumerate(lines) if re.match(r"(Proposed to be Used|Used Since)", l, re.I)), None)
    svc = next((i for i, l in enumerate(lines) if l.startswith("Address for service")), None)
    body_end = next((i for i in (svc, used_at, office_at) if i is not None), len(lines))
    start = office_at if office_at is not None else used_at
    goods = lines[start + 1:] if start is not None else []
    text_goods = _flat(" ".join(goods))
    classes = [cls] if 1 <= cls <= 45 else [int(c) for c in re.findall(r"\bCl\.(\d{1,2});", text_goods)]
    return _record(
        m[1], _iso(m[2]), page, pdf_page, name=_name(before),
        proprietor=_flat(lines[0]) if lines else "",
        kind=lines[body_end - 1] if body_end > 1 and not intl else "",
        classes=sorted({c for c in classes if 1 <= c <= 45}),
        goods=re.sub(r"\bCl\.(\d{1,2});", r" Class \1: ", text_goods).strip(),
        used=_used(lines[used_at]) if used_at is not None else "",
        office=lines[office_at].upper() if office_at is not None else "", intl=intl)


def printed_date(layout_text: str) -> tuple[int, str]:
    """The number and date printed on the journal itself, to check the list against."""
    m = re.search(r"Trade Marks Journal No:\s*(\d+)[\s,]*(?:Date:\s*)?(\d\d/\d\d/\d{4})", layout_text)
    return (int(m[1]), _iso(m[2])) if m else (0, "")


def parse_pages(raw: list[str], layout: list[str]) -> list[dict]:
    """raw/layout: the text of each PDF page, in reading order and in page layout."""
    out: list[dict] = []
    cur = None  # [is_new, text, page, pdf_page, last_pdf_page]

    def close():
        nonlocal cur
        if cur:
            rec = (_new if cur[0] else _old)(cur[1], cur[2], cur[3])
            rec["last_page"] = cur[4]
            out.append(rec)
        cur = None

    for i, (r, l) in enumerate(zip(raw, layout), 1):
        if NEW_NO.search(r):
            close()
            text, no = _page_no(r)
            cur = [True, text, no, i, i]
        elif OLD_NO.search(l) and OLD_HEAD.search(l):
            close()
            text, no = _page_no(l)
            cur = [False, text, no, i, i]
        elif cur and cur[0] and not MARK_TITLE.search(cur[1]) and r.strip():
            cur[1] += "\n" + _page_no(r)[0]          # goods run on to the next page
            cur[4] = i
        elif cur and not cur[0] and l.strip() and not OLD_HEAD.search(l) and "APPL NO" not in l:
            cur[1] += "\n" + _page_no(l)[0]
            cur[4] = i
        else:
            close()                                   # notices, renewals, corrigenda
    close()
    return out
