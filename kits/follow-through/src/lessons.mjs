// What the person changed before sending is the lesson. Seen once, it's a note. Seen twice, it's offered as a rule. A person says yes.
const lines = t => t.split("\n").map(x => x.trim()).filter(Boolean);
export const same = (draft, sent) => lines(draft).join(" ").replace(/\s+/g, " ") === lines(sent).join(" ").replace(/\s+/g, " ");

/** The few kinds of edit that code can recognize for certain. Everything else is kept for a person to read. */
export function whatChanged(draft, sent, kind) {
  const out = [], a = lines(draft), b = lines(sent), free = /\bI'm free\b/;
  if (a.some(l => free.test(l)) && !b.some(l => free.test(l))) out.push({ key: `${kind}: no times offered`, set: { playbook: kind, offer_times: 0 }, say: `Don't offer times in a follow-up to a ${kind}` });
  if (a.at(-2) !== b.at(-2) && b.length > 2 && a.at(-1) === b.at(-1)) out.push({ key: `sign off with ${b.at(-2)}`, set: { sign_off: b.at(-2) }, say: `Sign off with "${b.at(-2)}"` });
  const name = a[0].match(/(\S+?)[,.!]*$/)?.[1], hello = b[0]?.split(name).join("{first}");
  if (b[0] && a[0] !== b[0] && hello.includes("{first}") && hello.length < 40) out.push({ key: `greeting ${hello}`, set: { greeting: hello }, say: `Start with "${hello.replace("{first}", "their name")}"` });
  return out;
}
export function learn(lessons, found, { call, at }) {
  for (const f of found) {
    const l = lessons.find(x => x.key === f.key) || lessons[lessons.push({ ...f, seen: [], state: "note" }) - 1];
    if (!l.seen.some(s => s.call === call)) l.seen.push({ call, at });
    if (l.state === "note" && l.seen.length >= 2) l.state = "offered";
  }
  return lessons;
}
/** Only rules a person agreed to reach the next draft. */
export function apply(lessons, voice, playbooks) {
  const v = structuredClone(voice), p = structuredClone(playbooks);
  for (const { set } of lessons.filter(l => l.state === "rule")) { const { playbook, ...rest } = set; Object.assign(playbook ? p[playbook] : v, rest); }
  return { voice: v, playbooks: p };
}
