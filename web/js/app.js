import { todayIST, daysLeft, openJournals, fmt, leftText, urgency } from "./deadline.js";
import { reason, parseMarkList } from "./match.js";

const $ = (s, el = document) => el.querySelector(s);
const main = $("#main");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => n.toLocaleString("en-IN");
const TODAY = todayIST();

// ---------- storage: only on this device, and expired marks are removed from it too
const db = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("ob." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("ob." + k, JSON.stringify(v)); return true; } catch { return false; } },
};
function toast(t) { const e = $("#toast"); e.textContent = t; e.className = "on"; clearTimeout(toast.t); toast.t = setTimeout(() => (e.className = ""), 2600); }

// ---------- data
let journals = [], missing = [], checked = "", byNo = new Map(), ready, info = { marks: 0, failed: [] };
const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
const waiting = new Map();
let seq = 0;
worker.onmessage = ({ data }) => {
  if (data.progress) { const p = $("#progress"); if (p) p.value = data.progress; return; }
  const w = waiting.get(data.id); waiting.delete(data.id);
  data.err ? w.no(new Error(data.err)) : w.yes(data.ok);
};
worker.onerror = () => { for (const w of waiting.values()) w.no(new Error("The search could not start in this browser.")); waiting.clear(); };
const ask = (fn, args = {}) => new Promise((yes, no) => { waiting.set(++seq, { yes, no }); worker.postMessage({ id: seq, fn, args }); });

async function start() {
  const r = await fetch("data/manifest.json", { cache: "no-cache" });
  if (!r.ok) throw new Error("The list of open journals could not be loaded.");
  const manifest = await r.json();
  journals = openJournals(manifest).sort((a, b) => a.oppose_by.localeCompare(b.oppose_by));
  byNo = new Map(journals.map((j) => [j.no, j]));
  missing = manifest.missing || [];
  checked = manifest.checked;
  const saved = db.get("saved", []), keep = saved.filter((s) => byNo.has(s.no));
  if (keep.length !== saved.length) db.set("saved", keep);
  ready = ask("load", { manifest: { journals } }).then((x) => (info = x));
  ready.catch(() => {});
}

// ---------- pieces
const thumb = (r) => r.pic
  ? `<img class="pic" loading="lazy" alt="Picture of the mark as advertised" src="data/j/${r.no}/logo/${r.app}.webp?v=${byNo.get(r.no)?.v}">`
  : `<span class="pic word">${esc(r.name || "No picture")}</span>`;
const title = (r) => esc(r.name) || "Name not readable, see picture";
const classes = (c) => (c.length > 1 ? "Classes " : "Class ") + c.join(", ");
const count = (iso) => { const n = daysLeft(iso, TODAY); if (n < 0) return `<div class="left now"><strong>Date passed</strong></div>`; return `<div class="left ${urgency(n)}"><b>${n}</b><span>${n === 1 ? "day" : "days"} left</span></div>`; };
const isSaved = (app) => db.get("saved", []).some((s) => s.app === app);
const closeness = (r) => r.score ? `<span class="score">Closeness <b>${r.score}</b>${r.sound != null ? ` <small>sound ${r.sound}, spelling ${r.look}</small>` : ""}</span>` : "";

