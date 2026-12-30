// Makes the practice recording and the practice results in data/. You don't need to run it.
// Run it (node tools/make-sample-data.mjs) if you change data/drafts.json, so the recording says the new words.
// It never touches the sample posts in data/posts, or the notes on them. The same run always gives the same files.
import fs from "node:fs"; import path from "node:path";
const D = path.join(import.meta.dirname, "..", process.argv[2] || "data"), read = f => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../data", f), "utf8"));
const rows = a => "[\n" + a.map(x => JSON.stringify(x)).join(",\n") + "\n]\n", keyed = o => "{\n" + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n") + "\n}\n";
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(D, f)), { recursive: true }); fs.writeFileSync(path.join(D, f), t); };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, r2 = n => Math.round(n * 100) / 100;

const speak = (text, t, pace = 3.5) => { const out = []; for (const s of text.split(/(?<=[.?!])\s+/)) { for (const w of s.split(/\s+/)) { const d = (.12 + w.replace(/\W/g, "").length * .035) * (3.5 / pace); out.push([w, r2(t), r2(t + d)]); t += d + .03; } t += .16; } return [out, t]; };
// ---------- the recording: one long take for each batch, as a speech-to-text tool would return it
const drafts = read("drafts.json"), NUM = ["one", "two", "three", "four", "five", "six", "seven", "eight"];
const ORDER = { 1: ["PR-01", "PR-02", "PR-03", "PR-04", "PR-05", "PR-06"], 2: ["PR-07", "PR-08", "PR-09", "PR-10", "PR-11"] };
// again: starts, stops, says the whole line again.  slip: a wrong word, then the line again.  um: a filler.  gap: a long pause.  lost: never said cleanly.
const TROUBLE = { "PR-01/h0": "again", "PR-01/b2": "slip", "PR-01/b4": "gap", "PR-02/h0": "slip", "PR-02/b2": "um", "PR-02/b4": "again", "PR-03/b1": "um", "PR-03/b3": "slip", "PR-04/b1": "again", "PR-04/b4": "lost", "PR-04/b5": "gap", "PR-05/h1": "slip", "PR-05/b2": "again", "PR-05/b4": "um", "PR-06/b1": "slip", "PR-06/b4": "again", "PR-07/b2": "um", "PR-07/b4": "slip", "PR-08/b4": "again", "PR-08/b2": "gap", "PR-09/h1": "again", "PR-09/b1": "um", "PR-10/b4": "slip", "PR-10/b1": "gap", "PR-11/b2": "again", "PR-11/b3": "um" };
for (const [n, ids] of Object.entries(ORDER)) {
  const out = []; let t = 1.4;
  const say = (text, wait) => { const [w, e] = speak(text, t, 3.3); out.push(...w); t = e + wait; };
  ids.forEach((id, i) => {
    const d = drafts[id].at(-1); say(`Card ${NUM[i]}.`, 1.1);
    for (const [key, text] of [...d.keep.map((k, j) => [`h${j}`, d.hooks[k].text]), ...d.body.map(b => [b.id, b.say])]) {
      const ws = text.split(/\s+/), bad = TROUBLE[`${id}/${key}`];
      if (bad === "again") say(ws.slice(0, Math.ceil(ws.length * .45)).join(" ") + " no.", .8);
      if (bad === "slip") say(ws.map((w, k) => k === ws.length - 2 ? "thing" : w).join(" ") + " Sorry.", .9);
      if (bad === "lost") { say(ws.slice(0, 7).join(" ") + " hang on.", .9); say(ws.slice(0, 5).join(" ") + " I'll skip that.", 1); continue; }
      if (bad === "um") { const k = Math.floor(ws.length / 2); say(ws.slice(0, k).join(" "), .1); say("um", .12); say(ws.slice(k).join(" "), .75); continue; }
      if (bad === "gap") { const k = Math.floor(ws.length / 2); say(ws.slice(0, k).join(" "), .95); say(ws.slice(k).join(" "), .75); continue; }
      say(text, .75);
    }
    t += .6;
  });
  put(`takes/cycle-${n}.words.json`, `{ "practice": true, "clip": "take-cycle-${n}.mp4", "seconds": ${r2(t + 1)}, "words": [\n${out.map(w => JSON.stringify(w)).join(",\n")}\n] }\n`);
}

