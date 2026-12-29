# Report: analysis, blueprint and build guide

**Executive summary**

1. The site studied (search.youriplawyer.in) is a fast, free search of recent Trade Marks Journals that runs inside the visitor's browser.
2. Its strength is clarity: one question, one box, and each result says why it is close and by when to oppose it.
3. The new site, **Oppose By** (a working name), narrows this to one job: only journals whose opposition window is open.
4. A closed journal is kept for three more days, then deleted from the store, the live site, the caches and the visitor's browser.
5. It is already built in this repository. It costs nothing to run on GitHub, and Part 3 shows how to rebuild, change and publish it.

Studied on 29 December 2026. **O** = observed directly. **I** = inferred. The site's robots.txt disallows `/api/` and `/orders/`, so those were blocked during the study. Signed-in features, e-mails and the reports they make were not seen.

The brief left the theme and technical level blank. I assumed "an opposition-window search for Indian trade marks" and "beginner".

---

# Part 1. Reverse-engineering report

## 1. Overview

- **O** Purpose: find marks in recent journals close to yours, by name, logo, proprietor or goods.
- **O** Value: free, no login for a name search, all 45 classes at once.
- **O** Main actions: Search; then Open official Journal, Save, Add to My marks, Report or export.
- **I** Audience: trade mark attorneys and brand owners. Evidence: words such as "common to the trade", opposition dates, and a judgments tool.
- **I** It also promotes the owner's other products; two of them, YIP Note and YIP Court, appear in a band above every page's footer.

## 2. Information architecture

**O** Header: Search, My marks, Research, Browse, Saved, theme switch. On mobile the five links become a bottom bar with icons. The footer holds product links, a disclaimer and source credit.

| Page | URL (**O**) |
|---|---|
| Home | `#/` |
| Results | `#/search?q=...&o={"mine":[5]}` (filters as JSON in the URL) |
| One mark | `#/m/<application number>` |
| My marks | `#/watch` |
| Research: 5 tools | `#/research?t=word`, `t=law`, `t=list` and others |
| Browse by trade | `#/browse` |
| Saved | `#/saved` |
| Coverage | `#/journals` |
| Explainer, about | `#/how`, `#/about` |
| Privacy | `/privacy` (a real page) |

## 3. Page layouts, top to bottom (all **O**)

- **Home:** question headline; search tabs (Name, Logo, Proprietor, Goods, More); large box; coverage line; one-line promise; explainer button; seasonal drawing; grid of new marks; four links to deeper tools; product band; disclaimer.
- **Results:** same tabs and box, small; coverage; class grid and filters at left; count; deadline caution; actions; sort; Cards, Table or List; results.
- **Result card:** tick box, picture, name with the shared letters highlighted, class and owner, reasons, goods, number and dates, "Oppose by" chip, score with four bars.
- **Mark:** picture and actions at left; name, status chips and facts at right; goods; similar marks; the owner's other marks; notes.
- **My marks:** headline, text box, add logos, Excel or CSV, template, applicant tracker.
- **Coverage:** four totals, then a table of every journal with counts of what could not be read.
- **Browse:** search box, 12 plain-language trades, class number option.

## 4. Design system (**O**, from its published CSS)

| Token | Light | Dark | Use |
|---|---|---|---|
| Paper | `#fff` | `#101418` | page |
| Sunk | `#f4f5f7` | `#1a2027` | quiet areas, chips |
| Ink | `#15171b` | `#edf0f4` | text, selected tab |
| Muted | `#59606b` | `#a3acb9` | secondary text |
| Rules | `#e2e5ea`, `#b7bdc7` | `#28303a`, `#465160` | lines, borders |
| Red | `#a3161d` | `#ff9196` | links, actions |
| Gold | `#ffd978`, `#c98a12` | `#6b4e12`, `#e0a63a` | shared letters, score bars |
| Warning | `#8a5300` on `#fdf0d5` | `#f3c771` on `#2f2612` | notices |

| Property | Value |
|---|---|
| Font | Anek Latin (variable), one family |
| Body | 17px, line height 1.5 |
| H1 | 1.9 to 3.1rem, weight 640, line height 1.06, tight spacing |
| H2 | 1.42rem, weight 640 |
| Small text | .8, .88, .95rem |
| Container | 76rem at most |
| Main breakpoints | 46rem (most rules), 58 to 62rem, 72rem |
| Radii | 6, 9, 12, 16px |
| Shadows | almost none; thin lines instead |
| Icons | thin outline icons, simple line drawings |

## 5. Component inventory (**O** unless marked)

