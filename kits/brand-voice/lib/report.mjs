// One page for one month: what it learned, how close the drafts came, and what a person has to settle.
import { page, tag, table, esc } from "./page.mjs";
import { diff, words, wording } from "./learn.mjs";
import { may } from "./spine.mjs";
import { asks, scores, ladders, bank } from "./system.mjs";

const MONTHS = "January February March April May June July August September October November December".split(" ");
export const monthName = (m) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const day = (d) => `${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)} ${Number(d.slice(8))}`;
const GRADE = { same: ["ok", "as is"], "light edit": ["mid", "light edit"], rewrite: ["bad", "rewrite"], "not sent": ["mid", "not sent"], unread: ["bad", "unread"] };
const say = (text) => esc(text).replace(/\n+/g, "<br>");
const marked = (a, b) => diff(words(a), words(b)).map((x) => { const t = esc(x.words.map((w) => w.said).join(" ")); return x.kind === "cut" ? `<del>${t}</del>` : x.kind === "add" ? `<ins>${t}</ins>` : t; }).join(" ");

export function report(b, learned, month) {
  const inMonth = (d) => d?.slice(0, 7) === month, pairs = b.pairs.filter((p) => inMonth(p.drafted_on)), all = scores(b.pairs), lanes = ladders(b.pairs, b.voice), a = asks(b);
  const became = learned.rules.filter((r) => inMonth(r.since)), gone = learned.retired.filter((r) => inMonth(r.retired)), settings = [...new Set(all.map((s) => s.setting))];
  const count = (g) => pairs.filter((p) => p.result.grade === g).length;
  const from = (r) => (r.said ? `${esc(r.said)} said so on ${day(r.first)}` : `seen in ${r.sightings.map((s) => `<span class="id">${esc(s)}</span>`).join(" and ")}`);
  const example = (r) => { const p = b.pairs.find((x) => x.id === r.sightings.at(-1)); return p?.sent ? `<p class="dim">${marked(p.draft, p.sent)}</p>` : ""; };
  const wrote = pairs.flatMap((p) => p.result.wrote.map((t) => [p.id, t])).filter(([, t]) => !b.voice.lines.some((l) => l.includes(t)));
  const months = [...new Set(all.map((s) => s.month))].sort();
  return page(`What the voice system learned in ${monthName(month)}`, `
<h1>What it learned in ${monthName(month)}</h1>
<p class="lead">${esc(b.voice.learned.rules.length)} rules on the page, version <span class="id">${esc(b.voice.learned.stamp)}</span>. ${pairs.length} drafts, and ${pairs.filter((p) => p.sent).length} of them compared with what ${esc(b.name)} really sent.</p>
${b.voice.pretendToday ? `<p><b>This is practice.</b> The business, its owner and every message here are made up, and the drafts were written ahead of time. The scores show how the page works. They don't show a result.</p>` : ""}
${a.questions[0]?.id === "quiet" ? `<p><b>${esc(a.questions[0].title)}</b> ${esc(a.questions[0].why)}</p>` : ""}
<section><h2>How much got changed</h2><div class="nums">
<div class="hot"><b>${count("same")}</b><span>as is, 95% or more</span></div><div><b>${count("light edit")}</b><span>light edit, 70 to 95%</span></div><div><b>${count("rewrite")}</b><span>rewrite, under 70%</span></div><div><b>${count("not sent") + count("unread")}</b><span>not sent, or unread</span></div></div></section>
<section><h2>New rules, each agreed by ${esc(b.name)}</h2>${became.length ? `<ul>${became.map((r) => `<li><b>${esc(wording(r))}</b> <span class="dim">${r.setting === "all" ? "Everywhere" : `In ${esc(r.setting)}s`}, ${from(r)}.</span>${example(r)}</li>`).join("")}</ul>` : "<p>None this month.</p>"}
${gone.length ? `<p><b>Dropped:</b> ${gone.map((r) => `${esc(wording(r))} It was ${r.sightings.length > 1 || r.said ? "a rule" : "only being watched"}, until ${esc(r.by)} went the other way.`).join(" ")}</p>` : ""}</section>
<section><h2>Before and after</h2><div class="two" style="margin:12px 0 0"><div><p class="dim">The first ${esc(b.pairs.find((p) => p.sent)?.setting || "draft")} on file</p>${beforeAfter(b.pairs.find((p) => p.sent))}</div><div><p class="dim">The latest ${esc(b.pairs.find((p) => p.sent)?.setting || "draft")}</p>${beforeAfter(b.pairs.filter((p) => p.sent && p.setting === b.pairs.find((x) => x.sent)?.setting).at(-1))}</div></div></section>
<section><h2>Score by month and by setting</h2><p class="dim">How much of the draft was left when it went out. Emails and posts are apart, because an edit to one says little about the other.</p>${settings.map((s) => months.map((m) => { const x = all.find((y) => y.setting === s && y.month === m); return x ? `<div class="bar"><span>${esc(s)}, ${monthName(m).split(" ")[0]}</span><span><i style="width:${x.average ?? 0}%"></i></span><span class="n">${x.average === null ? "none" : `${x.average}%`}</span></div>` : ""; }).join("")).join("")}</section>
<section><h2>Every draft this month</h2>${table(["Draft", "Kept", "", "What changed"], pairs.map((p) => [`<span class="id">${esc(p.id)}</span><br><span class="dim">${esc(p.setting)}</span>`, p.result.score === null ? "" : `${Math.floor(p.result.score)}%`, tag(...GRADE[p.result.grade]), esc(p.result.edits.slice(0, 3).map((e) => (e.kind === "cut" ? `cut "${e.text}"` : e.kind === "add" ? `added "${e.text}"` : e.kind === "fact" ? `changed a fact or a name: ${e.text}` : `"${e.text}" to "${e.to}"`)).join(", ") || (p.result.exact ? "nothing" : p.result.grade === "not sent" ? p.reason || "nobody has said why" : ""))]), [1])}</section>
<div class="two"><section><h2>Seen once, so only watched</h2><ul>${learned.watching.filter((r) => inMonth(r.last)).slice(0, 6).map((r) => `<li>${esc(wording(r))} <span class="id">${esc(r.sightings[0])}</span></li>`).join("") || "<li>Nothing.</li>"}</ul></section>
<section><h2>Lines you might keep</h2><p class="dim">${esc(b.name)} wrote these in place of the draft. Only a person adds one to the voice bank.</p><ul>${wrote.slice(0, 5).map(([i, t]) => `<li>"${esc(t)}" <span class="id">${esc(i)}</span></li>`).join("") || "<li>None.</li>"}</ul></section></div>
<div class="two"><section><h2>Can it work with less checking?</h2><ul>${Object.entries(lanes).map(([s, l]) => { const m = may(l, "next"); return `<li><b>${esc(s)}: ${m.auto ? "spot checks" : "not yet"}.</b> ${l.streak} of ${l.rules.bar} in a row sent with no change. ${l.outcomes.filter((o) => o.good).length} of ${l.outcomes.length} did their job.</li>`; }).join("")}</ul><p class="dim">One changed word, or a draft nobody sends, starts the count again.${b.voice.reserved.length ? ` Always read by a person: ${esc(b.voice.reserved.join(", "))}.` : ""}</p></section>
<section><h2>Waiting for ${esc(b.name)}</h2><ul>${[...a.late.map((c) => [tag("bad", "problem"), c]), ...a.questions.slice(0, 6).map((c) => ["", c])].map(([t, c]) => `<li>${t} <b>${esc(c.title)}</b> <span class="dim">${esc(c.why)}</span></li>`).join("") || "<li>Nothing.</li>"}</ul></section></div>
<footer>${bank(b).filter((l) => l.file).length} of ${b.voice.lines.length} lines in the voice bank were found, word for word, in real writing. ${b.hidden ? `${b.held.length ? `${b.held.length} set aside until somebody says if they're private. ` : ""}${b.hidden} private ${b.hidden === 1 ? "message was" : "messages were"} left out and never opened. ` : ""}Nothing was sent. Made on ${esc(b.today)}.</footer>`);
}
function beforeAfter(p) { return p ? `<p><span class="id">${esc(p.id)}</span> ${tag(...GRADE[p.result.grade])} ${Math.floor(p.result.score)}% kept</p><p>${p.result.exact ? say(p.sent.trim()) : marked(p.draft, p.sent)}</p>` : ""; }
