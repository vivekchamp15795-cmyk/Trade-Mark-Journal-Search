# Oppose By

A free website that searches only the Indian Trade Marks Journals still inside
their four-month opposition window. A closed journal is deleted everywhere.

## Commands
- `npm test`: all tests (Python and JavaScript). Run before every commit.
- `python3 -m pipeline update --only 2293`: fetch one journal, delete expired ones, build `dist/`
- `python3 -m pipeline purge`: delete expired journals and rebuild, no network
- `python3 -m pipeline status`: what is stored and when each journal goes
- `python3 -m http.server 8000 -d dist`: view the site at http://localhost:8000

Needs Python 3.13, Node 22, `poppler-utils`, `tesseract-ocr`, and `pip install -r requirements.txt`.

## Stack
Plain HTML, CSS and JavaScript modules, with no framework and no build step. Python pipeline.
GitHub Actions runs it twice a day and publishes to GitHub Pages. No database, no server.

## Folders
- `pipeline/deadline.py`: the only Python code that decides when a window closes
- `pipeline/source.py` official list and PDFs, `parse.py` text to records, `images.py` pictures and OCR
- `pipeline/store.py`: `data/journals/<no>/`, purge and ingest. `build.py`: writes `dist/`
- `web/js/deadline.js` dates, `match.js` name comparison, `worker.js` search, `app.js` pages
- `data/` and `dist/` are generated and never committed

## The deletion rule: never break this
- A journal is kept for 3 days after its last date (`GRACE_DAYS`), then deleted. The last date shown never moves.
- One journal is one folder. Deleting it must remove its marks, pictures, index and details.
- Never commit journal data or PDFs: git history would keep them for ever.
- Purge runs before any network call, so a Registry outage cannot keep an old journal.
- `dist/` is rebuilt from nothing each time. Do not add a service worker or any other cache.
- The browser must also hide closed journals (`openJournals`) and drop saved marks from them.
- Any new place that stores journal data needs a deletion step and a test for it.

## Design tokens (`web/styles.css`)
- Page `--bg`, card `--card`, text `--ink`, brand `--main` (deep green)
- Deadline colours: `--now` up to 7 days, `--soon` up to 30, `--calm` after. Use them for nothing else.
- Archivo font only; wide for headings. Corners 2px. Touch targets at least 44px. Light and dark.

## Conventions
- Text from PDFs is untrusted: always pass it through `esc()` before it goes into HTML.
- No inline `style=""` or `<script>`: the content security policy blocks them.
- Plain, short words. Say what software worked out and what the Journal printed.
- Never say a name is "free" or "available". Never state a deadline as legal advice.

## Do not
- Copy code, words, images, names or data files from any other trade mark search site
- Add accounts, tracking or a paid service without asking
- Fetch the Registry's site faster than three files at a time
