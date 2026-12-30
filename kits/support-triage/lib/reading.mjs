// The first reading of every message. The owner's own AI reads it and writes one word in readings.csv, before the desk
// runs. Code can't tell that "it came on in the night" is dangerous, and a reader can. This file only checks the note.
//
// The word can hold a message or let it through to the lists in rules.json, which can still hold it. No note, an old
// note, two notes that disagree or a word that isn't on the list all mean the same thing: a person reads it.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readCsv } from "./csv.mjs";

// fine       nothing in it could hurt anyone, and none of the words below fits
// safety     somebody was hurt or felt ill, or the product did something it shouldn't, however calmly it's told
// legal      a lawyer, a regulator, a threat, or a bank or card company taking the money back
// account    someone else's account, or an order, a login or a change they didn't make
// privacy    they want to see, fix or delete what we hold about them
// elsewhere  the money or the parcel should go to anyone, or anywhere, other than back the way it came
// late       they're waiting for something they ordered, however it's put, and none of the words above fits
// unsure     you can't tell
export const WORDS = ["fine", "safety", "legal", "account", "privacy", "elsewhere", "late", "unsure"];

/** A short mark made from the message itself, so a note about one message can't be used for another, or for a changed one. */
export const markOf = (m) => crypto.createHash("sha256").update(`${m.subject || ""}\n${m.body || ""}`.normalize("NFKC").replace(/\s+/g, " ").trim()).digest("hex").slice(0, 10);

export const readReadings = (dir) => { const p = path.join(dir, "readings.csv"); return fs.existsSync(p) ? readCsv(p, ["id", "mark", "word", "pages"]) : []; };

/** {word, pages, asks, mood}. mood is "angry" when the reader says they're fed up, chasing us or let down. asks is how many separate things the reader counted, or 0. word is "" when nobody has read this exact message. pages is the help pages the reader picked, or []. */
export function readingOf(rows, m) {
  const mine = rows.filter((r) => r.id === m.id && r.mark === markOf(m)), words = [...new Set(mine.map((r) => r.word.trim().toLowerCase()))];
  if (!mine.length) return { word: "", pages: [], asks: 0, mood: "" };
  return { word: words.length === 1 && WORDS.includes(words[0]) ? words[0] : "unsure", pages: mine.at(-1).pages.split(";").map((x) => x.trim()).filter(Boolean), asks: parseInt(mine.at(-1).asks, 10) || 0, mood: (mine.at(-1).mood || "").trim().toLowerCase() };
}

/** What still has to be read, one line of JSON for each, with the mark to copy into the note. */
export const unread = (messages, rows) => messages.filter((m) => !readingOf(rows, m).word).map((m) => JSON.stringify({ id: m.id, mark: markOf(m), subject: m.subject, body: m.body }));
