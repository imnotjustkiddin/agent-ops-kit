import contextlib
import io
import os
import unittest

import budget_ladder as b

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, "ladder.example.yaml")
LADDER = ["script", "small", "large"]


def run(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
        code = b.main(list(args))
    return code, out.getvalue().strip()


class Model(unittest.TestCase):
    def test_named_work_maps_to_its_rung(self):
        self.assertEqual(b.pick_model(LADDER, "lookup", {"lookup": "small"}), "small")
        self.assertEqual(b.pick_model(LADDER, "script"), "script")

    def test_goes_up_when_a_rung_is_out_never_down(self):
        self.assertEqual(b.pick_model(LADDER, "small", unavailable={"small"}), "large")
        self.assertIsNone(b.pick_model(LADDER, "large", unavailable={"large"}))

    def test_unknown_need_is_an_error(self):
        with self.assertRaises(ValueError):
            b.pick_model(LADDER, "magic")
        with self.assertRaises(SystemExit):
            run("pick-model", "--config", CONFIG, "--need", "magic")

    def test_example_config(self):
        self.assertEqual(run("pick-model", "--config", CONFIG, "--need", "judgment"), (0, "large-model"))


class Budget(unittest.TestCase):
    def test_most_room_wins(self):
        self.assertEqual(b.pick_budget(["a", "b"], {"a": 0.4, "b": 0.1}, 0.5), "b")

    def test_none_when_all_are_over_pace(self):
        self.assertIsNone(b.pick_budget(["a", "b"], {"a": 0.7, "b": 0.61}, 0.5))

    def test_no_reading_is_not_treated_as_empty(self):
        self.assertEqual(b.pick_budget(["a", "b"], {"a": 0.4}, 0.5), "a")
        self.assertIsNone(b.pick_budget(["a"], {}, 0.5))

    def test_pace_line_stops_at_the_full_allowance(self):
        self.assertEqual(b.pace_line(0.98), 1.0)

    def test_sample(self):
        usage = os.path.join(HERE, "sample_usage.json")
        self.assertEqual(run("pick-budget", "--config", CONFIG, "--usage", usage, "--week-elapsed", "0.5"), (0, "budget-b"))
        self.assertEqual(run("pick-budget", "--config", CONFIG, "--usage", usage, "--week-elapsed", "0.05")[0], 1)

    def test_usage_is_required(self):
        with self.assertRaises(SystemExit):
            run("pick-budget", "--config", CONFIG)


if __name__ == "__main__":
    unittest.main()