function card(r, q) {
  const why = [reason(r.why, q || "", r.name), r.fit === 2 ? "In a class you chose." : r.fit === 1 ? "In a class that often goes with yours." : ""].filter(Boolean).join(" ");
  return `<li class="mark">${count(r.oppose_by)}<a class="picbox" href="#/m/${r.app}" tabindex="-1" aria-hidden="true">${thumb(r)}</a>
  <div class="body"><h3><a href="#/m/${r.app}">${title(r)}</a></h3>
  <p>${esc(classes(r.classes))}, ${esc(r.owner)}</p>
  ${why ? `<p class="why">${esc(why)}</p>` : ""}
  <p class="meta">Last date ${fmt(r.oppose_by)}. No. ${r.app}, Journal ${r.no}, page ${r.page}.${r.read ? " Name read from the picture by software." : ""}</p>${r.score ? `<p class="meta">${closeness(r)}</p>` : ""}</div></li>`;
}
function table(rows) {
  return `<div class="scroll"><table><thead><tr><th>Mark</th><th>Class</th><th>Applicant</th><th>No.</th><th>Journal</th><th>Last date</th><th>Closeness</th></tr></thead><tbody>${rows.map((r) =>
    `<tr><td><a href="#/m/${r.app}">${title(r)}</a></td><td>${r.classes.join(", ")}</td><td>${esc(r.owner)}</td><td>${r.app}</td><td>${r.no}</td><td class="date-cell">${fmt(r.oppose_by)}</td><td>${r.score || ""}</td></tr>`).join("")}</tbody></table></div>`;
}
function searchBox(q = "", by = "name", big = false) {
  const opts = { name: "Name or number", owner: "Applicant", goods: "Goods or services" };
  return `<form class="search${big ? " big" : ""}" role="search"><label for="q" class="hide">Search open journals</label>
  <select name="by" aria-label="Search in">${Object.entries(opts).map(([k, v]) => `<option value="${k}"${k === by ? " selected" : ""}>${v}</option>`).join("")}</select>
  <input id="q" name="q" type="search" value="${esc(q)}" placeholder="For example, revital" autocomplete="off" spellcheck="false" maxlength="100"><button>Search</button></form>`;
}
const strip = () => `<ol class="strip" aria-label="Open journals, soonest to close first">${journals.map((j) => {
  const n = daysLeft(j.oppose_by, TODAY);
  return `<li><a href="#/search?j=${j.no}"><span class="no">${j.no}</span><span class="track"><i class="${urgency(n)}" data-w="${Math.max(1.5, Math.min(100, n / 1.23))}"></i></span><span class="when">${leftText(n)}</span><span class="date">until ${fmt(j.oppose_by)}</span></a></li>`;
}).join("")}</ol>`;
const gaps = () => {
  const all = [...missing, ...info.failed].sort();
  return all.length ? `<p class="alert">Not searched: open ${all.length > 1 ? "journals" : "journal"} ${all.join(", ")}. ${missing.length ? `${all.length > 1 ? "They are" : "It is"} still being loaded into this site.` : "Reload the page to try again."}</p>` : "";
};
// Days a journal is kept after its last date, in case that date was a Registry holiday.
const extra = () => (journals.length ? daysLeft(journals[0].last_day, journals[0].oppose_by) : 0);
const kept = () => (extra() ? `kept for ${extra()} ${extra() === 1 ? "day" : "days"} after its last date, in case that date was a Registry holiday, and then deleted` : "deleted the day after its last date");
const passed = (n) => (n < 0 ? `<p class="alert">The four months have ended. An opposition may still be in time only if the Registry was closed on the last date. Take advice before you act.</p>` : "");
const covered = () => journals.length
  ? `${num(journals.reduce((n, j) => n + j.marks, 0))} marks in ${journals.length} open ${journals.length > 1 ? "journals" : "journal"}.`
  : "No journal is open on this site right now.";
