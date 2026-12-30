// Rules a message must pass before a person is asked to read it.
export const safeField = v => typeof v === "string" && v.length > 0 && v.length <= 200 && !/[\r\n{}<>]/.test(v) && !/^[=+@-]/.test(v);

export function checkCopy(msg, { step, account, campaign, sequence }) {
  const problems = [], all = `${msg.subject}\n${msg.body}`, lower = all.toLowerCase();
  if (!msg.subject || /[\r\n]/.test(msg.subject)) problems.push("Subject is empty or has a line break");
  if (/^(re|fwd?):/i.test(msg.subject)) problems.push("Subject pretends to be a reply");
  if (/\b[A-Z]{4,}\b.*\b[A-Z]{3,}\b|!!/.test(msg.subject || "")) problems.push("Subject shouts");
  if (/\{\{|\}\}/.test(all)) problems.push("A blank was not filled in");
  if (step === 0 && !msg.body.includes(account.signal)) problems.push("The reason for writing is missing");
  if (!campaign.sender.postal_address || !msg.body.includes(campaign.sender.postal_address)) problems.push("Postal address is missing");
  if (!campaign.opt_out_line || !msg.body.includes(campaign.opt_out_line)) problems.push("Opt-out line is missing");
  if (campaign.sales_line !== undefined && (!campaign.sales_line || !msg.body.includes(campaign.sales_line))) problems.push("It doesn't say it's a sales note");
  const words = msg.body.split(/\s+/).filter(Boolean).length;
  if (words > sequence.max_words) problems.push(`${words} words, limit ${sequence.max_words}`);
  for (const p of sequence.banned_phrases) if (lower.includes(p)) problems.push(`Uses "${p}"`);
  return problems;
}
