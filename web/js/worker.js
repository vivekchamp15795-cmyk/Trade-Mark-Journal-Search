import { openJournals } from "./deadline.js";
import { prepare, compare, classFit, norm } from "./match.js";

// One entry per open journal; a journal that closes is dropped whole.
const store = new Map();
let goodsReady = null;
const url = (j, f) => `../data/j/${j.no}/${f}?v=${j.v}`;
const getJSON = async (u) => {
  const r = await fetch(new URL(u, import.meta.url));
  if (!r.ok) throw new Error(`${u}: ${r.status}`);
  return r.json();
};

async function load(manifest) {
  const open = openJournals(manifest);
  let done = 0;
  const failed = [];
  await Promise.all(open.map(async (j) => {
    try {
      const rows = await getJSON(url(j, "index.json"));
      store.set(j.no, { j, rows: rows.map((r, i) => ({
        app: r[0], name: r[1], owner: r[2], classes: r[3], page: r[4], pic: !!(r[5] & 1), read: !!(r[5] & 2),
        no: j.no, i, p: prepare(r[1]), o: norm(r[2]) })) });
    } catch { failed.push(j.no); }
    postMessage({ progress: ++done / open.length });
  }));
  return { marks: [...store.values()].reduce((n, s) => n + s.rows.length, 0), failed };
}

function* live() {
  const ok = new Set(openJournals({ journals: [...store.values()].map((s) => s.j) }).map((j) => j.no));
  for (const [no, s] of store) {
    if (!ok.has(no)) { store.delete(no); continue; }
    yield s;
  }
}
const strip = ({ p, o, ...r }, j, extra) => ({ ...r, oppose_by: j.oppose_by, published: j.published, ...extra });

async function goodsHits(words) {
  goodsReady ||= Promise.all([...store.values()].map(async (s) => { s.goods = await getJSON(url(s.j, "goods.json")); }))
    .catch((e) => { goodsReady = null; throw e; });
  await goodsReady;
  return (s) => {
    let acc = null;
    for (const w of words) {
      const set = new Set();
      for (const k in s.goods) if (k.startsWith(w)) for (const i of s.goods[k]) set.add(i);
      acc = acc ? new Set([...acc].filter((i) => set.has(i))) : set;
    }
    return acc || new Set();
  };
}

const tools = {
  load: ({ manifest }) => load(manifest),

  async search({ q, by = "name", classes = [], scope = "all", within = 0, today, journal = 0, sort = "close" }) {
    const out = [];
    const query = prepare(q);
    const number = /^\d{5,8}$/.test(q.trim()) ? +q.trim() : 0;
    const terms = norm(q).split(" ").filter(Boolean).map((w) => (by === "goods" && w.length > 4 ? w.replace(/(es|s)$/, "") : w));
    const hits = by === "goods" && terms.length ? await goodsHits(terms.filter((w) => w.length >= 3)) : null;
    const soon = within ? new Date(Date.parse(today) + within * 864e5).toISOString().slice(0, 10) : "";
    for (const s of live()) {
      if (journal && s.j.no !== journal) continue;
      if (soon && s.j.oppose_by > soon) continue;
      const set = hits && hits(s);
      for (const r of s.rows) {
        const fit = classFit(classes, r.classes);
        if (classes.length && ((scope === "mine" && fit < 2) || (scope === "near" && fit < 1))) continue;
        let c;
        if (by === "unread") c = r.name ? null : { score: 0 };
        else if (!terms.length) c = { score: 0 };
        else if (number) c = r.app === number ? { score: 100, why: "number" } : null;
        else if (by === "goods") c = set.has(r.i) ? { score: 0 } : null;
        else if (by === "owner") c = terms.every((t) => r.o.includes(t)) ? { score: 0 } : null;
        else c = compare(query, r.p);
        if (c) out.push(strip(r, s.j, { ...c, fit }));
      }
    }
    const rank = (r) => r.score + r.fit * 6;
    const order = {
      close: (a, b) => rank(b) - rank(a) || a.oppose_by.localeCompare(b.oppose_by),
      deadline: (a, b) => a.oppose_by.localeCompare(b.oppose_by) || rank(b) - rank(a),
      newest: (a, b) => b.no - a.no || a.i - b.i,
      name: (a, b) => (a.name || "\uffff").localeCompare(b.name || "\uffff"),
    }[sort];
    out.sort(order);
    return { total: out.length, rows: out.slice(0, 3000) };
  },

  watch({ marks }) {
    const ps = marks.map((m) => ({ m, p: prepare(m.name), hits: [] }));
    for (const s of live())
      for (const r of s.rows)
        for (const w of ps) {
          const c = compare(w.p, r.p, 70);
          if (!c) continue;
          const fit = classFit(w.m.classes, r.classes);
          if (c.score < 95 && w.m.classes.length && !fit) continue;
          w.hits.push(strip(r, s.j, { ...c, fit }));
        }
    return ps.map((w) => ({ ...w.m, total: w.hits.length,
      hits: w.hits.sort((a, b) => b.score + b.fit * 6 - a.score - a.fit * 6).slice(0, 50) }));
  },

  find({ apps }) {
    const want = new Set(apps), out = [];
    for (const s of live()) for (const r of s.rows) if (want.has(r.app)) out.push(strip(r, s.j, {}));
    return out;
  },
};

onmessage = async ({ data }) => {
  try {
    postMessage({ id: data.id, ok: await tools[data.fn](data.args) });
  } catch (e) {
    postMessage({ id: data.id, err: String(e.message || e) });
  }
};