function draw(html) {
  main.innerHTML = html;
  main.querySelectorAll("[data-w]").forEach((e) => (e.style.width = e.dataset.w + "%"));
  main.querySelectorAll("img.pic").forEach((i) => i.addEventListener("error", () => i.replaceWith(Object.assign(document.createElement("span"), { className: "pic word", textContent: "Picture not loaded" }))));
}
const go = (path, params) => { const p = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null && v !== 0)); location.hash = `#/${path}${[...p].length ? "?" + p : ""}`; };
function wireSearch(extra = () => ({})) {
  $("form.search")?.addEventListener("submit", (e) => { e.preventDefault(); const f = new FormData(e.target); go("search", { ...extra(), q: f.get("q").trim(), by: f.get("by") === "name" ? "" : f.get("by") }); });
}
function save(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
function csv(rows, name) {
  const head = ["Mark", "Classes", "Applicant", "Application no.", "Journal", "Page", "Published", "Last date to oppose", "Closeness"];
  save(new Blob(["\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }), name);
}
const csvRow = (r) => [r.name, r.classes.join(" "), r.owner, r.app, r.no, r.page, r.published, r.oppose_by, r.score || ""];

// ---------- pages
const pages = {
  async ""() {
    draw(`<section class="hero"><h1>Search the marks you can still oppose</h1>
    <p class="lead">Only journals inside their four-month opposition window are here. Each one is ${kept()}.</p>
    ${searchBox("", "name", true)}${gaps()}<p class="note">${covered()} Your search stays in your browser.</p></section>
    <section><h2>Open windows, soonest to close first</h2>${strip()}</section>`);
    wireSearch();
  },

  async search(p, live) {
    const s = { q: p.get("q") || "", by: p.get("by") || "name", c: (p.get("c") || "").split(",").map(Number).filter((n) => n >= 1 && n <= 45),
      scope: p.get("scope") || "all", w: +p.get("w") || 0, j: +p.get("j") || 0, sort: p.get("sort") || "", view: p.get("view") || "", unread: p.get("by") === "unread" };
    const sort = s.sort || (s.q && s.by === "name" ? "close" : "deadline");
    const state = () => ({ q: s.q, by: s.by === "name" ? "" : s.by, c: s.c.join(","), scope: s.scope === "all" ? "" : s.scope, w: s.w, j: s.j, sort: s.sort, view: s.view });
    const set = (x) => { Object.assign(s, x); go("search", state()); };
    const pick = (name, label, opts, val) => `<label>${label}<select name="${name}">${opts.map(([v, t]) => `<option value="${v}"${String(v) === String(val) ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
    draw(`<h1 class="hide">Search</h1>${searchBox(s.q, s.unread ? "name" : s.by)}
    <div class="cols"><details class="filters"${matchMedia("(min-width:900px)").matches ? " open" : ""}><summary>Filters</summary>
      <fieldset><legend>Classes</legend><div class="grid">${Array.from({ length: 45 }, (_, i) => `<label><input type="checkbox" value="${i + 1}"${s.c.includes(i + 1) ? " checked" : ""}><span>${i + 1}</span></label>`).join("")}</div></fieldset>
      ${pick("scope", "Show", [["all", "All classes, mine first"], ["near", "Mine and related classes"], ["mine", "Only my classes"]], s.scope)}
      ${pick("w", "Window closes", [[0, "Any time"], [7, "Within 7 days"], [14, "Within 14 days"], [30, "Within 30 days"], [60, "Within 60 days"]], s.w)}
      ${pick("j", "Journal", [[0, "All open journals"], ...journals.map((j) => [j.no, `${j.no}, until ${fmt(j.oppose_by)}`])], s.j)}
      <label class="line"><input type="checkbox" id="unread"${s.unread ? " checked" : ""}> Only pictures with no readable name</label>
      <button type="button" class="quiet" id="clear">Clear filters</button></details>
    <section aria-live="polite" id="out"><p class="note">Loading the open journals…</p><progress id="progress" value="0" max="1"></progress></section></div>`);
    wireSearch(() => ({ ...state(), by: "" }));
    const f = $(".filters");
    f.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "unread") set({ by: t.checked ? "unread" : "name", q: t.checked ? "" : s.q });
      else if (t.type === "checkbox") set({ c: [...f.querySelectorAll(".grid input:checked")].map((x) => +x.value) });
      else set({ [t.name]: t.name === "scope" ? t.value : +t.value });
    });
    $("#clear").onclick = () => go("search", { q: s.q, by: s.unread || s.by === "name" ? "" : s.by });
    await ready;
    const res = await ask("search", { q: s.q, by: s.by, classes: s.c, scope: s.scope, within: s.w, today: TODAY, journal: s.j, sort });
    if (!live()) return;
    const out = $("#out"), what = s.q ? ` for “${esc(s.q)}”` : "";
    let shown = 40;
    const paint = () => {
      const rows = res.rows.slice(0, shown);
      out.innerHTML = `<div class="bar"><p><b>${num(res.total)} ${res.total === 1 ? "mark" : "marks"}</b>${what}${res.total > res.rows.length ? `, first ${num(res.rows.length)} listed` : ""}</p>
        <label>Order<select id="sort">${[["close", "Closest first"], ["deadline", "Closing soonest"], ["newest", "Newest journal"], ["name", "Name, A to Z"]].map(([v, t]) => `<option value="${v}"${v === sort ? " selected" : ""}>${t}</option>`).join("")}</select></label>
        <button type="button" class="quiet" id="view">${s.view ? "Show cards" : "Show table"}</button><button type="button" class="quiet" id="csv"${res.total ? "" : " disabled"}>Download CSV</button></div>
        ${gaps()}
        ${!rows.length ? `<p class="empty">No close match in the open journals. ${s.c.length || s.w || s.j ? "Try clearing the filters." : "Try part of the name, or a different spelling."} This does not mean the name is free.</p>`
          : s.view ? table(rows) : `<ul class="marks">${rows.map((r) => card(r, s.q)).join("")}</ul>`}
        ${shown < res.rows.length ? `<button type="button" id="more">Show more</button>` : ""}`;
      $("#sort").onchange = (e) => set({ sort: e.target.value });
      $("#view").onclick = () => set({ view: s.view ? "" : "table" });
      $("#csv").onclick = () => csv(res.rows.map(csvRow), `open-marks-${TODAY}.csv`);
      const more = $("#more"); if (more) more.onclick = () => { shown += 40; paint(); };
    };
    paint();
  },

  async m(p, live, id) {
    draw(`<p class="note">Opening the mark…</p>`);
    await ready;
    const [r] = await ask("find", { apps: [+id] });
    if (!live()) return;
    if (!r) return draw(`<h1>This mark is not in an open journal</h1><p class="lead">Its opposition window may have closed, in which case its journal has been deleted from this site. Check the official Journal or the Registry.</p><p><a class="btn" href="#/search">Search open marks</a></p>`);
    const j = byNo.get(r.no);
    const shard = await fetch(`data/j/${r.no}/d/${Math.floor(r.i / 100)}.json?v=${j.v}`).then((x) => { if (!x.ok) throw new Error("The details of this mark could not be loaded."); return x.json(); });
    if (!live()) return;
    const [filed, kind, goods, used, office, intl, file, pdfPage] = shard[r.i % 100];
    const file_name = j.files[file], n = daysLeft(r.oppose_by, TODAY);
    const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : "");
    const list = goods.split(/(?=Class \d{1,2}: )/).map((g) => `<p>${esc(g)}</p>`).join("");
    draw(`<article class="detail"><div class="sheet">${thumb(r)}</div><div>
      <h1>${title(r)}</h1><p class="deadline ${urgency(n)}"><b>Oppose by ${fmt(r.oppose_by)}</b> ${leftText(n)}</p>${passed(n)}
      <p class="note">Four months from the Journal date. Confirm the date before relying on it.${r.read ? " The name was read from the picture by software and may be incomplete." : ""}</p>
      <div class="acts"><form action="https://search.ipindia.gov.in/IPOJournal/Journal/ViewJournal" method="post" target="_blank" rel="noopener"><input type="hidden" name="FileName" value="${esc(file_name)}"><button>Open official Journal</button></form>
      <button type="button" class="quiet" id="save">${isSaved(r.app) ? "Remove from saved" : "Save"}</button><button type="button" class="quiet" id="ics">Add date to calendar</button></div>
      <p class="note">The official file is a large PDF. This mark is on PDF page ${pdfPage} of “${esc(file_name.split("\\").pop().replace(/\.pdf$/i, ""))}”.</p>
      <dl>${row("Application no.", r.app)}${row("Applicant", r.owner)}${row("Applicant type", kind)}${row("Class", r.classes.join(", "))}${row("Applied on", fmt(filed))}${row("Use claimed", used ? "since " + fmt(used) : "Proposed to be used, or no date printed")}${row("Registry office", office)}${row("International reg. no.", intl)}${row("Advertised", `Journal ${r.no}, ${fmt(r.published)}, page ${r.page}`)}</dl>
      <h2>Goods and services</h2>${list}
      <p><a class="btn quiet" href="#/search?${new URLSearchParams({ q: r.name.slice(0, 100), c: r.classes.join(",") })}">Find similar open marks</a></p></div></article>`);
    $("#save").onclick = (e) => {
      const all = db.get("saved", []), had = all.some((x) => x.app === r.app);
      const ok = db.set("saved", had ? all.filter((x) => x.app !== r.app) : [...all, { app: r.app, no: r.no }]);
      if (!ok) return toast("This browser would not save it.");
      e.target.textContent = had ? "Save" : "Remove from saved"; toast(had ? "Removed" : "Saved until its window closes");
    };
    $("#ics").onclick = () => {
      const d = (iso) => iso.replace(/-/g, ""), next = new Date(Date.parse(r.oppose_by) + 864e5).toISOString().slice(0, 10);
      const t = (r.name || "mark no. " + r.app).replace(/([\\;,])/g, "\\$1");
      save(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Oppose By//EN", "BEGIN:VEVENT", `UID:${r.app}-${r.no}@oppose-by`, `DTSTAMP:${d(TODAY)}T000000Z`, `DTSTART;VALUE=DATE:${d(r.oppose_by)}`, `DTEND;VALUE=DATE:${d(next)}`, `SUMMARY:Last date to oppose ${t.slice(0, 50)}`, `DESCRIPTION:Application ${r.app}\\, Journal ${r.no}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Opposition deadline in 7 days", "TRIGGER:-P7D", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n")], { type: "text/calendar" }), `oppose-${r.app}.ics`);
    };
  },

  async watch(p, live) {
    const text = db.get("watch", "");
    draw(`<h1>Check your marks against every open journal</h1><p class="lead">Put in the marks you protect. You see each close mark that can still be opposed.</p>
    <form id="wf"><label for="wt">Your marks, one on each line. Add a class after a comma if you like.</label><textarea id="wt" rows="7" placeholder="REVITAL, 5&#10;SUNRISE, 30" spellcheck="false">${esc(text)}</textarea>
    <div class="acts"><button>Check now</button><label class="btn quiet">Use a CSV file<input type="file" id="wfile" accept=".csv,.txt,text/csv,text/plain" class="hide"></label></div></form>
    <p class="note">The list stays on this device. Come back after each new journal and press Check now.</p><section id="out" aria-live="polite"></section>`);
    const run = async () => {
      const marks = parseMarkList($("#wt").value);
      const out = $("#out");
      if (!marks.length) { out.innerHTML = `<p class="alert">Put in at least one mark.</p>`; return; }
      if (marks.length > 300) { out.innerHTML = `<p class="alert">Please check up to 300 marks at a time. You have ${marks.length}.</p>`; return; }
      db.set("watch", $("#wt").value);
      out.innerHTML = `<p class="note">Checking ${marks.length} ${marks.length > 1 ? "marks" : "mark"}…</p>`;
      await ready;
      const res = await ask("watch", { marks });
      if (!live()) return;
      const total = res.reduce((n, w) => n + w.total, 0);
      out.innerHTML = `<div class="bar"><p><b>${num(total)} close ${total === 1 ? "mark" : "marks"}</b> on ${fmt(TODAY)}</p><button type="button" class="quiet" id="print">Print or save as PDF</button><button type="button" class="quiet" id="csv">Download CSV</button></div>
      ${gaps()}
      ${res.map((w) => `<h2>${esc(w.name)}${w.classes.length ? ` <small>${classes(w.classes)}</small>` : ""}</h2>${w.hits.length ? `${w.total > w.hits.length ? `<p class="note">The closest ${w.hits.length} of ${w.total}.</p>` : ""}<ul class="marks">${w.hits.map((r) => card(r, w.name)).join("")}</ul>` : `<p class="empty">Nothing close in the open journals.</p>`}`).join("")}`;
      $("#print").onclick = () => print();
      $("#csv").onclick = () => csv(res.flatMap((w) => w.hits.map(csvRow)), `watch-report-${TODAY}.csv`);
    };
    const guard = () => run().catch((e) => { $("#out").innerHTML = `<p class="alert">${esc(e.message)}</p>`; });
    $("#wf").onsubmit = (e) => { e.preventDefault(); guard(); };
    $("#wfile").onchange = async (e) => { const f = e.target.files[0]; if (f) { $("#wt").value = (await f.text()).slice(0, 100000); guard(); } };
    if (text) guard();
  },

  async journals() {
    draw(`<h1>Open journals</h1><p class="lead">${covered()} Each one is ${kept()}.${checked ? ` Official list last checked on ${fmt(checked)}.` : ""}</p>${gaps()}
    ${journals.length ? `<div class="scroll"><table><thead><tr><th>Journal</th><th>Published</th><th>Last date to oppose</th><th>Left</th><th>Marks</th><th>Name read by software</th><th>Name not readable</th></tr></thead><tbody>${journals.map((j) =>
      `<tr><td><a href="#/search?j=${j.no}">${j.no}</a></td><td class="date-cell">${fmt(j.published)}</td><td class="date-cell">${fmt(j.oppose_by)}</td><td class="date-cell">${leftText(daysLeft(j.oppose_by, TODAY))}</td><td>${num(j.marks)}</td><td>${num(j.pictures - j.unnamed)}</td><td>${j.unnamed ? `<a href="#/search?j=${j.no}&by=unread">${num(j.unnamed)}</a>` : 0}</td></tr>`).join("")}</tbody></table></div>` : ""}`);
  },

  async saved(p, live) {
    draw(`<h1>Saved marks</h1><p class="note">Kept on this device, and removed when their window closes.</p><section id="out"><p class="note">Opening…</p></section>`);
    await ready;
    const rows = (await ask("find", { apps: db.get("saved", []).map((s) => s.app) })).sort((a, b) => a.oppose_by.localeCompare(b.oppose_by));
    if (!live()) return;
    $("#out").innerHTML = rows.length ? `<ul class="marks">${rows.map((r) => card(r)).join("")}</ul>` : `<p class="empty">Nothing saved yet. Open a mark and press Save.</p>`;
  },

  async about() {
    draw(`<article class="prose"><h1>About this search</h1>
    <h2>What is here</h2><p>Every mark advertised in a Trade Marks Journal of India that is still inside its opposition window. The window is four calendar months from the date of the journal. Each journal is ${kept()}. Its marks, pictures and index go, and marks you saved from it are removed from your device. In any extra days the site says that the last date has passed.</p>
    <h2>What it cannot tell you</h2><p>Marks in closed journals, marks waiting for examination and registered marks are not here. Finding nothing does not mean a name is free. If the last date falls on a day the Registry is closed, or the law gives a different date in your case, take advice: this site only counts four months.</p>
    <h2>Names in pictures</h2><p>More than half of all marks are pictures. Software reads the words in them and sometimes reads only part, or nothing. Use “Only pictures with no readable name” in Filters to look through the rest yourself.</p>
    <h2>How closeness is worked out</h2><p>Your name is compared with the whole mark and with each part of it, by spelling and by sound. The stronger likeness counts for 60 per cent and the weaker for 40. A mark that holds your whole name is moved up. The number sorts the list. It is not a legal opinion on similarity.</p>
    <h2>Privacy</h2><p>The search runs in your browser. What you type, your watchlist and your saved marks are not sent anywhere. The site has no accounts and no tracking.</p></article>`);
  },
};

let turn = 0;
async function route() {
  const [path, qs] = location.hash.replace(/^#\/?/, "").split("?");
  const [name, id] = path.split("/");
  const mine = ++turn, live = () => mine === turn;
  document.querySelectorAll("nav a").forEach((a) => a.getAttribute("href") === `#/${name}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  try {
    const page = Object.hasOwn(pages, name) ? pages[name] : null;
    if (!page) draw(`<h1>There is no page here</h1><p><a class="btn" href="#/">Go to search</a></p>`);
    else await page(new URLSearchParams(qs), live, id);
  } catch (e) {
    if (live()) draw(`<h1>Something did not load</h1><p class="alert">${esc(e.message)}</p><p><button type="button" id="again">Try again</button></p>`), ($("#again").onclick = () => location.reload());
  }
  if (live()) document.title = `${$("h1")?.textContent || "Search"} | Oppose By`;
}

const theme = $("#theme"), dark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light")) === "dark";
const label = () => (theme.textContent = dark() ? "Light" : "Dark");
theme.onclick = () => { const t = dark() ? "light" : "dark"; document.documentElement.dataset.theme = t; db.set("theme", t); label(); };
label();
let last = "";
addEventListener("hashchange", () => { const p = location.hash.split("?")[0]; route(); if (p !== last) { scrollTo(0, 0); main.focus({ preventScroll: true }); } last = p; });
// A page left open past midnight starts again without the journals that closed.
document.addEventListener("visibilitychange", () => { if (!document.hidden && todayIST() !== TODAY) location.reload(); });
last = location.hash.split("?")[0];
start().then(route, (e) => draw(`<h1>The journals did not load</h1><p class="alert">${esc(e.message)}</p>`));
