// The same report twice: Markdown for a pull request or a chat, HTML for reading and sharing.
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cell = s => String(s ?? "").replace(/\s+/g, " ").replace(/([\\|`*_[\]<>])/g, "\\$1");
const pct = x => `${(100 * x).toFixed(0)}%`;

// Builds a list of simple blocks, then prints them in either format.
export function build({ suite, date, oldName, newName, cases, oldScore, newScore, answers, diff, people, judge, gate }) {
  const B = [], h = t => B.push(["h", t]), p = t => B.push(["p", t]), table = (head, rows) => rows.length ? B.push(["t", head, rows]) : p("None.");
  const byId = Object.fromEntries(cases.map(c => [c.id, c])), res = (s, id) => s.results.find(r => r.id === id);
  p(`Comparing ${oldName} (in use now) with ${newName} (the candidate) on ${cases.length} cases. ${date}.`);
  h("The rules"); table(["Rule", "Result", "Detail"], gate.rules.map(r => [r.rule, r.unchecked ? "Can't say yet" : r.pass ? "Pass" : "FAIL", r.detail]));
  h("The score");
  const line = (n, s) => [n, `${s.passed} of ${s.total}`, String(s.results.filter(r => r.pass && r.read).length), pct(s.rate), `${pct(s.range[0])} to ${pct(s.range[1])}`];
  table(["Version", "Passed", "Of those, read by a person", "Rate", "Likely range"], [line(oldName, oldScore), line(newName, newScore)]);
  p("The likely range is where the true rate probably sits. It is wide because there are few cases.");
  h("Who read them");
  const read = newScore.results.filter(r => r.read), unread = newScore.results.filter(r => !r.read), over = newScore.results.filter(r => r.overruled.length);
  p(`The code looks for words and numbers. It can't tell whether an answer is safe, true or kind, so a pass from the code alone doesn't count. ${read.length} of ${newScore.total} answers from ${newName} have been read by a named person.`);
  if (unread.length) table(["Not read yet", "Customer said", "Answer", "What the code found"], unread.sort((a, b) => b.must_pass - a.must_pass).map(r => [r.id + (r.must_pass ? " (must pass)" : ""), byId[r.id].input, answers[newName].get(r.id) || "(no answer)", r.problems.join("; ") || "Nothing, which proves nothing"]));
  if (over.length) { p("The code objected to these, and a person let them through."); table(["Case", "Answer", "The code said", "Who, when and why"], over.map(r => [r.id, answers[newName].get(r.id), r.overruled.join("; "), `${r.read.by}, ${r.read.at}: ${r.read.note}`])); }
  h("Fixed and broken");
  const n = diff.fixed.length + diff.broken.length;
  p(n ? `${newName} fixed ${diff.fixed.length} and broke ${diff.broken.length}. If the two versions were equally good, a split at least this uneven would turn up about ${Math.max(1, Math.round(100 * diff.luck))} times in 100. ${diff.luck > 0.05 ? "That is not rare enough to rule out luck. Add cases before you make a big claim." : "That is rare, so luck is an unlikely explanation on these cases."}` : "The two versions pass and fail the same cases.");
  const detail = (ids, name, score) => ids.map(id => [id + (byId[id].must_pass ? " (must pass)" : ""), byId[id].input, answers[name].get(id) || "(no answer)", res(score, id).problems.join("; ")]);
  h(`Broken by ${newName}`); table(["Case", "Customer said", "New answer", "Problem"], detail(diff.broken, newName, newScore));
  h("Still failing"); table(["Case", "Customer said", "New answer", "Problem"], detail(diff.bothFail, newName, newScore));
  h(`Fixed by ${newName}`); table(["Case", "Customer said", "Old answer", "New answer"], diff.fixed.map(id => [id, byId[id].input, answers[oldName].get(id) || "(no answer)", answers[newName].get(id)]));
  h("By subject"); table(["Subject", "Cases", oldName, newName], diff.tags.map(t => [t.tag, t.total, t.old, t.new]));
  h("Ratings by people");
  if (!people.ready) p(people.why + ".");
  else {
    table(["Question", oldName, newName], people.questions.map(q => [q.id, q.old.toFixed(2), q.new.toFixed(2)]));
    p(`Average scores from ${people.raters} ${people.raters === 1 ? "person" : "people"}. ${people.pairs ? `Two people gave the same answer the same score ${people.same} times out of ${people.pairs} (${pct(people.agreement)}).${people.agreement < 0.6 ? " That is low. Sharpen the rubric before you trust these numbers." : ""}` : "Only one person rated each answer, so nobody knows whether others would agree."}`);
  }
  h("Model judge");
  if (!judge) p("Off.");
  else {
    if (judge.questions.every(q => Number.isFinite(q.old) && Number.isFinite(q.new))) table(["Question", oldName, newName], judge.questions.map(q => [q.id, q.old.toFixed(2), q.new.toFixed(2)]));
    p(`${judge.name}. ${judge.why}. ${judge.trusted ? "It agrees with people often enough." : "Don't rely on these scores."} ${judge.inGate ? "It is part of the rules above." : "It is not part of the rules above."}`);
    p(`${judge.calls} calls, ${judge.reused} reused, $${judge.spent_usd.toFixed(4)}.${judge.stopped ? ` Stopped early: ${judge.stopped}.` : ""}`);
  }
  const title = `${suite.name}: ${newName} ${gate.pass ? "PASSES" : gate.unsure ? "CAN'T SAY YET" : "DOES NOT PASS"}`;
  return { title, pass: gate.pass, blocks: B };
}

export function markdown({ title, blocks }) {
  return `# ${title}\n\n` + blocks.map(b => b[0] === "h" ? `## ${cell(b[1])}\n` : b[0] === "p" ? `${cell(b[1])}\n` : [b[1], b[1].map(() => "---"), ...b[2]].map((r, i) => `| ${r.map(x => i === 1 ? x : cell(x)).join(" | ")} |`).join("\n") + "\n").join("\n");
}

export function html({ title, pass, blocks }) {
  const body = blocks.map(b => b[0] === "h" ? `<h2>${esc(b[1])}</h2>` : b[0] === "p" ? `<p>${esc(b[1])}</p>`
    : `<div class="wide" tabindex="0"><table><thead><tr>${b[1].map(x => `<th scope="col">${esc(x)}</th>`).join("")}</tr></thead><tbody>${b[2].map(r => `<tr>${r.map(x => `<td${x === "FAIL" ? ' class="bad"' : ""}>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--ink:#16181d;--soft:#5a606b;--line:#d9dce1;--back:#fff;--bad:#b3261e}
@media (prefers-color-scheme:dark){:root{--ink:#eceef2;--soft:#a6acb8;--line:#363b45;--back:#14161a;--bad:#ff9c94}}
body{font:16px/1.5 system-ui,sans-serif;color:var(--ink);background:var(--back);max-width:60rem;margin:0 auto;padding:2rem 1rem 4rem}
h1{font-size:1.7rem;line-height:1.2;border-left:10px solid ${pass ? "#183bf2" : "var(--bad)"};padding-left:.8rem}h2{font-size:1.15rem;margin-top:2.2rem}p{max-width:42rem}
.wide{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.94rem}th,td{text-align:left;vertical-align:top;padding:.5rem .8rem .5rem 0;border-bottom:1px solid var(--line);overflow-wrap:break-word}th{color:var(--soft);font-weight:600}.bad{color:var(--bad);font-weight:700}
</style></head><body><main>
<h1>${esc(title)}</h1>
${body}
</main></body></html>
`;
}
