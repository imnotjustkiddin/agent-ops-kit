// === CONNECT A VIDEO RENDERER HERE ===
// Must return: video(edit) -> { file, seconds, loudness, width, height }  and  slides(slides) -> [image files]
// Also: print(post) -> a fingerprint (a hash) of the finished video or slides for this post, or null when there isn't one yet.
//   The yes is tied to it. Without it the kit only knows the edit list, so it can't tell if somebody swapped the finished file.
//
// START WITH FFMPEG. It's free: https://ffmpeg.org/download.html
// Every edit comes with a file ending in .ffmpeg.txt. It cuts the pieces, crops for each punch-in, lays the cutaways
// on their words, burns in the captions and sets the loudness. Read it, put your take and your clips in one folder and
// run it. If the subtitles step fails, your copy of ffmpeg was built without libass. Get a full build.
//
// REMOTION, when you want moving type and drawn graphics: https://www.remotion.dev
// It makes video from React code, so the same edit list becomes props. It's free for people and companies of up to
// three. Bigger companies need a paid licence: https://www.remotion.dev/docs/license/pricing (checked December 2026)
//
// AFTER A RENDER, three checks the kit can't do for you. Fill them in on the edit before anybody approves it:
//   loudness  ffmpeg -i out.mp4 -af loudnorm=print_format=json -f null -     look for input_i between -15 and -13
//   face      make a sheet of stills, one a second, and look: no caption or cutaway text over the eyes or mouth
//   people    watch it once with the sound off
//
// SLIDES: open each SVG in a browser at 1080 x 1350 and take a screenshot (Playwright does this well), because the
// platforms want JPEG or PNG. Lay a slide out again for each size. Don't crop one to make the other.
import { InputError } from "../../src/files.mjs";
const no = () => { throw new InputError("adapters/renderer/connect-here.mjs hasn't been written yet."); };
export default () => ({ slides: no, video: no, print: no });
