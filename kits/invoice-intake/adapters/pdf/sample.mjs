// SAMPLE: a PDF is only readable if somebody has typed its words into a file beside it.
// For bill.pdf that's bill.pdf.txt, in the same attachments folder.
import fs from "node:fs";
export async function toText(file) {
  if (!fs.existsSync(`${file}.txt`)) return null; // null means "I can't read this one", and the bill waits
  return fs.readFileSync(`${file}.txt`, "utf8");
}
