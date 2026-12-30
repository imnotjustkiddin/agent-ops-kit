// Fills in config/templates. This is the real writer: no model, so nothing in a message is invented.
import path from "node:path";
import { InputError, readText } from "../../src/files.mjs";
import { bridgeFor } from "../../src/bar.mjs";
export default ctx => ({
  async write({ contact, account, step, rep }) {
    if (!/^[\w-]+\.txt$/.test(step.template)) throw new InputError(`sequence.json: "${step.template}" is not a template name.`);
    const text = readText(path.join(ctx.root, "config", "templates", step.template)).replace(/\r\n/g, "\n").trim();
    const values = {
      first_name: contact.first_name, company: account.name, signal: account.signal, sales_line: ctx.campaign.sales_line, bridge: bridgeFor(ctx.bar, account.signal_kind, ctx.barFor({})),
      insight: ctx.profile.insight, sender_name: rep.name, postal_address: ctx.campaign.sender.postal_address, opt_out_line: ctx.campaign.opt_out_line,
    };
    const filled = text.replace(/\{\{(\w+)\}\}/g, (whole, k) => Object.hasOwn(values, k) ? values[k] : whole);
    const m = filled.match(/^Subject: (.+)\n\n([\s\S]+)$/);
    if (!m) throw new InputError(`${step.template} must start with "Subject: ..." and then an empty line.`);
    return { subject: m[1], body: m[2] };
  },
});
