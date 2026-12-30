// One page a person can read in two minutes: what you promised, what you're waiting for and what needs you.
import { told } from "./words.mjs";
import { nice, niceTime, day, daysBetween } from "./time.mjs";
import { byEmail, first } from "./people.mjs";
import { when } from "./ledger.mjs";
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cap = s => s[0].toUpperCase() + s.slice(1);

const RANK = c => /^due:/.test(c.id) && c.kind === "problem" ? 0 : /^No day given/.test(c.title) ? 3 : c.kind === "problem" ? 1 : c.kind === "send" ? 2 : /^(?:speaker|name|to|read|consent|differ|ask|days|two):/.test(c.id) ? 3 : /^(?:nofile|reply):/.test(c.id) ? 4 : /^due:/.test(c.id) ? 5 : /^rule:/.test(c.id) ? 7 : 6;
const SAY = [["late", "late"], ["problem to look at", "problems to look at"], ["draft to send", "drafts to send"], ["quick question", "quick questions"], ["may be settled", "may be settled"], ["due soon", "due soon"], ["set of lines to check", "sets of lines to check"], ["habit to agree", "habits to agree"]];
/** Everything open, as one row for each company, worst first. Twenty small asks about five clients are five things to open. */
export function groups(s) {
  const due = c => (c.id.startsWith("due:") && s.promises.find(p => p.id === c.id.slice(4))?.by) || c.expires, out = new Map(), row = c => { const ref = c.id.slice(c.id.indexOf(":") + 1).split("|")[0], p = s.promises.find(p => p.id === ref); return s.calls.find(x => x.id === (p?.call || ref)) || s.calls.find(x => x.event === ref); };
  for (const c of s.cards.filter(c => !c.closed)) { const r = row(c), name = c.id.startsWith("rule:") ? "Your habits" : r ? (r.company === "Not known" ? r.title : r.company) : "Your mail"; out.set(name, [...(out.get(name) || []), c]); }
  return [...out].map(([name, cards]) => { cards.sort((a, b) => RANK(a) - RANK(b) || due(a).localeCompare(due(b))); const n = Array(8).fill(0); cards.forEach(c => n[RANK(c)]++); return { name, cards, rank: RANK(cards[0]), say: n.map((k, i) => k && `${k} ${SAY[i][k === 1 ? 0 : 1]}`).filter(Boolean).join(", ") }; }).sort((a, b) => a.rank - b.rank || due(a.cards[0]).localeCompare(due(b.cards[0])) || a.name.localeCompare(b.name));
}

