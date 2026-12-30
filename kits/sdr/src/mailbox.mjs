// A mailbox earns its volume. New ones start small, and one that upsets people stops. This can lower a limit, never raise it.
import { InputError, readJson } from "./files.mjs";
import { daysBetween, isDate } from "./clock.mjs";

export function health(box, rules, now) {
  const missing = ["spf", "dkim", "dmarc"].filter(k => box[k] !== true).map(k => k.toUpperCase());
  const age = isDate(box.first_used) ? daysBetween(box.first_used, now) : null, enough = box.sent >= rules.judge_after;
  const bounced = box.sent ? box.bounced / box.sent : 0, spam = box.sent ? box.spam / box.sent : 0, stop = why => ({ rep: box.rep, ok: false, allow: 0, why, age });
  if (missing.length) return stop(`${missing.join(" and ")} isn't set up, so mail services can't tell it's really you`);
  if (age === null || age < 0) return stop("Nobody wrote down when this mailbox was first used");
  // Under the count that makes a rate, one spam report still stops it. Somebody was upset enough to press the button.
  if (!enough && (box.spam > 0 || box.bounced >= rules.early_bounces)) return stop(`${box.spam ? `${box.spam} spam report${box.spam === 1 ? "" : "s"}` : `${box.bounced} bounces`} in only ${box.sent} messages. A person finds out why`);
  if (enough && spam >= rules.most_spam) return stop(`${box.spam} spam report${box.spam === 1 ? "" : "s"} in ${box.sent} messages`);
  if (enough && bounced > rules.most_bounced) return stop(`${box.bounced} of ${box.sent} messages bounced`);
  const step = [...rules.ramp].reverse().find(r => age >= r.after_days);
  return { rep: box.rep, ok: true, allow: step.a_day, age, why: `In use for ${age} days, so up to ${step.a_day} a day` };
}
export function mailboxes(ctx) {
  const rules = ctx.mailRules, list = readJson(ctx.file("mailboxes.json")).mailboxes;
  if (!rules.ramp?.length || rules.ramp[0].after_days !== 0) throw new InputError("config/mailboxes.json: the ramp has to start at 0 days.");
  return Object.fromEntries(ctx.team.reps.map(r => {
    const box = list?.find(b => b.rep === r.id);
    if (box && ![box.sent, box.bounced, box.spam].every(n => Number.isInteger(n) && n >= 0)) throw new InputError(`mailboxes.json: sent, bounced and spam for "${r.id}" must be whole numbers.`);
    return [r.id, box ? health(box, rules, ctx.now) : { rep: r.id, ok: false, allow: 0, age: null, why: "No record for this mailbox" }];
  }));
}
