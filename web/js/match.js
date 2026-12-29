// Name comparison. Pure functions, used by the search worker and the tests.
export const norm = (s) =>
  s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// How a name tends to be said in Indian English: spellings that sound the same fold together.
export function sound(s) {
  return s
    .replace(/ph/g, "f").replace(/ck|q(u(?=[aeiou]))?/g, "k").replace(/x/g, "ks")
    .replace(/kw/g, "k").replace(/c(?=[eiy])/g, "s").replace(/ch/g, "C").replace(/c/g, "k").replace(/C/g, "ch")
    .replace(/sh|z/g, "s").replace(/w/g, "v").replace(/j|dg/g, "g").replace(/([bdgkt])h/g, "$1")
    .replace(/ee|ea|ie|y/g, "i").replace(/oo|ou/g, "u").replace(/aa/g, "a").replace(/ai|ei|ay/g, "e")
    .replace(/(.)\1+/g, "$1").replace(/(?<=.)e$/, "");
}

let row = new Uint16Array(64);
export function editDistance(a, b) {
  if (a === b) return 0;
  if (a.length < b.length) [a, b] = [b, a];
  const n = b.length;
  if (!n) return a.length;
  if (row.length <= n) row = new Uint16Array(n * 2);
  for (let j = 0; j <= n; j++) row[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0];
    row[0] = i;
    const c = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const up = row[j];
      row[j] = Math.min(up + 1, row[j - 1] + 1, diag + (c === b.charCodeAt(j - 1) ? 0 : 1));
      diag = up;
    }
  }
  return row[n];
}
export function ratio(a, b) {
  const m = Math.max(a.length, b.length);
  return m ? 1 - editDistance(a, b) / m : 0;
}

