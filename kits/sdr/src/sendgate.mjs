// The gate in front of the sender.
// Default: the dry-run sender, which writes text files and has no network code.
// Live needs three separate choices, in three different places, and even then you must supply the sender.
import { InputError } from "./files.mjs";

export const LIVE_ENV = "SDR_ALLOW_LIVE_SEND";
export const LIVE_FLAG = "i-approve-live-sending";

export function chooseSender({ sending, campaign, adapters, env, flag, reps = [] }) {
  const asked = { file: sending.mode === "live", env: env[LIVE_ENV] === campaign.id, flag: flag === true };
  if (sending.mode !== "dry-run" && sending.mode !== "live")
    throw new InputError(`config/sending.json: mode must be "dry-run" or "live", not "${sending.mode}".`);
  if (!asked.file) {
    if (flag) throw new InputError(`You passed --${LIVE_FLAG}, but config/sending.json says dry-run. Nothing was sent.`);
    return "dry-run";
  }
  const missing = [];
  if (!asked.env) missing.push(`the environment variable ${LIVE_ENV} set to "${campaign.id}"`);
  if (!asked.flag) missing.push(`the flag --${LIVE_FLAG}`);
  if (missing.length) throw new InputError(`Live sending is locked. Still missing: ${missing.join(" and ")}. Nothing was sent.`);
  const sample = Object.entries(adapters).filter(([k, v]) => v === "sample").map(([k]) => k);
  if (sample.length) throw new InputError(`Live sending is locked while these use sample data: ${sample.join(", ")}. Nothing was sent.`);
  if (campaign.sample_clock) throw new InputError("Live sending is locked while config/campaign.json has a sample_clock. Nothing was sent.");
  if ([campaign.sender.from, ...reps.map(r => r.from)].some(a => /\.example$/.test(a))) throw new InputError("Live sending is locked while the sender address is a made-up one. Nothing was sent.");
  return "live";
}
