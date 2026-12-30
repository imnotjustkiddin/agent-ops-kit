import base64
import contextlib
import gzip
import io
import tempfile
import unittest
import zipfile
from pathlib import Path

import mail_domain_check as m

HERE = Path(__file__).parent


def lookup(records):
    return lambda name: records.get(name, [])


def statuses(results):
    return [r[0] for r in results]


def run(*argv):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = m.main(list(argv))
    return code, out.getvalue()


class Records(unittest.TestCase):
    def test_spf(self):
        for record, want in (("v=spf1 -all", "OK"), ("v=spf1 +all", "FAIL"), ("v=spf1 ?all", "WARN"),
                             ("v=spf1 ip4:192.0.2.1", "WARN")):
            with self.subTest(record):
                self.assertEqual(statuses(m.check_spf("a.example", lookup({"a.example": [record]}))), [want])
        self.assertEqual(statuses(m.check_spf("a.example", lookup({}))), ["FAIL"])
        two = lookup({"a.example": ["v=spf1 -all", "v=spf1 ~all"]})
        self.assertEqual(statuses(m.check_spf("a.example", two)), ["FAIL"])

    def test_spf_counts_nested_lookups(self):
        records = {"a.example": ["v=spf1 include:b.example mx -all"],
                   "b.example": ["v=spf1 " + " ".join(f"a:h{i}.example" for i in range(9))]}
        self.assertIn("11 DNS lookups", m.check_spf("a.example", lookup(records))[0][2])

    def test_dmarc(self):
        def one(record):
            return statuses(m.check_dmarc("a.example", lookup({"_dmarc.a.example": [record]})))
        self.assertEqual(one("v=DMARC1; p=reject; rua=mailto:r@a.example"), ["OK"])
        self.assertEqual(one("v=DMARC1; p=none"), ["WARN", "WARN"])
        self.assertEqual(one("v=DMARC1; rua=mailto:r@a.example"), ["FAIL"])

    def test_dkim(self):
        def one(record):
            return statuses(m.check_dkim("a.example", "s", lookup({"s._domainkey.a.example": [record]})))
        self.assertEqual(one("v=DKIM1; p=" + base64.b64encode(bytes(294)).decode()), ["OK"])
        self.assertEqual(one("v=DKIM1; p=" + base64.b64encode(bytes(162)).decode()), ["WARN"])
        self.assertEqual(one("v=DKIM1; p="), ["FAIL"])

    def test_sample_command(self):
        code, out = run("records", "shop.example", "--selector", "old", "--records", str(HERE / "sample_records.json"))
        self.assertEqual(code, 1)
        self.assertIn("withdrawn", out)

    def test_bad_domain_cannot_run(self):
        self.assertEqual(run("records", "+x", "--records", str(HERE / "sample_records.json"))[0], 2)


class Reports(unittest.TestCase):
    def test_xml_gz_and_zip(self):
        xml = (HERE / "sample_report.xml").read_bytes()
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "a.xml").write_bytes(xml)
            Path(tmp, "b.xml.gz").write_bytes(gzip.compress(xml))
            with zipfile.ZipFile(Path(tmp, "c.zip"), "w") as z:
                z.writestr("c.xml", xml)
            code, out = run("report", tmp)
        self.assertEqual(code, 1)
        self.assertIn("3 report file(s), 129 message(s), 9 failed DMARC", out)

    def test_hostile_or_broken_file_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            Path(tmp, "a.xml").write_text('<!DOCTYPE x [<!ENTITY a "b">]><feedback/>')
            Path(tmp, "b.xml").write_text("<nope")
            Path(tmp, "c.xml").write_text('<!DOCTYPE x [<!ENTITY a "b">]><feedback/>', encoding="utf-16")
            code, out = run("report", tmp)
        self.assertEqual(code, 2)
        self.assertIn("a.xml: too large, has a DOCTYPE", out)
        self.assertIn("c.xml: too large, has a DOCTYPE", out)


if __name__ == "__main__":
    unittest.main()
