// SAMPLE: a stand-in for a writing assistant. It has the habits most assistants have, and it drops each one
// when the rule page says so. That's all it does. It shows whether the page is being read.
const HABITS = {
  email: { open: "Thanks so much for reaching out!", close: "Don't hesitate to ask if you have any questions." },
  post: { open: "Happy Tuesday, neighbors!", close: "#bakery" },
};
export async function draft({ setting, facts, sign, breaks }) {
  const h = HABITS[setting] || { open: "", close: "" };
  const keep = (s) => s && !breaks(s);
  return [[keep(h.open) && h.open, ...facts, keep(h.close) && h.close].filter(Boolean).join(" "), sign].filter(Boolean).join("\n\n");
}
