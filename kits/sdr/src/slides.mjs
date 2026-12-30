// Draws a carousel as a web page. Each slide is 1080 by 1350 when printed, so "Save as PDF" gives the file that LinkedIn takes.
import { esc, sheet } from "./pages.mjs";

const wheel = (x, y, r, c, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="${r / 7}"/><circle cx="${x}" cy="${y}" r="${r * .8}" fill="none" stroke="${c}" stroke-width="2"/>${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(a) * r * .8).toFixed(1)}" y2="${(y + Math.sin(a) * r * .8).toFixed(1)}" stroke="${c}" stroke-width="1.6"/>`; }).join("")}<circle cx="${x}" cy="${y}" r="${r / 11}" fill="${c}"/>${extra}`;
const DRAW = {
  wheel: c => wheel(150, 100, 82, c, `<circle cx="208" cy="42" r="11" fill="#fff" stroke="${c}" stroke-width="4"/><path d="M216 34 L252 12" stroke="${c}" stroke-width="4"/>`),
  tables: c => `<rect x="60" y="66" width="88" height="68" rx="4" fill="none" stroke="${c}" stroke-width="5"/><rect x="152" y="66" width="88" height="68" rx="4" fill="none" stroke="${c}" stroke-width="5"/>${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${78 + i * 29}" cy="42" r="10" fill="${c}"/><circle cx="${78 + i * 29}" cy="158" r="10" fill="${c}"/>`).join("")}${wheel(104, 100, 22, c)}${wheel(196, 100, 22, c)}`,
  clock: c => `<circle cx="150" cy="100" r="80" fill="none" stroke="${c}" stroke-width="7"/><path d="M150 100 L150 20 A80 80 0 0 1 219 60 Z" fill="${c}" opacity=".9"/>${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<line x1="${(150 + Math.cos(a) * 66).toFixed(1)}" y1="${(100 + Math.sin(a) * 66).toFixed(1)}" x2="${(150 + Math.cos(a) * 74).toFixed(1)}" y2="${(100 + Math.sin(a) * 74).toFixed(1)}" stroke="${c}" stroke-width="4"/>`; }).join("")}`,
  valve: c => `<g fill="none" stroke="${c}" stroke-width="5"><path d="M96 185 V70 h20 V185"/><rect x="99" y="38" width="14" height="32"/><circle cx="106" cy="28" r="9"/><path d="M182 185 V56 h36 V185"/><path d="M182 74h36M182 88h36M182 102h36"/></g>`,
  stairs: c => `<path d="M50 185 H95 V150 H140 V115 H185 V80 H230 V45 H262" fill="none" stroke="${c}" stroke-width="7"/>${wheel(78, 118, 26, c)}${wheel(122, 82, 26, c)}`,
  cargo: c => `${wheel(70, 140, 38, c)}${wheel(236, 146, 32, c)}<path d="M70 140 L112 66 H140 M112 66 L150 146 H236 M150 146 L120 82" fill="none" stroke="${c}" stroke-width="6"/><rect x="160" y="78" width="94" height="56" rx="4" fill="${c}"/>`,
  bag: c => `<rect x="80" y="66" width="140" height="106" rx="14" fill="none" stroke="${c}" stroke-width="7"/><path d="M118 66 V44 a14 14 0 0 1 14-14 h36 a14 14 0 0 1 14 14 V66 M80 104 H220" fill="none" stroke="${c}" stroke-width="7"/><rect x="138" y="94" width="24" height="22" rx="4" fill="${c}"/>`,
};
export function carouselPage(post, rep, company) {
  const c = rep.color, art = (DRAW[post.drawing] || DRAW.wheel)(c), last = post.slides.length;
  const one = (s, i) => `<section class="slide ${s.kind}" aria-label="Slide ${i + 1} of ${last}"><div class="in">${s.kind === "step" ? `<b class="n">${s.n}</b>` : `<svg viewBox="0 0 300 200" aria-hidden="true">${art}</svg>`}<p>${esc(s.text)}</p>${s.ask ? `<p class="ask">${esc(s.ask)}</p>` : ""}</div><footer><span>${esc(rep.name)}, ${esc(company)}</span><span>${i + 1}/${last}</span></footer></section>`;
  return sheet(`${rep.name}: ${post.slides[0].text}`, `
<h1>${esc(rep.name)}'s carousel</h1>
<p class="lead">${last} slides from ${esc(rep.name)}'s own story. ${post.status === "held" ? `<b class="bad">Held.</b> ${esc(post.why)}.` : `Shape: open with a ${esc(post.slides[0].kind && post.formula.replace("F-", ""))}, one moment, ${last - 3} steps, proof, one question.`} Proof on file: ${esc(post.source)}.</p>
<div class="deck">${post.slides.map(one).join("")}</div>`, `
.deck{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;--c:${c}}
@media(max-width:620px){.deck{grid-template-columns:1fr 1fr;gap:8px}}
.slide{aspect-ratio:4/5;container-type:inline-size;background:#fff;color:#17181a;border-radius:6px;overflow:hidden;position:relative;border:1px solid var(--rule)}
.slide .in{position:absolute;inset:0;padding:9cqw 9cqw 15cqw;display:flex;flex-direction:column;justify-content:center}
.slide svg{width:58cqw;margin:0 0 5cqw -4cqw}.slide p{margin:0;font-size:7.2cqw;line-height:1.22;letter-spacing:-.01em;text-wrap:balance}
.opening p{font-size:10.4cqw;font-weight:750;line-height:1.08}.step p{font-size:8.2cqw;font-weight:600}.slide .n{font-size:30cqw;line-height:.9;color:var(--c);margin-bottom:5cqw}
.proof p:first-of-type{font-weight:650}.proof svg{width:40cqw}.slide .ask{color:var(--c);font-weight:650;margin-top:6cqw}
.slide footer{position:absolute;left:9cqw;right:9cqw;bottom:6cqw;display:flex;justify-content:space-between;font-size:3.6cqw;color:#5b5f66}
@media print{@page{size:1080px 1350px;margin:0}body{padding:0;background:#fff}h1,.lead{display:none}main{max-width:none}.deck{display:block}.slide{width:1080px;height:1350px;border:0;border-radius:0;break-after:page}}`);
}