| Component | States seen |
|---|---|
| Button: solid red, outlined, text only | hover shade, press shrinks to 98%, disabled 50% |
| Search tabs and view switch | selected is black with white text |
| Search box | focus shows a red border with a soft glow |
| Class grid, 45 cells | selected is red |
| Result card, table, list | tick box; keyboard selection (j, k, x) |
| Score block | number, word such as "Very close", four bars |
| Status chip | plain; adds "2 days left" when near |
| Notice band | amber, with a retry link |
| Collapsible sections | open, closed |
| Trade tiles, logo grid | whole tile is a link |
| Empty and not-found pages | a sentence and a way on |
| Dialogs, form errors | **I** present in the code; not triggered |

## 6. Interactions and motion

- **O** Short 120 to 200ms transitions on controls; longer staged motion only in the explainer, which can be paused.
- **O** Respects reduced-motion settings. Has keyboard shortcuts, shown on About.
- **O** "Opening..." text while data loads. **I** The home drawing changes with the season.

## 7. Responsive behaviour (**O**)

- Desktop: filters beside results. Mobile: a Filters button, icon actions, a bottom bar, and the score under the picture.
- Tablet follows the desktop header with less room.

## 8. Functionality and implied back end

- **O** Name search runs in the browser: the page downloads compressed index files and searches in a worker.
- **O** Details come in small files, fetched only for the results on screen. Logos are separate WebP files by journal.
- **O** Google sign-in, saved lists and e-mailed reports are described on the privacy page.
- **O** 18 journals covered, 2276 to 2293, with 1,07,273 marks. Its text says some tools also look in "older Journals".
- **I** A scheduled job reads the official PDFs, runs text recognition on pictures, and publishes static files.

## 9. Tech stack

| Part | Finding | Evidence |
|---|---|---|
| Hosting, CDN | Cloudflare **O** | response headers, privacy page |
| Build tool | Vite with Rolldown **O** | `__vite__mapDeps`, `rolldown-runtime` file |
| CSS tool | Lightning CSS **O** | `--lightningcss-light` variables |
| Framework | none recognised **I** | no known framework names in the main file |
| Analytics | Cloudflare Web Analytics, blocked by the site's own policy **O** | console error for `beacon.min.js` |
| E-mail, login | Resend, Google **O** | privacy page |
| Extra data | TradeMarx, in testing **O** | credit line |

## 10. Content strategy (**O**)

- Plain, short sentences in Indian usage ("namkeen", "chemist's shop"). Headlines are questions or two-beat promises.
- Trust comes from limits, not praise: it states what is not covered, what software worked out, and that the number is not a legal chance. There are no testimonials or client logos.

## 11. SEO, performance and accessibility

- **O** Good: title, description, share image, skip link, visible focus, 44px targets, labelled controls, strict security policy, dark mode.
- **O** Weak: all pages except privacy live behind `#`, so the sitemap has two addresses. Marks and guides cannot rank on their own.
- **O** About 2.4 MB of compressed index loads on the first visit. **I** Slow on a weak mobile connection.

## 12. What makes it work

1. The headline is the user's own question.
2. One large box, usable at once, with no login.
3. Every result gives a reason in words, not only a number.
4. The last date to oppose is on every result.
5. Chosen classes reorder results rather than hide them.
6. Search stays on the device, which suits confidential client work.
7. It says what it does not cover.
8. Searches live in the URL, so they can be shared.
9. The official Journal is one click away.
10. Results leave the site easily: reports, export, calendar.

---

# Part 2. Re-themed blueprint: Oppose By

The idea: **the deadline is the product.** The studied site ranks by likeness and shows a date. Oppose By starts from the time left, and holds nothing else.

"Oppose By" is a working name. Search the Registry for it before you launch.

## The change you asked for

| Rule | How it works |
|---|---|
| Which journals | Those on the official list whose date plus four calendar months has not passed |
| Last day | Included in full, Indian time |
| Extra days | Kept 3 more days, marked "last date passed" |
| Deletion | The first run after the third extra day, 00:07 |
| Deleted from | store, pictures, search index, live site, caches, visitors' saved marks |
| Registry site is down | Deletion still happens; nothing is lost from open journals |
| Update is late | The browser hides the closed journal by itself |
| New journal not loaded yet | The site names it under "Not searched" |

Four months comes from section 21(1) of the Trade Marks Act 1999 and rule 42 of the Trade Marks Rules 2017. When the last date falls on a day the Registry is closed, an opposition on the next working day may still be in time. The site does not know the Registry's holidays, so it keeps each journal 3 extra days, as you chose. `GRACE_DAYS` changes this.

## Sitemap and wireframes

