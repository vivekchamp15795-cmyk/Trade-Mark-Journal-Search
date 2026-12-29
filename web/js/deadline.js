// Dates are plain YYYY-MM-DD strings, compared in Indian time.
export function todayIST(now = Date.now()) {
  return new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);
}
export function daysLeft(iso, today = todayIST()) {
  return Math.round((Date.parse(iso) - Date.parse(today)) / 864e5);
}
// The site is rebuilt daily, but a page left open, or a late rebuild, must not
// show a closed journal: every reader of the manifest goes through this.
export function openJournals(manifest, today = todayIST()) {
  return manifest.journals.filter((j) => j.last_day >= today);
}
const M = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export function fmt(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${+d} ${M[m - 1]} ${y}`;
}
export function leftText(n) {
  return n < 0 ? `last date passed ${-n} ${n === -1 ? "day" : "days"} ago` : n === 0 ? "last day today" : n === 1 ? "1 day left" : `${n} days left`;
}
export function urgency(n) {
  return n <= 7 ? "now" : n <= 30 ? "soon" : "calm";
}
