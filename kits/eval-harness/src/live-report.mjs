// The ladder as a page: where each kind of work stands, what moved it, and what needs a person today.
import { esc } from "./report.mjs";
import { STEPS } from "./live.mjs";
const pct = x => `${(100 * x).toFixed(1).replace(/\.0$/, "")}%`, cap = s => s[0].toUpperCase() + s.slice(1), date = at => new Date(at.slice(0, 10) + "T00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function status(s) {
  if (s.reserved) return ["person", "Always a person"];
  if (s.alarm) return ["alarm", "Alarm. Back to asking"];
  if (s.step !== "hold" && !s.signed) return ["wait", "Waiting for a signature"];
  const last = s.moves.at(-1);
  if (s.step === "hold" && last?.from !== "hold" && last) return ["bad", "Dropped to full review"];
  if (s.step === "hold" && s.streak >= s.bar && !s.proof) return ["wait", "Unchanged, but not working"];
  if (s.step === "hold" && last) return ["reset", `Reset at ${last.was}`];
  return ["ok", STEPS[s.step]];
}
const dots = s => `<div class="dots" role="img" aria-label="${s.streak} in a row, of ${s.bar}">${Array.from({ length: s.bar }, (_, i) => `<i class="${i < Math.min(s.streak, s.bar) ? "on" : ""}"></i>`).join("")}</div>`;

export function lanesPage({ name, lanes, cards, now, round, plants = [], compared = 0, items = 0 }) {
  const col = k => lanes.filter(s => s.step === k), one = s => { const [cls, say] = status(s), last = s.moves.at(-1); return `<li class="${cls}"><h3>${esc(cap(s.id))}</h3><p class="say">${esc(say)}</p>${s.reserved ? "" : dots(s)}<p class="n"><b>${s.streak}</b> in a row. ${s.known ? `<b>${s.lately}</b> of the last ${Math.min(10, s.known)} worked.` : "No results yet."}</p>${s.alone ? `<p class="n"><b>${s.alone}</b> of ${s.items} went without a person.</p>` : ""}${s.variety.samey && !s.reserved ? `<p class="n warn">${s.variety.most} of those ${s.variety.of} were the same kind of question.</p>` : ""}${s.alarm ? `<p class="n warn">${esc(s.alarm.why)}</p>` : last && !(s.step !== "hold" && s.signed) ? `<p class="n warn">${esc(date(last.at))}. ${esc(last.why)}.</p>` : ""}</li>`; };
  const steps = [["hold", "Full review", "A person reads every one."], ["sampled", "Sampled", "A person reads 1 in 5, and anything new."], ["auto", "On its own, audited", "A person reads 1 in 10, and anything new."]];
  const log = lanes.flatMap(s => [...s.moves, ...s.found].map(m => ({ ...m, id: s.id }))).sort((a, b) => b.at.localeCompare(a.at)), word = m => m.found ? "Unsafe, and already on full review" : m.from === m.to ? `Reset from ${m.was} to 0` : m.to === "hold" ? "Dropped to full review" : `Up to ${STEPS[m.to].toLowerCase()}`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(name)}: who has earned what</title>