| Page | Sections, top to bottom |
|---|---|
| Home `#/` | headline; search box with field choice; warning if a journal is missing; coverage; bars for each open journal, shortest first |
| Search `#/search` | box; filters (classes, scope, closing within, journal, unread pictures); count, order, table, CSV; results led by days left |
| Mark `#/m/<no>` | picture; name; last date; open Journal, save, calendar; facts; goods; similar open marks |
| Watchlist `#/watch` | your marks; check now; results by mark; print or CSV |
| Journals `#/journals` | each open journal, last date, marks, names not readable |
| Saved `#/saved` | saved marks by deadline; closed ones remove themselves |
| About `#/about` | coverage, limits, method, privacy |

## Design system

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f3f6f4` | `#0c1716` | page |
| `--card` | `#ffffff` | `#142321` | fields |
| `--ink` | `#10211f` | `#e6efec` | text |
| `--soft` | `#4b5f5c` | `#a2b5b0` | secondary text |
| `--main` | `#0b4f4a` | `#7fd0c3` | brand, actions |
| `--now` | `#b23a0e` | `#ff9d6b` | 7 days or less |
| `--soon` | `#8a5c00` | `#e8bd5c` | 30 days or less |
| `--calm` | `#0b6b5f` | `#7fd0c3` | more than 30 days |

| Property | Oppose By | Studied site |
|---|---|---|
| Colour | deep green; orange only for urgency | red, black and gold |
| Font | Archivo, wide headings (open licence) | Anek Latin |
| Corners | 2px | 6 to 16px |
| Signature | shrinking bar for each journal | seasonal drawing |
| Result leads with | days left | picture and score |
| Mobile menu | row under the name | bottom bar with icons |

## Features

| Must have (built) | Nice to have (not built) |
|---|---|
| Automatic add and delete | Search by logo likeness |
| Name, applicant, goods and number search | E-mail alerts (needs a server and logins) |
| Closeness by spelling and sound, with reasons | Company clearance report as a designed PDF |
| Classes, related classes, closing-soon filter | Hindi interface |
| Watchlist with CSV and print | Meaning and translation match |
| Saved marks, calendar file, official PDF | A page per mark that search engines can read |
| Light, dark, mobile, keyboard | Court decisions |

## Stack and hosting

| Choice | Why it suits a beginner |
|---|---|
| Plain HTML, CSS, JavaScript | nothing to compile or upgrade |
| Python with Poppler, Tesseract and RapidOCR | free, standard tools for PDFs and text in pictures |
| GitHub Actions and Pages | code, schedule and hosting in one free place |
| No database or server | nothing to pay for, patch or leak |

## Content you should supply

- Final name and logo, after clearance
- Who runs the site and how to contact them
- A disclaimer and privacy note reviewed by you
- Optional: a short guide to filing an opposition

---

# Part 3. Build it with Claude Code

**The site is already built here.** To publish it, go to step 6. Steps 3 and 4 show how to rebuild it yourself or change it.

## 1. Setup

Checked against Anthropic's documentation on 29 December 2026 ([setup](https://code.claude.com/docs/en/setup), [quickstart](https://code.claude.com/docs/en/quickstart)). Check there first if a command fails.

You need a Pro, Max, Ultra, Team, Enterprise or Console account. The free plan does not include Claude Code.

macOS, Linux or WSL:

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Windows PowerShell:

```powershell
irm https://claude.ai/install.ps1 | iex
```

On Windows, Git for Windows is optional but recommended. For this project WSL is easier, because Poppler and Tesseract install with one command there.

Check it, then start it in a folder:

```bash
claude --version
```
```bash
mkdir oppose-by && cd oppose-by && git init
```
```bash
claude
```

If something is wrong, run `claude doctor`.

**May have changed since older guides:** npm is no longer the main way to install; Homebrew and WinGet installs do not update themselves.

## 2. CLAUDE.md

Claude Code reads this file at the start of each session. Keep it under 200 lines. This is the project's own file:

```markdown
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
```

## 3 and 4. Milestones, prompts and checks

Give one prompt at a time. Commit after each milestone that passes its check.

**M1. Plan**

```text
Read CLAUDE.md. Plan this project before writing any code. List the files, the data
format for one journal, and every place journal data will be stored. For each place, say
how it is deleted when the window closes. Ask me about anything unclear.
```
Check: every storage place has a deletion step. Fix: "You missed [place]. Add its deletion step."

**M2. Deadlines first**

