// Each rep's own page, before any outreach. Formula + the rep's own story + proof = one carousel. Then a queue, one per day.
import { createHash } from "node:crypto";
import path from "node:path";
import { InputError, readJson, writeSafely } from "./files.mjs";
import { addDays, day, weekday, daysBetween } from "./clock.mjs";
import { study } from "./study.mjs";
import { carouselPage } from "./slides.mjs";

const digest = x => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const words = s => s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);
const count = s => s.split(/\s+/).filter(Boolean).length;

export function buildSlides(story, formula) {
  const opening = story[formula.opening];
  if (!opening) return null; // The rep has no such line. The kit doesn't write one for them.
  return [{ kind: "opening", text: opening }, { kind: "moment", text: story.moment }, ...story.steps.map((t, i) => ({ kind: "step", n: i + 1, text: t })), { kind: "proof", text: story.proof, ask: story.ask }];
}

export function checkPost({ story, slides }, profile) {
  const bad = [], all = slides.map(s => `${s.text} ${s.ask || ""}`).join(" ").toLowerCase();
  if (count(slides[0].text) > 12) bad.push(`The first slide has ${count(slides[0].text)} words. Limit 12`);
  slides.forEach((s, i) => { if (count(`${s.text} ${s.ask || ""}`) > 40) bad.push(`Slide ${i + 1} has more than 40 words`); });
  if (!story.proof || !story.proof_source) bad.push("No proof with a source");
  if (!profile.topics.includes(story.topic)) bad.push(`"${story.topic}" isn't something this buyer reads about`);
  for (const w of profile.do_not_say) if (all.includes(w.toLowerCase())) bad.push(`Says "${w}", which we can't back up`);
  return bad;
}

/** How much of the shorter post is also in the other one, counted in runs of four words. 0 is nothing, 1 is all of it. */
export function overlap(a, b) {
  const runs = slides => { const w = words(slides.map(s => s.text).join(" ")); return new Set(w.slice(3).map((_, i) => w.slice(i, i + 4).join(" "))); };
  const x = runs(a), y = runs(b), small = Math.min(x.size, y.size);
  return small ? [...x].filter(r => y.has(r)).length / small : 0;
}

/** Drafts one post for each story that hasn't got one. Runs again safely. */
export async function makePosts(ctx) {
  const { state, team, profile } = ctx, all = readJson(ctx.file("stories.json"));
  if (!Array.isArray(all)) throw new InputError("stories.json should be a list that starts with [ and ends with ].");
  for (const [i, s] of all.entries()) if (!s?.id || !s.rep || !s.written_on || !s.moment || !Array.isArray(s.steps)) throw new InputError(`stories.json: story ${s?.id || i + 1} needs an id, a rep, a written_on date, a moment and a list of steps.`);
  const result = study(await ctx.posts.list(), ctx.now);
  if (!result.formulas.length) throw new InputError("No opening won often enough to make a formula. Study more accounts before you make posts.");
  state.study = { at: ctx.now, table: result.table, left: result.left.length };
  const made = [];
  for (const rep of team.reps) {
    const mine = all.filter(s => s.rep === rep.id && s.written_on <= day(ctx.now));
    for (const story of mine) {
      if (state.posts[story.id]?.status && state.posts[story.id].status !== "held") continue;
      const formula = result.formulas.find(f => story[f.opening]);
      const id = story.id, base = { id, rep: rep.id, topic: story.topic, made_at: ctx.now };
      if (!formula) { state.posts[id] = { ...base, status: "held", why: `${rep.name} hasn't given an opening line that fits a winning formula` }; made.push(state.posts[id]); continue; }
      const slides = buildSlides(story, formula), bad = checkPost({ story, slides }, profile);
      for (const o of Object.values(state.posts)) {
        if (o.id === id || !o.slides || o.status === "held") continue;
        const same = overlap(slides, o.slides);
        if (same > team.overlap_limit) bad.push(`${Math.round(same * 100)}% of it is already in ${ctx.repName(o.rep)}'s post ${o.id}. Use a story that happened to ${rep.name}`);
      }
      const post = { ...base, formula: formula.id, drawing: story.drawing, slides, source: story.proof_source, hash: digest(slides), status: bad.length ? "held" : "draft", ...(bad.length ? { why: bad.join("; ") } : {}) };
      state.posts[id] = post; made.push(post);
      writeSafely(path.join(ctx.outDir, "posts", `${rep.id}-${id}.html`), carouselPage(post, rep, ctx.campaign.sender.company));
    }
  }
  ctx.save();
  return { study: result, made };
}

export async function approvePosts(ctx, { by }) {
  const rep = ctx.team.reps.find(r => r.name.toLowerCase() === String(by || "").trim().toLowerCase());
  if (!rep) throw new InputError("A post goes out under one person's name, so that person approves it. Use one of these names: " + ctx.team.reps.map(r => r.name).join(", ") + ".");
  const mine = Object.values(ctx.state.posts).filter(p => p.rep === rep.id), done = [];
  // One a day, on the posting days, after anything already in the queue.
  const taken = new Set(mine.filter(p => p.slot).map(p => day(p.slot)));
  let d = day(ctx.now);
  for (const p of mine.filter(p => p.status === "draft")) {
    if (digest(p.slides) !== p.hash) throw new InputError(`Post ${p.id} was changed after it was checked. Run posts again.`);
    do d = addDays(d, 1); while (!ctx.team.post_days.includes(weekday(d)) || taken.has(d));
    taken.add(d);
    const slot = `${d}T${ctx.team.post_time}`, r = await ctx.scheduler.queue({ key: p.id, rep: rep.id, slot, file: `posts/${rep.id}-${p.id}.html` });
    Object.assign(p, { status: "queued", slot, queue_id: r.id, approved_by: rep.name });
    ctx.save(); done.push(p);
  }
  return done;
}

/** Asks the scheduler what is live. A post counts only when there's a link to it. */
export async function syncPosts(ctx) {
  for (const r of await ctx.scheduler.status({ now: ctx.now })) {
    const p = ctx.state.posts[r.key];
    if (p && r.status === "live" && /^https:\/\//.test(r.url || "") && p.status !== "live") Object.assign(p, { status: "live", url: r.url, live_at: r.at });
  }
  ctx.save();
}

/** The credibility gate. Would a stranger who opens this rep's page see someone who knows the subject? */
export function credible(ctx, repId) {
  const need = ctx.team.posts_needed_before_invites;
  const live = Object.values(ctx.state.posts).filter(p => p.rep === repId && p.status === "live" && ctx.profile.topics.includes(p.topic) && p.live_at <= ctx.now && daysBetween(p.live_at, ctx.now) <= 45);
  return { ok: live.length >= need, live: live.length, need, why: live.length >= need ? `${live.length} relevant posts are live` : `${ctx.repName(repId)}'s page has ${live.length} of ${need} relevant posts live` };
}
