import contextlib
import datetime
import io
import os
import unittest

import planner

HERE = os.path.dirname(os.path.abspath(__file__))
TODAY = datetime.date(2030, 1, 10)


def ticket(key="A", **kw):
    return {"key": key, "priority": "High", "labels": ["candidate"], "done_when": "It works", **kw}


def reason(t, **cfg):
    _, skipped, _ = planner.plan([t], cfg, TODAY)
    return skipped[0][1] if skipped else None


class Planner(unittest.TestCase):
    def test_sample(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            planner.main([os.path.join(HERE, "sample_tickets.json"),
                          "--config", os.path.join(HERE, "planner.example.yaml")])
        self.assertEqual(out.getvalue().splitlines(), [
            "skip T-3: label human-only", "skip T-4: no done_when line", "skip T-5: attempts used",
            "start T-1", "start T-2", "start T-6", "wait T-7: over the cap of 3"])

    def test_skip_reasons(self):
        self.assertIsNone(reason(ticket()))
        self.assertEqual(reason(ticket(labels=[])), "not a candidate")
        self.assertEqual(reason(ticket(labels=["candidate", "in-progress"])), "label in-progress")
        self.assertEqual(reason(ticket(done_when="  ")), "no done_when line")
        self.assertEqual(reason(ticket(attempts=2)), "attempts used")
        self.assertEqual(reason(ticket(hold_until="2030-01-11")), "on hold until 2030-01-11")

    def test_hold_ends_on_its_date(self):
        self.assertIsNone(reason(ticket(hold_until="2030-01-10")))

    def test_done_when_can_be_switched_off(self):
        self.assertIsNone(reason(ticket(done_when=None), require_done_when=False))

    def test_order_is_priority_then_age_and_cap_holds(self):
        ts = [ticket("new", age_days=1), ticket("odd", priority="Unknown", age_days=99),
              ticket("old", age_days=5), ticket("top", priority="Highest")]
        self.assertEqual(planner.plan(ts, {"cap": 3}, TODAY), (["top", "old", "new"], [], ["odd"]))
        self.assertEqual(planner.plan(ts, {"cap": 9}, TODAY)[0][-1], "odd")

    def test_zero_cap_waits_every_ready_ticket(self):
        start, skipped, waiting = planner.plan(
            [ticket("Z"), ticket("A"), ticket("held", attempts=2)], {"cap": 0}, TODAY)
        self.assertEqual(start, [])
        self.assertEqual(skipped, [("held", "attempts used")])
        self.assertEqual(waiting, ["A", "Z"])

    def test_unknown_config_key_is_an_error(self):
        with self.assertRaises(ValueError):
            planner.plan([], {"skip_label": ["x"]}, TODAY)


if __name__ == "__main__":
    unittest.main()
