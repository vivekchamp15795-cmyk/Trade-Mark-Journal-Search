import test from "node:test";
import assert from "node:assert/strict";
import { todayIST, openJournals, daysLeft } from "../web/js/deadline.js";
import { prepare, compare, parseMarkList, classFit, editDistance } from "../web/js/match.js";

const c = (a, b) => compare(prepare(a), prepare(b));

test("the day changes at midnight in India", () => {
  assert.equal(todayIST(Date.parse("2026-12-31T18:29:00Z")), "2026-12-31");
  assert.equal(todayIST(Date.parse("2026-12-31T18:30:00Z")), "2027-01-01");
});
test("a closed journal is hidden even if the site was not rebuilt", () => {
  const m = { journals: [{ no: 2276, last_day: "2026-12-31" }, { no: 2293, last_day: "2027-04-28" }] };
  assert.deepEqual(openJournals(m, "2026-12-31").map((j) => j.no), [2276, 2293]);
  assert.deepEqual(openJournals(m, "2027-01-01").map((j) => j.no), [2293]);
  assert.equal(daysLeft("2026-12-31", "2026-12-29"), 2);
});
test("names that are the same, sound alike or contain each other are close", () => {
  assert.equal(c("Revital", "RE-VITAL").score, 100);
  assert.equal(c("Zerofen", "XEROPHEN") !== null, true);
  assert.equal(c("Kwikfix", "QUICKFIX").sound, 100);
  assert.ok(c("revital", "REVITALIFT FILLER").score >= 78);
  assert.equal(c("vital", "BM VITAL").why, "word");
  assert.ok(c("revital", "Revival").score > c("revital", "Evita").score);
});
test("unrelated names, empty names and other scripts are safe", () => {
  assert.equal(c("revital", "SUNLIGHT SOAP"), null);
  assert.equal(c("revital", ""), null);
  assert.equal(c("!!!", "ABC"), null);
  assert.equal(c("अमृत", "अमृत").score, 100);
  assert.equal(editDistance("", "abc"), 3);
});
test("mark lists", () => {
  assert.deepEqual(parseMarkList("REVITAL, 5\nSUN & MOON; 30\r\n\nREVITAL, 5\nA1, B2"),
    [{ name: "REVITAL", classes: [5] }, { name: "SUN & MOON", classes: [30] }, { name: "A1", classes: [] }, { name: "B2", classes: [] }]);
});
test("class fit", () => {
  assert.equal(classFit([5], [5, 3]), 2);
  assert.equal(classFit([5], [3]), 1);
  assert.equal(classFit([5], [12]), 0);
  assert.equal(classFit([], [5]), 0);
});
test("skipping hopeless names never loses or changes a close one", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const syl = "re vi tal zo fen ph ck quick sun rise gold ma ha shri kwi x a op".split(" ");
  const word = () => Array.from({ length: 1 + rnd(3) }, () => syl[rnd(syl.length)]).join("");
  const name = () => Array.from({ length: 1 + rnd(4) }, word).join(" ");
  let close = 0;
  for (let i = 0; i < 20000; i++) {
    const q = prepare(name()), m = prepare(name());
    const all = compare(q, m, 0); // 0 turns the filter off
    const want = all && all.score >= 70 ? all.score : null;
    const got = compare(q, m, 70);
    assert.equal(got ? got.score : null, want, `${q.n} / ${m.n}`);
    if (want) close++;
  }
  assert.ok(close > 300);
});
