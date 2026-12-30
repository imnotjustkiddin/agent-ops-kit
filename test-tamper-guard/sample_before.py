import unittest

from cart import total


class Cart(unittest.TestCase):
    def test_total(self):
        self.assertEqual(total([2, 3]), 5)
        self.assertEqual(total([]), 0)

    def test_negative_price_is_refused(self):
        with self.assertRaises(ValueError):
            total([-1])
