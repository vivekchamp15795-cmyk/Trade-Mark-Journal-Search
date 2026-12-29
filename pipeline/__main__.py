"""python -m pipeline update            delete expired, fetch new, rebuild dist/
python -m pipeline purge             delete expired and rebuild (no network)
python -m pipeline status            show what is stored and when it goes"""
import argparse
import os
import sys
import time
from datetime import date
from pathlib import Path

from . import source, store
from .build import build
from .deadline import last_day_kept, today_ist


def main() -> int:
    p = argparse.ArgumentParser(prog="pipeline", description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    p.add_argument("command", choices=["update", "purge", "status"])
    p.add_argument("--data", type=Path, default=Path("data"))
    p.add_argument("--dist", type=Path, default=Path("dist"))
    p.add_argument("--only", type=int, nargs="+", help="fetch only these journal numbers")
    p.add_argument("--minutes", type=int, default=0, help="start no new journal after this many minutes")
    p.add_argument("--today", type=date.fromisoformat, default=None, help="pretend it is this date (for testing)")
    a = p.parse_args()
    today = a.today or today_ist()
    web = Path(__file__).resolve().parent.parent / "web"

    if a.command == "status":
        for no, f in sorted(store.stored(a.data).items()):
            pub = date.fromisoformat((f / "published.txt").read_text().strip())
            print(f"{no}  published {pub}  last day {last_day_kept(pub)}  {(last_day_kept(pub) - today).days} days left")
        return 0

    gone = store.purge(a.data, today)
    print(f"Deleted, window closed: {', '.join(map(str, gone)) or 'none'}", flush=True)
    problems, began = [], time.monotonic()
    added = 0
    if a.command == "update":
        try:
            listing = source.fetch_list()
            store.remember_list(a.data, listing, today)
            need = store.wanted(a.data, listing, today)
        except RuntimeError as e:
            need = []
            problems.append(str(e))
        for item in need:
            if a.only and item.no not in a.only:
                continue
            if a.minutes and time.monotonic() - began > a.minutes * 60:
                print("Time is up; the next run carries on from here.", flush=True)
                break
            try:
                n = store.ingest(a.data, item)
                print(f"Added {item.no} ({item.published}): {n} marks", flush=True)
                added += 1
            except Exception as e:  # keep the other journals going; report at the end
                problems.append(f"journal {item.no}: {e}")
    m = build(a.data, web, a.dist, today)
    changed = bool(added or gone)
    print(f"Site has {len(m['journals'])} journals, {sum(j['marks'] for j in m['journals'])} marks; "
          f"still to load: {', '.join(map(str, m['missing'])) or 'none'}")
    if out := os.environ.get("GITHUB_OUTPUT"):
        with open(out, "a") as f:
            f.write(f"changed={'true' if changed else 'false'}\njournals={len(m['journals'])}\n")
    for x in problems:
        print(f"::error::{x}" if os.environ.get("GITHUB_ACTIONS") else f"PROBLEM: {x}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
