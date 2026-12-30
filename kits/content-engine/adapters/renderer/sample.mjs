// Draws the slides as SVG files you can open. Doesn't make video: it leaves an edit list, captions and an ffmpeg command.
import { slide } from "../../src/art.mjs";
export default () => ({ slides: (slides, name) => slides.map((s, i) => slide(s, i, slides.length, name)), video: () => null });