export function page({ state: s, now, people }) {
  const today = day(now), nm = e => { const p = byEmail(people, e); return p ? `${first(p)}, ${p.company}` : "Not known"; };
  const ours = s.promises.filter(p => p.side === "ours"), live = ours.filter(p => p.state === "open").sort((a, b) => a.by.localeCompare(b.by)), waits = s.promises.filter(p => p.side === "theirs" && p.state === "open").sort((a, b) => a.by.localeCompare(b.by)), done = s.promises.filter(p => p.state === "kept"), cards = s.cards.filter(c => !c.closed), jobs = groups(s), top = jobs.filter(g => !g.cards[0].waiting), rest = jobs.filter(g => g.cards[0].waiting);
  const row = p => { const none = p.date_is === "suggested", n = none ? 1 : daysBetween(today, p.by), gap = s.cards.find(c => c.id === `nofile:${p.id}` && !c.closed); return `<li class="${n < 0 || gap ? "late" : n === 0 ? "now" : ""}"><div class="when"><b>${esc(cap(when(p, today)))}</b><span>${none ? "" : esc((p.two || [p.by]).map(nice).join(" or "))}</span></div><div><h3>${esc(cap(told(p)))}</h3><p class="to">${p.room === "no" ? "Said when they weren't there. Nobody outside has seen it" : `${p.side === "ours" ? "To" : "From"} ${esc(nm(p.with))}`}</p><blockquote>${p.quotes.map(q => `\u201c${esc(q)}\u201d`).join("<br>")}</blockquote>${gap ? `<p class="flag">${gap.kind === "problem" ? "You said it's attached. The sent copy has no file on it." : esc(gap.why)}</p>` : ""}${p.date_is === "suggested" ? `<p class="flag soft">I found no day in the words, so this can't be late. Give it one, so that it isn't forgotten.</p>` : p.date_is === "unsure" ? `<p class="flag soft">\u201c${esc(p.by_said)}\u201d can mean two dates. Check it.</p>` : ""}${p.history.map(h => `<p class="hist">${esc(h)}</p>`).join("")}</div></li>`; };
  const dated = p => p.date_is !== "suggested";
  const list = (h, xs, none) => `<section><h2>${h} <span>${xs.length}</span></h2>${xs.length ? `<ul class="p">${xs.map(row).join("")}</ul>` : `<p class="none">${none}</p>`}</section>`;
  const loose = [...s.promises.filter(p => p.state === "declined").map(p => ({ what: told(p), why: "You said no, or dropped it." })), ...s.refused.map(r => ({ what: r.what, why: `Refused, because ${r.why}.` }))];
  const lanes = Object.values(s.lanes), lines = [...s.promises.filter(p => ["maybe", "unsure"].includes(p.state)).map(p => ({ q: p.quotes, from: p.who ? nm(p.who) : nm(p.with), why: p.why || "There's an if in it." })), ...(s.quiet || []).slice(-10).map(m => ({ q: [m.words], from: `${m.from}, in a mail called "${m.subject}"`, why: "I read it, and it changed nothing here." }))];
  // Worst first. Each row opens, so nothing is hidden and the first screen stays short.
  const one = c => `<li class="${c.kind}"><h3>${esc(c.title)}</h3><p>${esc(c.why)}</p><p class="rec">${esc(c.recommend)}</p>${c.draft ? `<details><summary>${c.kind === "send" ? "The draft" : "Some words to start from"}. Not sent</summary><pre>${esc(c.draft)}</pre></details>` : ""}</li>`;
  const more = gs => gs.map(g => `<details class="job${g.rank < 2 ? " bad" : ""}"><summary><b>${esc(g.name)}</b> <span>${esc(cap(g.say))}</span><em>${esc(g.cards[0].title)}</em></summary><ul class="cards">${g.cards.map(one).join("")}</ul></details>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Promises, ${esc(nice(today))}</title>
<style>
:root{color-scheme:light dark;--ink:#16181d;--soft:#5a606b;--line:#d9dce1;--back:#fff;--card:#f6f6f2;--bad:#b3261e;--blue:#183bf2}
@media (prefers-color-scheme:dark){:root{--ink:#eceef2;--soft:#a6acb8;--line:#363b45;--back:#14161a;--card:#1d2026;--bad:#ff9c94;--blue:#93a5ff}}
*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--back);max-width:56rem;margin:0 auto;padding:2rem 1rem 4rem}
h1{font-size:1.8rem;line-height:1.15;margin:0}h2{font-size:1.15rem;margin:2.4rem 0 .4rem}h2 span{color:var(--soft);font-weight:400}h3{font-size:1.02rem;margin:0}p{margin:.2rem 0}.sub,.to,.hist,.none,.when span{color:var(--soft)}.hist{font-size:.9rem}
ul{list-style:none;margin:0;padding:0}.p li{display:grid;grid-template-columns:10.5rem 1fr;gap:.2rem 1.2rem;padding:.9rem 0 .9rem .9rem;border-top:1px solid var(--line);border-left:5px solid transparent}.p li.now{border-left-color:var(--blue)}.p li.late{border-left-color:var(--bad)}.when b,.when span{display:block}.late .when b,.flag{color:var(--bad)}.now .when b{color:var(--blue)}.flag{font-weight:600}.flag.soft{color:var(--soft);font-weight:400}
blockquote{margin:.35rem 0;padding-left:.8rem;border-left:2px solid var(--line)}
.cards li{background:var(--card);border-radius:10px;padding:.9rem 1rem;margin:.6rem 0}.cards li.problem{box-shadow:inset 5px 0 0 var(--bad)}.rec{font-weight:600}pre{white-space:pre-wrap;font:inherit;background:var(--back);border:1px solid var(--line);border-radius:8px;padding:.8rem 1rem;margin:.6rem 0 0}summary{cursor:pointer;color:var(--blue)}
.job{border-top:1px solid var(--line);border-left:5px solid transparent;padding:.7rem 0 .7rem .9rem}.job.bad{border-left-color:var(--bad)}.job>summary{color:var(--ink)}.job>summary span{color:var(--soft)}.job>summary em{display:block;font-style:normal;padding-left:1.1rem}.rest>summary{padding:.8rem 0}
.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.93rem}th,td{text-align:left;vertical-align:top;padding:.5rem .8rem .5rem 0;border-bottom:1px solid var(--line)}th{color:var(--soft);font-weight:600}
@media(max-width:560px){.p li{grid-template-columns:1fr}.when b,.when span{display:inline;margin-right:.5rem}}
</style></head><body><main>
<h1>Promises, ${esc(nice(today))}</h1>
<p class="sub">As of ${esc(now.slice(11, 16))}. You owe ${live.length}. You're waiting for ${waits.length}. ${done.length} kept.</p>
<p class="none">If that isn't today's date, nothing has run since then. Ask why.</p>
<section><h2>What needs you <span>${jobs.length}</span></h2>${jobs.length ? `${more(top)}${rest.length ? `<details class="rest"><summary>${rest.length} more can wait: ${esc(rest.map(g => g.name).join(", "))}</summary>${more(rest)}</details>` : ""}` : `<p class="none">Nothing. Go home.</p>`}</section>
${list("What you promised", live.filter(dated), "Nothing open.")}
${list("What you're waiting for", waits.filter(dated), "Nobody owes you anything.")}${[...live, ...waits].some(p => !dated(p)) ? list("No day given", [...live, ...waits].filter(p => !dated(p)), "") : ""}
<section><h2>Kept <span>${done.length}</span></h2><ul>${done.map(p => `<li><b>${esc(cap(told(p)))}</b><p class="hist">${esc(p.evidence)}</p></li>`).join("")}</ul></section>
${lines.length ? `<section><h2>Heard, and not sure <span>${lines.length}</span></h2><p class="none">These aren't in the ledger. Say which ones are promises.</p><ul>${lines.map(x => `<li><b>${x.q.map(q => `\u201c${esc(q)}\u201d`).join(" ")}</b><p class="hist">${esc(x.from)}. ${esc(x.why)}</p></li>`).join("")}</ul></section>` : ""}
${loose.length ? `<section><h2>Not counted as promises <span>${loose.length}</span></h2><ul>${loose.map(x => `<li><b>${esc(cap(x.what || "Something"))}</b><p class="hist">${esc(x.why)}</p></li>`).join("")}</ul></section>` : ""}
<section><h2>Every call, even the quiet ones <span>${s.calls.length}</span></h2><div class="wide" tabindex="0"><table><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Kind</th><th scope="col">Found in</th><th scope="col">Promises</th><th scope="col">Notes</th></tr></thead><tbody>${[...s.calls].sort((a, b) => a.start.localeCompare(b.start)).map(c => `<tr><td>${esc(niceTime(c.start))}</td><td>${esc(c.title)}</td><td>${esc(c.kind)}</td><td>${c.found_in.map(esc).join("<br>")}</td><td>${c.promises ?? (c.state === "no notes" ? "No notes" : "Not read")}</td><td>${esc([c.note, c.done_note].filter(Boolean).join(" "))}</td></tr>`).join("")}</tbody></table></div></section>
<section><h2>What it has learned</h2>${s.lessons.length ? `<ul>${s.lessons.map(l => `<li><b>${esc(l.say)}.</b> <span class="sub">Seen ${l.seen.length === 1 ? "once" : l.seen.length === 2 ? "twice" : `${l.seen.length} times`}. ${{ note: "A note for now", offered: "Waiting for your yes", rule: "A rule, because you said yes. Say you've changed your mind and it stops", no: "You said no" }[l.state]}.</span></li>`).join("")}</ul>` : `<p class="none">Nothing yet. It compares each draft with what you send.</p>`}
${lanes.map(l => `<p class="sub">${esc(cap(l.id))}: ${l.streak} of ${l.rules.bar} sent unchanged in a row. ${l.step === "hold" ? "You read every one." : "Checked by sample."}</p>`).join("")}</section>
</main></body></html>
`;
}
