# Prompt 3. Compare, don't calculate

Paste in the answer from prompt 2, and only the order, delivery and ledger rows for this supplier. Save the answer as `3-differences-M01.md`. Prompt 4 needs it.

The sums belong in a spreadsheet, not here. Use the formulas in the course, or run the script.

---

Compare one invoice with our records. The invoice fields are already copied out, with quotes.

1. Is this invoice number in our ledger, allowing for spaces, dashes and capital letters? Quote the row.
2. Is the order number in our orders, and does it belong to this supplier? Quote the row.
3. For each item: ordered, received and billed quantity, then order price and billed price. Copy the numbers. Use a table.
4. Does the bank ending match our record?
5. List every difference, and quote both sides.

Rules:
- Don't add, multiply or work out what we owe.
- If a value is MISSING, leave it MISSING. Don't fill it from the order, even if the order has a price.
- Don't say whether to pay. Say "nothing different found" or list what's different.

INVOICE FIELDS
[paste 2-fields-M01.csv]

OUR RECORDS
[paste the matching rows from orders.csv, deliveries.csv, ledger.csv and suppliers.csv]
