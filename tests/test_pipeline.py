import json
import os
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

from pipeline import __main__ as cli
from pipeline import source, store
from pipeline.build import build
from pipeline.deadline import is_open, oppose_by
from pipeline.images import clean_ocr, pick_images
from pipeline.parse import parse_pages, printed_date

WEB = Path(__file__).resolve().parent.parent / "web"


def put(root: Path, no: int, published: str, files=("a.pdf",)):
    d = root / "journals" / str(no)
    (d / "logo").mkdir(parents=True)
    (d / "logo" / f"{no}001.webp").write_bytes(b"x")
    mark = dict(app=no * 1000 + 1, filed="2025-01-01", name=f"SAMPLE{no}", proprietor="A CO", kind="", classes=[5],
                goods="Class 5: tonics", used="", office="DELHI", intl="", page=1, pdf_page=1, file=0, logo=True)
    (d / "marks.json").write_text(json.dumps({"no": no, "published": published, "files": list(files), "marks": [mark]}))
    (d / "published.txt").write_text(published)


class Deadline(unittest.TestCase):
    def test_four_months(self):
        for pub, last in [((2026, 8, 31), (2026, 12, 31)), ((2026, 10, 12), (2027, 2, 12)),
                          ((2026, 10, 31), (2027, 2, 28)), ((2027, 10, 30), (2028, 2, 29)),
                          ((2026, 12, 28), (2027, 4, 28))]:
            self.assertEqual(oppose_by(date(*pub)), date(*last))

    def test_kept_three_extra_days(self):
        pub = date(2026, 8, 31)
        with mock.patch.dict(os.environ, GRACE_DAYS=""):  # as GitHub sends an unset variable
            self.assertTrue(is_open(pub, date(2027, 1, 3)))
            self.assertFalse(is_open(pub, date(2027, 1, 4)))
        with mock.patch.dict(os.environ, GRACE_DAYS="0"):
            self.assertTrue(is_open(pub, date(2026, 12, 31)))
            self.assertFalse(is_open(pub, date(2027, 1, 1)))