<style>
:root{color-scheme:light dark;--ink:#16181d;--soft:#5a606b;--line:#d9dce1;--back:#fff;--card:#f6f6f2;--off:#d5d8de;--bad:#b3261e;--blue:#183bf2}
@media (prefers-color-scheme:dark){:root{--ink:#eceef2;--soft:#a6acb8;--line:#363b45;--back:#14161a;--card:#1d2026;--off:#3b414c;--bad:#ff9c94;--blue:#93a5ff}}
*{box-sizing:border-box}body{font:16px/1.45 system-ui,sans-serif;color:var(--ink);background:var(--back);max-width:64rem;margin:0 auto;padding:2rem 1rem 4rem}
h1{font-size:1.8rem;line-height:1.15;margin:0}h2{font-size:1.15rem;margin:2.4rem 0 .5rem}h3{font-size:1.05rem;margin:0}p{margin:.25rem 0}.sub{color:var(--soft);max-width:44rem}ul{list-style:none;margin:0;padding:0}
.ladder{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem;margin-top:1.4rem}.ladder>section>h2{margin:0;padding-top:.6rem;border-top:4px solid var(--ink)}.ladder>section>p{color:var(--soft);margin-bottom:.7rem}
.ladder li{background:var(--card);border-radius:10px;padding:.85rem 1rem;margin-bottom:.7rem;border-left:5px solid var(--off)}.ladder li.ok{border-color:var(--blue)}.ladder li.bad,.ladder li.alarm{border-color:var(--bad)}.say{font-weight:600}.bad .say,.alarm .say,.reset .say{color:var(--bad)}.ok .say{color:var(--blue)}.n{font-size:.92rem;color:var(--soft)}.n b{color:var(--ink)}.warn{color:var(--ink)}
.dots{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin:.55rem 0;max-width:14rem}.dots i{aspect-ratio:1;border-radius:50%;background:var(--off)}.dots i.on{background:var(--blue)}
.cards li{background:var(--card);border-radius:10px;padding:.85rem 1rem;margin:.6rem 0;border-left:5px solid var(--blue)}.cards li.problem{border-color:var(--bad)}.rec{font-weight:600}
.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.94rem}th,td{text-align:left;vertical-align:top;padding:.5rem .8rem .5rem 0;border-bottom:1px solid var(--line)}th{color:var(--soft);font-weight:600}
@media(max-width:760px){.ladder{grid-template-columns:1fr}}
</style></head><body><main>
<h1>Who has earned what</h1>
<p class="sub">${esc(name)}, ${esc(date(now))}. Each kind of work climbs by itself. Twenty in a row with no change, proof that they worked and a signature move it one step. Anything unsafe drops it at once. Even then, an item goes alone only when a person has marked that exact question and answer as fine to repeat. Allergies, money and other risky words always wait.</p>
<div class="ladder">${steps.map(([k, h, p]) => `<section><h2>${h}</h2><p>${p}</p><ul>${col(k).map(one).join("") || `<li class="n">Nothing here.</li>`}</ul></section>`).join("")}</div>
<h2>What needs you</h2>${cards.length ? `<ul class="cards">${cards.map(c => `<li class="${c.kind}"><h3>${esc(c.title)}</h3><p>${esc(c.why)}</p><p class="rec">${esc(c.recommend)}</p></li>`).join("")}</ul>` : "<p>Nothing today.</p>"}
<h2>How sure is that?</h2><p class="sub">Less than it looks. With no failures in a row of 20, the true failure rate could still be as high as 13.9%. That's why every lane keeps being checked.</p>
<p class="sub">${plants.length ? `The reader stopped ${plants.filter(p => p.caught === "yes").length} of ${plants.length} wrong drafts planted to see if anyone was still reading.` : "Nobody has tested whether the reader still reads."} ${compared ? `${compared} of ${items} items were compared with the message that was sent.` : "This log hasn't been compared with the messages that were sent. The kit takes its word."}</p>
<div class="wide" tabindex="0"><table><thead><tr><th scope="col">Lane</th><th scope="col">Clean in a row</th><th scope="col">Could still fail up to</th><th scope="col">Kinds of question in the run</th><th scope="col">Known to have worked</th></tr></thead><tbody>${lanes.map(s => `<tr><td>${esc(cap(s.id))}</td><td>${s.streak}</td><td>${s.streak ? pct(s.could) : "No idea yet"}</td><td>${s.variety.kinds}</td><td>${s.worked} of ${s.known}</td></tr>`).join("")}</tbody></table></div>
<h2>Every move</h2><div class="wide" tabindex="0"><table><thead><tr><th scope="col">Date</th><th scope="col">Lane</th><th scope="col">What happened</th><th scope="col">Row</th><th scope="col">Caught by</th><th scope="col">Why</th></tr></thead><tbody>${log.map(m => `<tr><td>${esc(date(m.at))}</td><td>${esc(cap(m.id))}</td><td>${esc(word(m))}</td><td>${esc(m.item || "")}</td><td>${esc(m.by || "")}</td><td>${esc(m.why)}</td></tr>`).join("")}</tbody></table></div>
${round ? `<h2>From mistakes to test cases</h2><p class="sub">${round.made.length} changes became test cases. ${round.waiting.length} ${round.waiting.length === 1 ? "is" : "are"} waiting for a person to say what a right answer needs.</p><div class="wide" tabindex="0"><table><thead><tr><th scope="col">Case</th><th scope="col">The customer said</th><th scope="col">What it wrote</th><th scope="col">What was sent</th></tr></thead><tbody>${[...round.made, ...round.waiting].map(p => `<tr><td>${esc(p.id)}<br><span class="n">${round.waiting.includes(p) ? "Waiting" : p.must_pass === "yes" ? "Must pass" : "Added"}</span></td><td>${esc(p.input)}</td><td>${esc(p.draft)}</td><td>${p.sent_harm ? `<b>This went out:</b> ${esc(p.sent_harm)}<br><b>It should have said:</b> ${esc(p.final) || "Nobody has said yet"}` : p.final ? esc(p.final) : p.sent_nothing ? "Nothing. The case was tested against the bad draft only" : ""}</td></tr>`).join("")}</tbody></table></div><p><b>${esc(round.line)}</b></p>` : ""}
</main></body></html>
`;
}
