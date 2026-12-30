// SAMPLE: reads data/network-export.json, made-up posts.
import { readJson } from "../../src/files.mjs";
export default ctx => ({ async list() { return readJson(ctx.file("network-export.json")); } });
