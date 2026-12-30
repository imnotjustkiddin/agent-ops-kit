// === CONNECT YOUR SPEECH-TO-TEXT HERE ===
// Must return: take(cycle) -> { clip: "file name", seconds, words: [["word", start, end], ...] } or null when nobody has filmed yet.
// The one thing you can't do without is a start and end time for EACH WORD. Times for each sentence aren't enough,
// because the cuts fall between words and the cutaways land on one.
// Whisper can do it and runs on your own computer: https://github.com/openai/whisper (look for word_timestamps).
// Ask the tool to keep "um" and false starts. Many tidy them away, and then the edit list can't cut what it can't see.
// Numbers matter: if it writes 41 where the script says forty-one, that line won't match. Turn number formatting off,
// or write the script the way the tool writes.
// Film: a clip-on mic, the camera on a stand, one second of silence at each end, tall 4K if your phone has it.
import { InputError } from "../../src/files.mjs";
export default () => ({ take() { throw new InputError("adapters/transcript/connect-here.mjs hasn't been written yet."); } });
