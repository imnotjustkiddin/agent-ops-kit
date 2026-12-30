// Money is counted in whole cents, because computers make small errors with decimals like 0.1 + 0.2.

// "1,234.50" is fine. "1.234,50", "12.5", "-3.00" and "about 40" are refused, never repaired.
export function cents(value) {
  const s = String(value ?? "").trim().replace(/^\$\s?/, "");
  if (!/^(\d{1,9}|\d{1,3}(,\d{3}){1,2})(\.\d{2})?$/.test(s)) throw new Error(`"${value}" isn't an amount I can read. Write it like 1234.50.`);
  const [whole, part = "00"] = s.replace(/,/g, "").split(".");
  return Number(whole) * 100 + Number(part);
}
// A balance can be below zero. A price on a bill can't.
export const signed = (value) => { const s = String(value ?? "").trim(); return s.startsWith("-") ? -cents(s.slice(1)) : cents(s); };
export const dollars = (c) => `${c < 0 ? "-" : ""}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, "0")}`;

export function wholeNumber(value) {
  const s = String(value ?? "").trim();
  if (!/^(\d{1,6}|\d{1,3},\d{3})$/.test(s)) throw new Error(`"${value}" isn't a whole number.`);
  return Number(s.replace(/,/g, ""));
}

// 6.00 percent of 29790 cents is 1787.4, so 1787. Exactly half a cent goes up. All in whole numbers.
export const percentOf = (amount, percent) => Math.floor((amount * cents(percent || "0") + 5000) / 10000);
