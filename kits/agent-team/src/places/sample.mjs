// SAMPLE PLACES. The bakery's website and a neighborhood noticeboard, both made up and both only folders on your computer.
// The website has two copies, like most real ones: "main" is what has been saved, "live" is what customers see.
// Only files named in publish-list.json go from one to the other. That gap is why "merged" isn't "live".
import fs from "node:fs";
import path from "node:path";
import { readOr, walk, writeSafely } from "../files.mjs";
import { HOURS } from "../lessons.mjs";

/** The place said no. The cause is a short fixed name, so the breaker can count it. */
export class PlaceError extends Error { constructor(cause, message) { super(message); this.cause = cause; } }
const get = (dir, f) => { try { return fs.readFileSync(path.join(dir, f), "utf8"); } catch { return null; } };
const put = (dir, f, text) => text === null ? fs.rmSync(path.join(dir, f), { force: true }) : writeSafely(path.join(dir, f), text);

/** Does the live site still work? Reads the live copy only. */
export function health(files) {
  const bad = [], json = f => { try { return JSON.parse(files[f]); } catch { bad.push(`${f} can't be read`); return {}; } };
  for (const [k, v] of Object.entries(json("hours.json"))) if (!HOURS.test(v)) bad.push(`The opening-hours sign can't read "${v}" for ${k}, so it shows nothing at all`);
  for (const [k, v] of Object.entries(json("prices.json"))) if (!(Number.isFinite(v) && v > 0)) bad.push(`${k} has no real price`);
  for (const [f, text] of Object.entries(files)) for (const [, to] of f.endsWith(".md") ? text.matchAll(/\]\((pages\/[^)]+)\)/g) : []) if (!files[to]) bad.push(`${f} links to ${to}, which isn't there`);
  return bad;
}

export function open(root, dir) {
  const main = path.join(dir, "place", "main"), live = path.join(dir, "place", "live"), board = path.join(dir, "place", "noticeboard");
  if (!fs.existsSync(board)) { // Made last, so a crash halfway through setting up starts again.
    fs.cpSync(path.join(root, "data", "shop"), main, { recursive: true });
    fs.cpSync(path.join(root, "data", "shop"), live, { recursive: true });
    writeSafely(path.join(board, "login.json"), { signed_in: false, note: "The sample login ran out over the weekend." });
  }
  const all = d => Object.fromEntries(walk(d).filter(f => !/\.(tmp|old)$/.test(f)).map(f => [f, get(d, f)]));
  const site = {
    name: "website", owns: f => !f.startsWith("noticeboard/"),
    read: f => get(main, f), live: f => get(live, f), all: () => all(main), all_live: () => all(live),
    save(files) { for (const [f, t] of Object.entries(files)) put(main, f, t); },
    publish() {
      const list = JSON.parse(get(main, "publish-list.json") || "[]");
      for (const f of list) put(live, f, get(main, f));
      for (const f of walk(live)) if (!list.includes(f)) put(live, f, null);
    },
    unpublished() { const list = JSON.parse(get(main, "publish-list.json") || "[]"); return [...new Set([...list, ...walk(live)])].filter(f => (list.includes(f) ? get(main, f) : null) !== get(live, f)); },
    health: () => health(all(live)),
  };
  const notices = {
    name: "noticeboard", owns: f => f.startsWith("noticeboard/"),
    read: f => get(board, f.slice(12)), live: f => get(board, f.slice(12)),
    all: () => Object.fromEntries(walk(board).filter(f => f.endsWith(".md")).map(f => ["noticeboard/" + f, get(board, f)])), all_live: () => ({}),
    save(files) {
      if (!readOr(path.join(board, "login.json"), {}).signed_in) throw new PlaceError("login", "The noticeboard asked for a login, and nobody is signed in");
      for (const [f, t] of Object.entries(files)) put(board, f.slice(12), t);
    },
    publish() {}, unpublished: () => [], health: () => [],
    login: "Sign in to the neighborhood noticeboard and tick “stay signed in”",
    /** Only the sample has this. For real, you sign in yourself, and nothing here can do it for you. */
    pretendSignIn() { writeSafely(path.join(board, "login.json"), { signed_in: true }); },
  };
  return [notices, site];
}