class Purge(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root, self.dist = Path(t.name) / "data", Path(t.name) / "dist"
        put(self.root, 2276, "2026-08-31")
        put(self.root, 2293, "2026-12-28")

    def built(self):
        return {p.name for p in (self.dist / "data" / "j").iterdir()}

    def test_expired_journal_leaves_store_and_site(self):
        build(self.root, WEB, self.dist, date(2026, 12, 31))
        self.assertEqual(self.built(), {"2276", "2293"})
        self.assertEqual(store.purge(self.root, date(2027, 1, 3)), [])
        self.assertEqual(store.purge(self.root, date(2027, 1, 4)), [2276])
        build(self.root, WEB, self.dist, date(2027, 1, 4))
        self.assertEqual(self.built(), {"2293"})
        left = [p for p in [*self.root.rglob("*"), *self.dist.rglob("*")] if "2276" in p.name]
        self.assertEqual(left, [])
        self.assertNotIn("2276", (self.dist / "data" / "manifest.json").read_text())

    def test_build_alone_never_publishes_a_closed_journal(self):
        build(self.root, WEB, self.dist, date(2027, 1, 4))
        self.assertEqual(self.built(), {"2293"})

    def test_purge_happens_when_the_registry_is_down(self):
        args = ["pipeline", "update", "--data", str(self.root), "--dist", str(self.dist), "--today", "2027-01-04"]
        with mock.patch.object(source, "fetch_list", side_effect=RuntimeError("down")), \
                mock.patch("sys.argv", args), mock.patch("sys.stdout"), mock.patch("sys.stderr"), \
                mock.patch.dict(os.environ, GITHUB_OUTPUT=""):
            self.assertEqual(cli.main(), 1)  # reported as a problem
        self.assertEqual(self.built(), {"2293"})

    def test_unfinished_download_is_cleared(self):
        (self.root / "tmp").mkdir()
        (self.root / "journals" / "2290").mkdir()
        store.purge(self.root, date(2026, 12, 30))
        self.assertFalse((self.root / "tmp").exists())
        self.assertEqual(set(store.stored(self.root)), {2276, 2293})

    def test_wanted_is_open_missing_or_changed(self):
        L = source.Listing
        listing = [L(2293, date(2026, 12, 28), ["a.pdf", "new.pdf"]), L(2292, date(2026, 12, 21), ["a.pdf"]),
                   L(2276, date(2026, 8, 31), ["a.pdf"]), L(2275, date(2026, 8, 24), ["a.pdf"])]
        self.assertEqual([j.no for j in store.wanted(self.root, listing, date(2026, 12, 29))], [2292, 2293])


    def test_site_names_the_open_journals_it_lacks(self):
        L = source.Listing
        store.remember_list(self.root, [L(2293, date(2026, 12, 28), []), L(2292, date(2026, 12, 21), []),
                                        L(2275, date(2026, 8, 24), [])], date(2026, 12, 29))
        self.assertEqual(build(self.root, WEB, self.dist, date(2026, 12, 29))["missing"], [2292])


class Source(unittest.TestCase):
    def test_list(self):
        page = r'''<table><tr><th>Sr</th></tr><tr><td>1</td><td>2293</td><td>28/12/2026</td><td>28/12/2026</td>
        <td class="x"><input type="hidden" name="FileName" value="ipo\2293\A &amp; B.pdf" /></td></tr></table>'''
        self.assertEqual(source.parse_list(page), [source.Listing(2293, date(2026, 12, 28), ["ipo\\2293\\A & B.pdf"])])


NEW = """ आवेदन/Application Number: 7000001
आवेदन/Date of Filing:
24-05-2025
Journal Number: 2293
TRADE MARKS PUBLICATION DETAILS
वधारी/ Proprietor/Applicant EXAMPLE FOODS PRIVATE LIMITED
वधारी का पता/
Proprietor/Applicant Address
1 SOME ROAD, PUNE
आवेदक / Type of Applicant Body Incorporate
वग/Class 99 (Multi-Class)
व तु/ Description of
Goods/Services
Class29: Pickles; class 30 sauces
Class 30: Tea
"""
NEW_END = """उपयोग/ Used Since 05/05/2025
े/ Jurisdiction MUMBAI
शत / Condition And
Restriction
N/A
िच ह/Advertised Trade Mark
SAMPLE 24
41
"""
OLD = """Trade Marks Journal No: 2276 , 31/08/2026              Class 5


ZORVITA
6000002            08/08/2024
EXAMPLE PHARMA LLP
2 OTHER ROAD, DELHI 110001
Partnership Firm
Address for service in India/Agents address:
SOME AGENT
3 THIRD ROAD
Used Since :01/04/2016

DELHI
Medicinal preparations; tonics
                                      21
"""


class Parse(unittest.TestCase):
    def test_labelled_layout_across_two_pages(self):
        pages = ["cover", NEW + "\n12\n", NEW_END, "Renewed Trade Mark Applications\n3490511 35"]
        (r,) = parse_pages(pages, pages)
        self.assertEqual((r["app"], r["filed"], r["name"], r["proprietor"]),
                         (7000001, "2025-05-24", "SAMPLE 24", "EXAMPLE FOODS PRIVATE LIMITED"))
        self.assertEqual((r["classes"], r["used"], r["office"], r["pdf_page"], r["last_page"], r["page"]),
                         ([29, 30], "2025-05-05", "MUMBAI", 2, 3, 12))
        self.assertIn("Class 30: Tea", r["goods"])

    def test_positional_layout(self):
        removed = "Trade Marks Journal No: 2276 , 31/08/2026\nAPPL NO  CLASS\n1490139  29"
        (r,) = parse_pages([OLD, removed], [OLD, removed])
        self.assertEqual((r["app"], r["name"], r["proprietor"], r["kind"], r["classes"]),
                         (6000002, "ZORVITA", "EXAMPLE PHARMA LLP", "Partnership Firm", [5]))
        self.assertEqual((r["used"], r["office"], r["goods"], r["page"]),
                         ("2016-04-01", "DELHI", "Medicinal preparations; tonics", 21))

    def test_printed_date(self):
        self.assertEqual(printed_date(OLD), (2276, "2026-08-31"))
        self.assertEqual(printed_date("Trade Marks Journal No: 2293      Date: 28/12/2026"), (2293, "2026-12-28"))


class Images(unittest.TestCase):
    def test_repeated_furniture_is_ignored(self):
        row = "{:4} {:5} image {:5} {:5} rgb 3 8 jpeg no {:6} 0 96 96 2K 3%"
        lines = ["h", "-"] + [x for p in range(1, 9) for x in
                              (row.format(p, 2 * p, 490, 488, 784), row.format(p, 2 * p + 1, 100, 50, 900 + p))]
        self.assertEqual(pick_images("\n".join(lines))[3], (5000, 7))

    def test_ocr_keeps_only_sure_words(self):
        r = "5\t1\t1\t1\t1\t1\t0\t0\t9\t9\t{}\t{}"
        self.assertEqual(clean_ocr("\n".join(["h", r.format(95, "KIWI."), r.format(20, "junk"), r.format(90, "|")])), "KIWI")


if __name__ == "__main__":
    unittest.main()
