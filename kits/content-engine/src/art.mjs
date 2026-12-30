// Slides, drawn as SVG at 1080 x 1350. Use a picture of the real screen or page where you have one. These drawings stand in for it.
import { words } from "./files.mjs";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const L = (d, w = 20) => `<path d="${d}" stroke-width="${w}"/>`;
// Each drawing sits in a 600 x 600 box. f is the fill colour, and lines take the ink colour from the group.
const lines = (x, y, w, n, gap = 60) => L(Array.from({ length: n }, (_, i) => `M${x} ${y + i * gap} H${x + (i % 3 === 2 ? w * .6 : w)}`).join(" "), 14), tick = (x, y, s = 1) => L(`M${x} ${y} l${22 * s} ${26 * s} l${44 * s} ${-52 * s}`, 18), cross = (x, y, s = 40) => L(`M${x} ${y} l${s} ${s} M${x + s} ${y} l${-s} ${s}`, 18);
const sheet = (x, y, w, h, f = "none") => `<path d="M${x} ${y} H${x + w - 70} L${x + w} ${y + 70} V${y + h} H${x} Z" fill="${f}" stroke-width="20"/>`;
export const ART = {
  sign: f => `<path d="M210 40 H390 L500 150 V320 L390 430 H210 L100 320 V150 Z" fill="${f}" stroke-width="20"/>` + L("M300 430 V590 M210 590 H390") + L("M190 235 H410", 24),
  tries: f => Array.from({ length: 10 }, (_, i) => `<g transform="translate(${20 + (i % 5) * 116} ${150 + Math.floor(i / 5) * 170})"><path d="M0 0 H96 V130 H0 Z" fill="${f}" stroke-width="16"/>${cross(30, 46, 36)}</g>`).join(""),
  page: f => sheet(120, 40, 360, 520) + `<path d="M160 270 H440 V330 H160 Z" fill="${f}" stroke-width="10"/>` + lines(170, 160, 250, 2, 50) + L("M180 300 H410", 14) + lines(170, 390, 250, 3, 50),
  pages: f => sheet(60, 100, 300, 430, f) + sheet(250, 50, 300, 430, "none") + lines(300, 190, 200, 4, 60),
  versions: f => sheet(30, 110, 240, 360) + sheet(330, 110, 240, 360) + lines(70, 220, 160, 4, 55) + lines(370, 220, 160, 1) + `<path d="M360 250 H540 V300 H360 Z" fill="${f}" stroke-width="10"/>` + lines(370, 330, 160, 2, 55),
  bars: f => `<path d="M330 60 H430 V520 H330 Z" fill="${f}" stroke-width="20"/><path d="M70 420 H150 V520 H70 Z M200 380 H280 V520 H200 Z M480 440 H550 V520 H480 Z" stroke-width="20" fill="none"/>` + L("M20 545 H590", 20),
  gauge: f => `<path d="M60 420 A240 240 0 0 1 540 420 Z" fill="${f}" stroke-width="20"/>` + L("M300 420 L150 330", 24) + L("M300 210 V250 M130 250 L160 280 M470 250 L440 280", 16) + L("M40 480 H560", 20),
  loop: f => `<circle cx="300" cy="300" r="150" fill="${f}" stroke-width="20"/>` + L("M300 210 V300 L365 340") + L("M80 330 A225 225 0 0 1 480 165 M520 270 A225 225 0 0 1 120 435") + L("M480 80 V170 H390 M120 520 V430 H210"),
  switch: f => `<path d="M150 40 H450 V560 H150 Z" stroke-width="20" fill="none"/><path d="M230 300 H370 V460 H230 Z" fill="${f}" stroke-width="20"/>` + L("M230 140 H370 M300 140 V300", 18) + L("M190 510 H410", 12),
  list: f => `<path d="M90 40 H510 V560 H90 Z" fill="none" stroke-width="20"/><path d="M90 40 H510 V130 H90 Z" fill="${f}" stroke-width="20"/>` + [210, 320, 430].map(y => tick(140, y) + L(`M260 ${y} H450`, 16)).join(""),
  marks: f => sheet(110, 40, 380, 520) + tick(160, 170) + L("M280 170 H430", 14) + tick(160, 270) + L("M280 270 H430", 14) + `<circle cx="190" cy="390" r="58" fill="${f}" stroke-width="14"/>` + cross(168, 368, 44) + L("M280 390 H430", 14) + L("M280 480 H380", 14),
  search: f => `<circle cx="250" cy="250" r="180" fill="${f}" stroke-width="24"/>` + L("M380 380 L550 550", 40) + lines(160, 210, 180, 2, 70),
  plug: f => `<path d="M60 220 H230 V380 H60 Z" fill="${f}" stroke-width="20"/>` + L("M230 260 H290 M230 340 H290 M60 300 H0") + `<path d="M380 200 H470 A100 100 0 0 1 470 400 H380 Z" fill="none" stroke-width="20"/>` + L("M570 300 H600 M420 260 V270 M420 330 V340", 20),
  ladder: f => `<path d="M210 390 H390 V470 H210 Z" fill="${f}" stroke-width="12"/>` + L("M210 30 V580 M390 30 V580 M210 110 H390 M210 200 H390 M210 290 H390 M210 380 H390 M210 470 H390", 22),
};
export const wrap = (t, n) => { const out = [""]; for (const w of words(t)) { if ((out.at(-1) + " " + w).trim().length > n) out.push(w); else out[out.length - 1] = (out.at(-1) + " " + w).trim(); } return out; };
const LOOK = [["#c8452d", "#fff6ea", "#f2b8a2"], ["#f6efe2", "#22201c", "#e8a48f"], ["#f6efe2", "#22201c", "#f0cf8e"], ["#23423a", "#f6efe2", "#5d8a78"], ["#f6efe2", "#22201c", "#a9c4b5"], ["#f6efe2", "#22201c", "#f0cf8e"], ["#22201c", "#f6efe2", "#c8452d"]];
export function slide(s, i, n, name) {
  const [bg, ink, fill] = i === n - 1 ? LOOK[6] : LOOK[i % 6], big = i === 0, size = big ? 104 : words(s.t).length <= 3 ? 96 : 72, head = wrap(s.t, Math.floor(920 / (size * .53))), body = s.b ? wrap(s.b, 36) : [], font = `font-family="Helvetica Neue,Helvetica,Arial,sans-serif"`;
  const y0 = 150 + size, y1 = y0 + (head.length - 1) * size * 1.06 + 76, bottom = body.length ? y1 + (body.length - 1) * 58 : y0 + (head.length - 1) * size * 1.06, room = 1250 - bottom - 50, k = Math.min(1.05, room / 600);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1350" role="img" aria-label="${esc(`Slide ${i + 1}: ${s.t} ${s.b}`)}"><rect width="1080" height="1350" fill="${bg}"/><g fill="${ink}" ${font}><text x="80" y="110" font-size="30" font-weight="700" letter-spacing="1">${esc(name)}</text><text x="1000" y="110" font-size="30" text-anchor="end">${i + 1} of ${n}</text>${head.map((l, j) => `<text x="80" y="${y0 + j * size * 1.06}" font-size="${size}" font-weight="800" letter-spacing="-${size * .025}">${esc(l)}</text>`).join("")}${body.map((l, j) => `<text x="80" y="${y1 + j * 58}" font-size="44">${esc(l)}</text>`).join("")}</g><g transform="translate(${1000 - 600 * k} ${1270 - 600 * k}) scale(${k})" stroke="${ink}" fill="none" stroke-linejoin="round" stroke-linecap="round">${(ART[s.art] || ART.page)(fill)}</g>${i < n - 1 ? `<path d="M80 1240 h70 m-24 -24 l24 24 l-24 24" stroke="${ink}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>` : ""}</svg>`;
}
