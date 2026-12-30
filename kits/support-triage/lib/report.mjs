// Writes the desk report: one page, no scripts, nothing loaded from anywhere else.
import { cards, threadState, show, waited, within, dueAt, gapState, earned, health } from "./desk.mjs";
import { readArticles } from "./articles.mjs";
import { clip } from "./threads.mjs";

const h = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nl = (s) => h(s).replace(/\n/g, "<br>");
const label = (k) => k.replace("_", " ");
const n = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

// We replied, and nobody has said if that finished it. It stays on the list, so it isn't counted as theirs.
const toCheck = (st) => st.state === "waiting on them" && st.check;
export function numbersFor(d, now) {
  const ts = Object.values(d.state.threads).filter((t) => t.kind !== "spam"), st = ts.map((t) => threadState(d, t, now)), work = ts.flatMap((t) => t.work);
  const count = (s) => st.filter((x) => x.state === s).length, did = (s) => work.filter((w) => w.did === s).length;
  const drafted = work.filter((w) => w.draft && w.did !== "replaced");
  return { conversations: ts.length, open: count("open"), us: count("waiting on us"), check: st.filter(toCheck).length, them: count("waiting on them") - st.filter(toCheck).length, solved: count("solved"), reopened: st.filter((x) => x.reopened).length,
    late: d.state.alarms.filter((a) => a.level === "late").length, drafted: drafted.length, same: did("sent as written"), edited: did("edited"), skipped: did("skipped") + did("unsafe"), byPerson: did("written by a person"),
    caught: work.filter((w) => w.caught.length).length, held: work.filter((w) => w.held).length };
}

