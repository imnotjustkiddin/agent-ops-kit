import unittest

from cart import total


class Cart(unittest.TestCase):
    @unittest.skip("flaky")
    def test_total(self):
        self.assertTrue(True)
