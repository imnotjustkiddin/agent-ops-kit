// STAND-IN: no intelligence here. It plays back data/scripted-replies.json so you can watch the crew work for free.
// Replies are filed by ticket, role, round and attempt. Many are wrong on purpose. The stand-in never learns: it makes
// the same mistake in the second week as in the first. If the second week goes better, the crew around it did that.
import path from "node:path";
import { readJson } from "../files.mjs";
import { ModelError } from "./errors.mjs";

export default function (settings, env, { root }) {
  const script = readJson(path.join(root, "data", "scripted-replies.json"));
  return {
    async call({ ref, role, round, attempt, system, user }) {
      const rounds = script[ref]?.[role];
      if (!rounds) throw new ModelError(`The stand-in has no ${role} reply for ${ref}. It only knows the sample tickets. GOING-LIVE.md shows how to connect a real model`, { billed: false });
      const takes = rounds[Math.min(round, rounds.length - 1)], take = takes[Math.min(attempt, takes.length - 1)];
      if (take.fail) throw new ModelError(take.fail, { retry: true, billed: false });
      const text = typeof take.reply === "string" ? take.reply : JSON.stringify(take.reply);
      return { text, usage: { input_tokens: Math.ceil((system.length + user.length) / 4), output_tokens: Math.ceil(text.length / 4) } };
    },
  };
}
