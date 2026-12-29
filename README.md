# Oppose By

Search only the Indian Trade Marks Journals that can still be opposed. When a journal's
four-month window closes, the journal is kept for three more days and then deleted from the site
and from everything behind it.

The analysis, design blueprint and beginner's guide are in [docs/REPORT.md](docs/REPORT.md).

## Put it live (free)

1. On GitHub, open this repository's **Settings > Pages** and set **Source** to **GitHub Actions**.
   Free GitHub accounts need the repository to be public for this.
2. That is all. The site updates by itself at 00:07 and 14:07 Indian time. The first runs are long: each
   stops taking new journals after four hours, and the next one carries on. The site says which journals
   are still missing. To start a run at once, open **Actions > Update open journals > Run workflow**.

To pause the schedule, open **Settings > Secrets and variables > Actions > Variables** and add `SITE_ON` = `false`.

GitHub runs schedules only from the default branch, often a few minutes late, and pauses them in a
public repository after 60 days without a commit. The browser hides closed journals on its own in the meantime.

## What happens when a window closes

The last date is four calendar months from the journal's date. The journal stays through that day
and three more, because a last date on a Registry holiday may move to the next working day. In those
days the site says the last date has passed. After midnight, Indian time, the next run removes it from:

| Place | How |
|---|---|
| Journal store (records, pictures) | the journal's folder is deleted |
| Official PDFs | already deleted as soon as they were read |
| Live site | rebuilt from nothing without it |
| GitHub caches and build files | older caches deleted; build files kept for one day |
| Visitors' browsers | hidden at that midnight, and saved marks from it removed on the next visit |

To change the three days, add the variable `GRACE_DAYS` in the same place (`0` deletes the next day).
The last date shown does not change.

## Run it on your computer

```bash
pip install -r requirements.txt
```
```bash
python3 -m pipeline update --only 2293
```
```bash
python3 -m http.server 8000 -d dist
```

You also need `poppler-utils` and `tesseract-ocr`. Run the tests with `npm test`.

## Limits

- Names inside pictures are read by software. Some are partial and some cannot be read; the site marks both.
- Closeness is a sorting aid, not a legal opinion.
- Source: Trade Marks Journal, Government of India. Not connected with the Registry. The Journal is the authority.