```text
Write pipeline/deadline.py and its tests. A window is four calendar months from the
publication date. 31 October gives 28 February, or 29 in a leap year. The journal is
open through the whole last day in Indian time, and is kept 3 more days in case the last
date was a holiday. Write the tests first and show them pass.
```
Check: 31 Aug 2026 gives 31 Dec 2026. Fix: "For [date] I expected [date]. Add that as a test, then fix it."

**M3. Official list and PDFs**

```text
Write pipeline/source.py. Read the journal list at
https://search.ipindia.gov.in/IPOJournal/Journal/Trademark and download files through
the same form the page uses. At most three at once, with retries. Check each file is a
complete PDF. Print the open journals with their last dates.
```
Check: compare the printed list with the official page.

**M4. Read the PDFs**

```text
Write pipeline/parse.py. Journals changed layout on 5 October 2026, so look at real pages
from before and after that date first. Extract number, date, name, applicant, classes,
goods, use claim, office and page. Report how many records lack each field.
```
Check: open the PDF and compare ten marks by hand, two of them multi-class. Fix: "Application [number] shows [wrong value]; the PDF says [right value]. Find the cause and check how many others it affects."

**M5. Pictures and names in them**

```text
Write pipeline/images.py. Save a small WebP of each mark's picture. Where no name is
printed, read it with Tesseract, then RapidOCR if that finds
nothing, and flag the name as read by software. If it cannot be
read, leave it empty. Never guess.
```
Check: look at twenty pictures beside the names read.

**M6. Store, delete, build**

```text
Write pipeline/store.py and build.py. One folder per journal. Purge runs first and needs no
network. dist/ is rebuilt from nothing. Test that after the last date no file name or
manifest entry for that journal remains, and that purge works when the Registry is down.
```
Check: run `python3 -m pipeline purge --today 2027-01-04` on a spare copy of `data/`, then `status`.

**M7. Design tokens and page shell**

```text
Build web/index.html and styles.css from the design tokens in CLAUDE.md: header,
navigation, footer, light and dark themes. Take screenshots at 390px and 1280px and fix
what looks wrong.
```
Check: resize the window, press Tab through the page, switch themes.

**M8. Search**

```text
Write match.js, worker.js and the search page. Compare spelling and sound, and say in words
why each result is close. Order by closeness, with my classes first. Hide closed journals
in the browser too. Test with revital, class 5.
```
Check: search five marks you know. Fix: "[A] should rank above [B] for [query], because [reason]. Add a test."

**M9. Other pages**

```text
Add the mark page, watchlist, journals, saved and about pages from docs/REPORT.md Part 2.
Saved marks must disappear when their journal closes.
```
Check: click every button once, on a phone as well.

**M10. Forms and errors**

```text
Try to break the forms: empty input, 500 marks, a wrong file type, Hindi names, HTML tags as
a mark, and no network. Fix what fails and show a plain message each time.
```

**M11. SEO and accessibility**

```text
Check titles, description, heading order, labels, contrast in both themes and keyboard use.
List the problems by importance, then fix them.
```

**M12. Automation**

```text
Write a GitHub Actions workflow that runs just after midnight Indian time and once in the
afternoon. It tests, updates, builds and publishes to GitHub Pages. Delete older caches so
that expired journals do not stay in them.
```
Check: the first run is green or names the journal that failed.

## 5. Working well with Claude Code

- **Plan first.** `Shift+Tab` changes the permission mode; use plan mode for anything larger than a small fix.
- **Give it a way to check itself:** a test, a screenshot or an expected result.
- **Review before you commit:** "Explain this change in plain words and what could go wrong."
- **Commit small.** Each milestone is a point you can return to.
- **Undo:** `Esc` twice on an empty prompt, or `/rewind`. This does not undo files changed by shell commands; git does.
- **New task, new conversation:** `/clear`. After two failed fixes, clear and write a better prompt.
- **Report bugs with facts:** what you did, what you saw, what you expected.

## 6. Deployment

Follow "Put it live" in the [README](../README.md): turn on Pages, run the workflow, then set `SITE_ON`. The cost is nil for a public repository. A private one needs a paid GitHub plan for Pages, and the first load can use up the free Actions minutes.

---

# Checklist

- [ ] Clear the name "Oppose By" or choose another
- [x] Decide the extra days: 3
- [ ] Set Pages source to GitHub Actions
- [ ] Run "Update open journals" until no journal is listed under "Not searched"
- [ ] Compare ten marks with the official PDF
- [ ] Search five marks you know
- [ ] Open the site on a phone
- [ ] Have the disclaimer and privacy text reviewed
- [ ] Set `SITE_ON` to `true`
- [ ] On 4 January 2027, check that journal 2276 is gone
- [ ] Optional: connect your own domain