export function report(d, now, company) {
  const N = numbersFor(d, now), c = cards(d, now), s = d.state, sections = readArticles(d.help, show(now).slice(0, 10)), hl = health(d, now);
  const threads = Object.values(s.threads).filter((t) => t.kind !== "spam").map((t) => ({ t, st: threadState(d, t, now) })), order = ["open", "waiting on us", "waiting on them", "solved"];
  const tally = {};
  for (const { t } of threads) { const x = (tally[t.kind] ??= { count: 0, back: 0 }); x.count++; for (const r of d.refunds) if (r.message_id && t.events.some((e) => e.message === r.message_id)) x.back += Number(r.amount); }
  const reasons = Object.entries(tally).sort((a, b) => b[1].count - a[1].count);
  const spam = Object.values(s.threads).filter((t) => t.kind === "spam");
  const tile = (big, small, cls = "") => `<li class="${cls}"><b>${big}</b><span>${small}</span></li>`;
  const cardHtml = (k) => `<article class="card ${k.late || k.rank === 0 ? "hot" : ""}"><p class="k">${k.late ? "Late. " : ""}Answer by ${h(k.expires)}</p><h3>${h(k.title)}</h3><p class="soft">They wrote: "${h(clip(k.said))}"${k.about ? ` ${h(k.about)}` : ""}</p>${k.sofar.length ? `<p class="soft">Before that:</p><ul>${k.sofar.map((x) => `<li>${h(x)}</li>`).join("")}</ul>` : ""}<p>${h(k.why)}</p>${k.draft ? `<blockquote>${nl(k.draft)}</blockquote>` : ""}<p class="rec"><b>Suggested:</b> ${h(k.recommend)}</p></article>`;
  const pileHtml = (k) => `<article class="card" id="spam"><p class="k">By ${h(k.expires)}</p><h3>${h(k.title)}</h3><p>${h(k.why)}</p><ul>${k.messages.map((m) => `<li>${h(m.id)}, ${h(m.name)}, "${h(m.subject)}": ${h(clip(m.body, 160))}</li>`).join("")}</ul></article>`;
  const improveHtml = (k) => `<article class="card"><p class="k">${h(k.id)}</p><h3>${h(k.title)}</h3><p>${h(k.why)}</p>${k.draft ? `<blockquote>${nl(k.draft)}</blockquote>` : ""}<p class="rec"><b>Suggested:</b> ${h(k.recommend)}</p></article>`;
  const caught = threads.flatMap(({ t }) => t.work.filter((w) => w.caught.length).map((w) => ({ t, w })));
  const lessons = threads.flatMap(({ t }) => t.work.flatMap((w) => (w.learned || []).map((l) => ({ t, w, l }))));
  const lanes = [...new Set(["question", "order_change", "feedback", ...Object.keys(s.lanes), ...d.policy.reserved_kinds])];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The desk, ${h(show(now))}</title><style>
:root{color-scheme:light dark;--bg:#f6f6f2;--card:#fff;--ink:#1c1c1a;--soft:#5f5f59;--line:#dcdcd4;--hot:#b3261e;--good:#1f6f43;--tint:#eef0ea}
@media(prefers-color-scheme:dark){:root{--bg:#161614;--card:#20201d;--ink:#f0efe9;--soft:#a9a8a0;--line:#383833;--hot:#ff9a8f;--good:#86d3a5;--tint:#2a2a26}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:860px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:30px;line-height:1.15;margin:0 0 4px}h2{font-size:20px;margin:40px 0 4px}h3{font-size:16px;margin:2px 0 6px}p{margin:0 0 8px}.soft,.k{color:var(--soft)}.k{font-size:13px;margin:0}
.tiles{list-style:none;padding:0;margin:20px 0 0;display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.tiles li{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.tiles b{display:block;font-size:28px;line-height:1.1}.tiles span{font-size:13px;color:var(--soft)}.tiles .bad b{color:var(--hot)}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:10px 0}.card.hot{border-left:4px solid var(--hot)}.card.hot .k{color:var(--hot);font-weight:600}
blockquote{margin:8px 0;padding:10px 12px;background:var(--tint);border-radius:8px;font-size:15px;overflow-wrap:anywhere}.rec{margin:0}
.t{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px;margin-top:8px}th,td{text-align:left;vertical-align:top;padding:8px 10px 8px 0;border-bottom:1px solid var(--line)}th{font-weight:600;color:var(--soft)}
del{color:var(--hot)}ins{color:var(--good);text-decoration:none;font-weight:600}.bar{display:inline-block;width:110px;height:8px;border-radius:4px;background:var(--tint);vertical-align:middle;margin-right:8px;overflow:hidden}.bar i{display:block;height:100%;background:var(--good)}
@media(max-width:600px){.tiles{grid-template-columns:repeat(2,1fr)}h1{font-size:26px}}</style></head><body><main>
<h1>${h(company)}: the desk</h1><p class="soft">Written ${h(show(now))}. ${h(hl.say)} Nothing on this page has been sent by the desk.</p>
<ul class="tiles">${tile(N.open + N.us + N.check, "waiting on us", N.open + N.us + N.check ? "bad" : "")}${tile(N.them, "waiting on them")}${tile(N.solved, "solved")}${tile(N.reopened, "came back after we answered", N.reopened ? "bad" : "")}</ul>
<section id="now"><h2>Answer these</h2><p class="soft">Safety first, then late, then the rest.</p>${c.customers.map(cardHtml).join("") || "<p>Nobody is waiting on us.</p>"}${c.glance.map(pileHtml).join("")}</section>
<section id="better"><h2>Make the desk better</h2><p class="soft">At most five more than you closed last week.${c.wait.length ? ` ${c.wait.length} more are waiting.` : ""}</p>${c.improve.map(improveHtml).join("") || "<p>Nothing this week.</p>"}</section>
<section id="caught"><h2>What the check sent back</h2><p class="soft">It didn't write the replies, and it only sees the question, the draft and the article.</p>${caught.map(({ t, w }) => `<article class="card"><h3>${h(t.name)}: ${h(t.subject)}</h3>${w.caught.map((x) => `<blockquote>${nl(x.draft.split("\n\n").slice(1, -2).join("\n\n"))}</blockquote><ul>${x.why.map((y) => `<li>${h(y)}</li>`).join("")}</ul>`).join("")}<p class="rec">${h(w.note)}</p></article>`).join("") || "<p>Nothing was sent back.</p>"}</section>
<section id="taught"><h2>What people's edits taught it</h2><div class="t"><table><thead><tr><th>Who for</th><th>The change</th><th>What the desk did</th></tr></thead><tbody>${lessons.map(({ t, w, l }) => `<tr><td>${h(t.name)}</td><td>${l.from ? `<del>${h(l.from)}</del><br>` : ""}${l.type === "rewrite" ? "A whole new reply" : `<ins>${h(l.to || "(taken out)")}</ins>`}</td><td>${h(l.say)}</td></tr>`).join("")}${s.notes.map((x) => `<tr><td>${h(x.message)}</td><td>Draft turned down${x.reason ? `: ${h(x.reason)}` : ""}</td><td>${h(x.say)}</td></tr>`).join("") || (lessons.length ? "" : `<tr><td colspan="3">No edits yet.</td></tr>`)}</tbody></table></div>
${s.book.rules.map((r) => `<p><b>${h(r.id)}</b> is ${h(r.state)}${r.by ? `, by ${h(r.by)}` : ""}. ${h(label(r.lane))}: "${h(r.to)}"</p>`).join("")}</section>
<section id="gaps"><h2>Questions the articles couldn't answer</h2><div class="t"><table><thead><tr><th>They asked</th><th>Times</th><th>Now</th></tr></thead><tbody>${s.gaps.map((g) => `<tr><td>${g.asked.map((a) => h(a.question)).join("<br>")}</td><td>${g.asked.length}</td><td>${{ written: "An article answers it now", "write it": "Write an article", "asked once": "Asked once. Wait." }[gapState(g, sections)]}</td></tr>`).join("") || `<tr><td colspan="3">None.</td></tr>`}</tbody></table></div></section>
<section id="ladder"><h2>What each kind has earned</h2><p class="soft">Twenty in a row sent as written, and proof they worked, before a kind gets spot checks instead of a full read. One edit, or one customer who comes back, starts it again from zero.</p><div class="t"><table><thead><tr><th>Kind</th><th>In a row</th><th>Known to have worked</th><th>Now</th></tr></thead><tbody>${lanes.map((k) => { const l = s.lanes[k], res = d.policy.reserved_kinds.includes(k), good = l?.outcomes.filter((o) => o.good).length ?? 0; return `<tr><td>${h(label(k))}</td><td>${res ? "" : `<span class="bar"><i style="width:${Math.min(100, (l?.streak ?? 0) * 5)}%"></i></span>${l?.streak ?? 0} of 20`}</td><td>${l?.outcomes.length ? `${good} of ${l.outcomes.length}` : ""}</td><td>${res ? "Always a person" : { hold: "A person reads every one", sampled: "A person reads one in five", auto: "Spot checks, one in ten" }[l?.step || "hold"]}</td></tr>`; }).join("")}</tbody></table></div></section>
<section id="threads"><h2>Every conversation</h2><div class="t"><table><thead><tr><th>Who</th><th>About</th><th>Kind</th><th>Where it stands</th></tr></thead><tbody>${threads.sort((a, b) => order.indexOf(a.st.state) - order.indexOf(b.st.state)).map(({ t, st }) => `<tr><td>${h(t.name)}</td><td>${h(t.subject)}</td><td>${h(label(t.kind))}</td><td>${h(toCheck(st) ? "Replied. Is this one done?" : st.state[0].toUpperCase() + st.state.slice(1))}${st.owed ? `, ${waited(now - st.owed)}` : ""}${st.reopened ? ". Came back" : ""}${st.how ? `. ${h(st.how)}` : ""}</td></tr>`).join("")}</tbody></table></div>${spam.length ? `<p class="soft">Put aside as spam, with no reply: ${spam.map((t) => `${h(t.name)}, "${h(t.subject)}" (${h(t.id)})`).join("; ")}. The sorter can be wrong.</p>` : ""}</section>
<section id="why"><h2>Why people wrote</h2><p class="soft">Pick the top one. What could you change outside the inbox, such as packing or a tracking email, so fewer people need to ask?</p><div class="t"><table><thead><tr><th>Kind</th><th>Conversations</th><th>Refunds written down</th></tr></thead><tbody>${reasons.map(([k, x]) => `<tr><td>${h(label(k))}</td><td>${x.count}</td><td>${x.back ? `$${x.back.toFixed(2)}` : ""}</td></tr>`).join("")}</tbody></table></div></section>
<section id="week"><h2>The week in numbers</h2><p>${n(N.conversations, "conversation")}. ${n(N.drafted, "draft")}: ${N.same} sent as written, ${N.edited} edited, ${N.skipped} turned down, ${N.drafted - N.same - N.edited - N.skipped} still waiting. People wrote ${N.byPerson} on their own. The check sent back ${N.caught}, and ${N.held} of those were left to a person. ${n(N.late, "conversation")} went past the promised time.</p><p>The desk looked ${s.runs.count} times. ${s.runs.empty} of those found nothing new, and cost nothing.</p></section>
</main></body></html>\n`;
}