// ---------- results. Practice numbers. None of these posts has gone out, so somebody had to make them up
const AT = { 24: .5, 72: .75, 168: .92, 720: 1 }, res = {};
const SKIP = { "PR-01": [31, 44], "PR-02": [29, 41], "PR-03": [36, 34], "PR-04": [33, 47], "PR-05": [35, 45], "PR-06": [30, 43], "PR-07": [28, 32], "PR-08": [32, 30], "PR-09": [37, 34], "PR-10": [30, 34], "PR-11": [35, 29] };
const LIFT = { "PR-01": 1.3, "PR-02": 1.9, "PR-03": 1.0, "PR-04": .8, "PR-05": 1.1, "PR-06": .9, "PR-07": 2.3, "PR-08": 1.5, "PR-09": .9, "PR-10": 1.2, "PR-11": 1.1 };
const add = (k, f) => { res[k] = Object.fromEntries(Object.entries(AT).map(([h, a]) => [h, Object.fromEntries(Object.entries(f(a)).map(([m, v]) => [m, Math.round(v * 10) / 10]))])); };
for (const [id, l] of Object.entries(LIFT)) {
  SKIP[id].forEach((s, i) => { const R = (1500 + rnd() * 500) * (id === "PR-04" && i ? .16 : 1); add(`${id}/instagram-trial/${"AB"[i]}`, a => ({ reach: Math.round(R * a), views: Math.round(R * a * 1.15), skip_rate: s + (a < .7 ? 1 : 0), sends: Math.round(R * a * (60 - s) * .0004), saves: Math.round(R * a * .009), comments: Math.round(R * a * .003) })); });
  const s = Math.min(...SKIP[id]), j = () => .85 + rnd() * .3;
  let R = 2600 * l * j(); add(`${id}/instagram-reels`, a => ({ reach: Math.round(R * a), views: Math.round(R * a * 1.2), skip_rate: s + 2, sends: Math.round(R * a * (60 - s) * .0005), saves: Math.round(R * a * .012), comments: Math.round(R * a * .004) }));
  let C = 1400 * l * j(); add(`${id}/instagram-carousel`, a => ({ reach: Math.round(C * a), views: Math.round(C * a * 1.4), saves: Math.round(C * a * .009 * l), sends: Math.round(C * a * .005 * j()), comments: Math.round(C * a * .003) }));
  let T = 1900 * l * j(); add(`${id}/tiktok`, a => ({ views: Math.round(T * a), watched_pct: Math.round(66 - s * .7), shares: Math.round(T * a * .004 * j()), comments: Math.round(T * a * .004) }));
  let Y = 820 * l * j(); add(`${id}/youtube-shorts`, a => ({ views: Math.round(Y * a), subs: Math.round(Y * a * .004), comments: Math.round(Y * a * .002) }));
  let L = 700 * (["PR-05", "PR-07", "PR-09"].includes(id) ? 1.7 : 1) * j(); add(`${id}/linkedin`, a => ({ views: Math.round(L * a), conversations: Math.round(L * a * .003), comments: Math.round(L * a * .006) }));
  let X = 310 * l * j(); add(`${id}/x`, a => ({ views: Math.round(X * a), replies: Math.round(X * a * .006) }));
  let H = 520 * j(); add(`${id}/threads`, a => ({ views: Math.round(H * a), replies: Math.round(H * a * .008 * j()) }));
}
put("results.json", keyed(res));
put("own-history.json", keyed({ note: "Posts from before the engine. Practice numbers. They have no ids, so they set the usual number for a lane and can't teach anything else.", "youtube-shorts": [610, 720, 540, 880, 690, 1010, 760, 640, 700, 590], linkedin: [520, 610, 480, 700, 655, 590, 430, 760, 640, 600], x: [240, 310, 190, 280, 260, 330, 220, 300, 270, 250], threads: [410, 380, 520, 460, 390, 440, 500, 420, 480, 450], tiktok: [1500, 1200, 1800, 1650, 1400, 1300, 1900, 1550, 1450, 1600], "instagram-reels": [2100, 1800, 2400, 2000, 2300, 1900, 2600, 2200, 1700, 2050], "instagram-carousel": [900, 1100, 1300, 1000, 1200, 950, 1150, 1050, 1250, 980] }));
