// A reader that believes everything, for the tests. It says that everyone agreed, that every line stands unless the word rules have never heard of it, and that all of it may be shown.
// No AI made these readings. They show what the kit's own checks catch when the reader is careless, and nothing about how well a real one reads.
import readPromises from "../src/readers/rules.mjs"; import { sealOf } from "../src/reading.mjs";
export function trust({ lines, people, guest, saidOn }) {
  const ls = lines.map(l => ({ t: "", who: l.split(": ")[0], text: l.split(": ").slice(1).join(": ") })), labels = [...new Set(ls.map(l => l.who))], ask = ls.find(l => /record/i.test(l.text) && l.text.includes("?"));
  const who = l => people.find(p => p.name === l || p.name.split(" ")[0].toLowerCase() === l.split(" ")[0].toLowerCase())?.email || guest;
  return { seal: sealOf(ls), by: "A stand-in for the tests", recording: { asked: ask?.text || "", yes: Object.fromEntries(labels.map(w => [w, ls.slice(ls.indexOf(ask) + 1).find(l => l.who === w)?.text || ""])), all_said_yes: true }, people: Object.fromEntries(labels.map(l => [l, who(l)])),
    promises: readPromises({ lines: ls, saidOn }).map(p => ({ who: p.who, what: p.what, words: p.quotes, day: p.due?.date || null, stands: p.sure === "asked" ? "asked" : p.dunno ? "unsure" : "yes", heard: true, safe: true })) };
}