// A set of the letters in a word, as bits; other scripts share bits, which only makes the filter looser.
function letters(s) {
  let m = 0;
  for (let i = 0; i < s.length; i++) m |= 1 << (s.charCodeAt(i) & 31);
  return m;
}
function bits(n) {
  n -= (n >>> 1) & 0x55555555;
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
// The best ratio() possible when some letters of q are missing from the other word:
// each missing letter costs an edit, and extra length costs one too.
const best = (len, q, m) => len / (len + bits(q & ~m));

export function prepare(name) {
  const n = norm(name);
  const words = n ? n.split(" ") : [];
  const said = words.map(sound);
  const tight = words.join(""), saidTight = said.join("");
  return { n, tight, words, said, saidTight, look: letters(tight), sound: letters(saidTight),
    wordLook: words.map(letters), wordSound: said.map(letters) };
}

export const CLOSE = 58;

// q, m: prepare()d names. Returns {score 0-100, sound, look, why} or null when not close.
// `need` skips work on names that cannot reach that score; it never changes a score.
export function compare(q, m, need = CLOSE) {
  if (!q.tight || !m.tight) return null;
  if (q.tight === m.tight) return { score: 100, sound: 100, look: 100, why: "same" };
  const k = q.words.length, floorR = need / 100 - 0.006;
  const could = (l, s) => Math.max(best(q.tight.length, q.look, l), best(q.saidTight.length, q.sound, s)) >= floorR;
  if (!could(m.look, m.sound) && !(m.tight.length >= 4 && q.tight.includes(m.tight))) return null;
  let look = ratio(q.tight, m.tight);
  let said = ratio(q.saidTight, m.saidTight);
  let part = false;
  // Compare with each run of as many words, so one word inside a long mark is still found.
  if (m.words.length > k) {
    for (let i = 0; i + k <= m.words.length; i++) {
      let ml = 0, ms = 0;
      for (let j = i; j < i + k; j++) { ml |= m.wordLook[j]; ms |= m.wordSound[j]; }
      if (!could(ml, ms)) continue;
      const l = ratio(q.tight, k === 1 ? m.words[i] : m.words.slice(i, i + k).join(""));
      const s = ratio(q.saidTight, k === 1 ? m.said[i] : m.said.slice(i, i + k).join(""));
      if (l + s > look + said) { look = l; said = s; part = true; }
    }
  }
  let score = 100 * (0.6 * Math.max(look, said) + 0.4 * Math.min(look, said));
  let why = said === 1 ? "sound" : said > look + 0.08 ? "sounds" : "look";
  if (part) {
    score *= 0.96;
    if (look === 1) why = "word";
  }
  const [long, short] = q.tight.length >= m.tight.length ? [q.tight, m.tight] : [m.tight, q.tight];
  if (short.length >= 4 && why !== "word" && long.includes(short)) {
    const floor = 62 + 30 * Math.min(1, short.length / long.length + (long.startsWith(short) ? 0.25 : 0));
    // The whole query inside a mark matters more than a small mark inside the query.
    const s = short === q.tight ? Math.max(floor, 78) : floor;
    if (s > score) { score = s; why = short === q.tight ? (long.startsWith(short) ? "begins" : "inside") : "holds"; }
  }
  score = Math.round(score);
  return score >= need ? { score, sound: Math.round(said * 100), look: Math.round(look * 100), why } : null;
}

export function reason(why, q, name) {
  const Q = q.toUpperCase();
  return {
    same: "The same name.",
    sound: `Said the same way as ${Q}.`,
    sounds: `Sounds close to ${Q}.`,
    look: `Spelt close to ${Q}.`,
    word: `Uses ${Q} as a whole word.`,
    begins: `Begins with ${Q}.`,
    inside: `Has ${Q} inside it.`,
    holds: `${Q} has this name inside it.`,
    text: `Has ${Q} in it.`,
    number: "The application number you typed.",
  }[why] || "";
}

// Classes whose goods or services often travel together. A sorting aid, not a legal test.
const NEAR = {
  1: [2, 5], 2: [1, 19], 3: [5, 21, 44], 4: [37, 39], 5: [3, 10, 29, 30, 44], 6: [19, 20, 37], 7: [11, 12, 37],
  8: [7, 21], 9: [28, 35, 38, 41, 42], 10: [5, 44], 11: [7, 9, 21], 12: [7, 37, 39], 13: [41], 14: [18, 25, 35],
  15: [41], 16: [35, 41], 17: [6, 19], 18: [14, 25], 19: [2, 6, 37], 20: [21, 24, 27], 21: [3, 11, 20], 22: [24],
  23: [24, 25], 24: [20, 25, 27], 25: [14, 18, 24, 35], 26: [25], 27: [20, 24], 28: [9, 25, 41], 29: [5, 30, 31, 43],
  30: [5, 29, 32, 43], 31: [29, 44], 32: [30, 33, 43], 33: [32, 43], 34: [], 35: [9, 25, 36, 42], 36: [35, 37],
  37: [6, 19, 42], 38: [9, 42], 39: [12, 43], 40: [7], 41: [9, 16, 35], 42: [9, 35, 38], 43: [29, 30, 32, 39],
  44: [3, 5, 10], 45: [35, 42],
};
export function classFit(mine, theirs) {
  if (!mine.length) return 0;
  if (theirs.some((c) => mine.includes(c))) return 2;
  return theirs.some((c) => mine.some((m) => NEAR[m].includes(c) || NEAR[c].includes(m))) ? 1 : 0;
}

export function parseMarkList(text) {
  const seen = new Set(), out = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split(/[,;\t]/).map((s) => s.trim().replace(/^"|"$/g, "")).filter(Boolean);
    const names = parts.filter((p) => !/^\d{1,2}$/.test(p));
    const classes = parts.filter((p) => /^\d{1,2}$/.test(p)).map(Number).filter((c) => c >= 1 && c <= 45);
    for (const name of names) {
      const key = norm(name) + "|" + classes;
      if (norm(name) && !seen.has(key)) { seen.add(key); out.push({ name, classes }); }
    }
  }
  return out;
}
