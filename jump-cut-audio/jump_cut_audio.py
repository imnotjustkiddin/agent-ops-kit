"""Hide jump cuts in the sound: overlap speech across each cut, and flag cuts that land inside a word.

    python3 jump_cut_audio.py check CUTS.json WORDS.json
    python3 jump_cut_audio.py join INPUT CUTS.json --out OUT.wav [--words WORDS.json] [--overlap-ms 60] [--hard]

CUTS.json: the parts to keep, [{"start": 0.0, "end": 2.5}, ...] in seconds.
WORDS.json: [{"text": "hello", "start": 0.1, "end": 0.4}, ...] for the whole source.
INPUT: a 16-bit WAV. Anything else needs ffmpeg. The output lasts exactly as long as the kept parts.
"""
import argparse
import array
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import wave

TOL = 0.02     # transcript word times are not finer than this
FADE_S = 0.03  # short fade for a join with no silence to borrow, and for the two ends


def valid_span(row):
    return (isinstance(row, dict) and all(type(row.get(k)) in (int, float) and math.isfinite(row[k])
                                         for k in ("start", "end")) and 0 <= row["start"] < row["end"])


def load_ranges(path):
    with open(path, encoding="utf-8") as f:
        ranges = json.load(f)
    if isinstance(ranges, dict):
        ranges = ranges.get("cuts")
    if not isinstance(ranges, list) or not ranges:
        raise ValueError("cuts must be a list of parts to keep")
    for i, r in enumerate(ranges):
        if not valid_span(r):
            raise ValueError(f"part {i}: start must be 0 or more and before end")
    return ranges


def load_words(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    words = data.get("words") if isinstance(data, dict) else data
    if not isinstance(words, list) or not words or not all(valid_span(w) and isinstance(w.get("text", w.get("word")), str)
                                                          for w in words):
        raise ValueError("expected timed words with text or word fields")
    return [{**w, "text": w.get("text", w.get("word"))} for w in words]


def check_clipped(ranges, words):
    """Every cut edge that falls inside a word, kept or dropped."""
    return [{"part": i, "edge": edge, "at_s": r[key], "word": w["text"]}
            for i, r in enumerate(ranges) for edge, key in (("in", "start"), ("out", "end"))
            for w in words if w["start"] + TOL < r[key] < w["end"] - TOL]


def joins(ranges, words, overlap_s):
    """Half the overlap for each join: it may borrow only the silence around the cut, so no word comes back."""
    out = []
    for a, b in zip(ranges, ranges[1:]):
        tail = min((max(0.0, w["start"] - a["end"]) for w in words if w["end"] > a["end"] + TOL), default=overlap_s)
        head = min((max(0.0, b["start"] - w["end"]) for w in words if w["start"] < b["start"] - TOL), default=overlap_s)
        half = min(overlap_s / 2, tail, head, b["start"], (a["end"] - a["start"]) / 2, (b["end"] - b["start"]) / 2)
        out.append(max(0.0, half))
    return out


def join(samples, rate, channels, ranges, halves):
    """Interleaved 16-bit samples in, joined samples out, with an equal-power crossfade centred on each join."""
    total = len(samples) // channels
    spans = []
    for r in ranges:
        a, b = round(r["start"] * rate), round(r["end"] * rate)
        if b > total + rate // 20:
            raise ValueError(f"a part ends at {r['end']}s, but the audio is {total / rate:.2f}s long")
        spans.append((a, b - a))
    halves = [0] + [int(h * rate) for h in halves] + [0]
    frames = sum(n for _, n in spans)
    out = array.array("h", bytes(2 * frames * channels))
    pos = 0
    for i, (start, n) in enumerate(spans):
        left, right = halves[i], halves[i + 1]
        size = left + n + right
        first = (start - left) * channels
        seg = samples[first:first + size * channels]
        seg.extend(array.array("h", bytes(2 * (size * channels - len(seg)))))  # past the end is silence
        for fade, at_start in ((2 * left or int(FADE_S * rate), True), (2 * right or int(FADE_S * rate), False)):
            for k in range(min(fade, size)):
                gain = math.sin(math.pi / 2 * (k + 0.5) / fade)
                x = (k if at_start else size - 1 - k) * channels
                for c in range(channels):
                    seg[x + c] = int(seg[x + c] * gain)
        base = (pos - left) * channels
        lo, hi = max(0, -base), min(len(seg), len(out) - base)
        for k in range(lo, hi):
            out[base + k] = max(-32768, min(32767, out[base + k] + seg[k]))
        pos += n
    return out


def read_audio(path):
    """(samples, rate, channels) from a 16-bit WAV, or from anything else through ffmpeg."""
    try:
        with wave.open(path) as w:
            if w.getsampwidth() == 2:
                return unpack(w.readframes(w.getnframes())), w.getframerate(), w.getnchannels()
    except (wave.Error, EOFError):
        pass
    if not os.path.isfile(path):
        raise ValueError(f"no such file: {path}")
    if not shutil.which("ffmpeg"):
        raise ValueError("this is not a 16-bit WAV, and ffmpeg is not installed to convert it")
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "in.wav")
        subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-c:a", "pcm_s16le", wav], check=True)
        return read_audio(wav)


def unpack(raw):
    samples = array.array("h", raw)
    if sys.byteorder == "big":
        samples.byteswap()
    return samples


def write_wav(path, samples, rate, channels):
    if sys.byteorder == "big":
        samples = array.array("h", samples)
        samples.byteswap()
    with open(path, "xb") as file, wave.open(file, "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(samples.tobytes())


def report(clipped):
    for c in clipped:
        print(f"CLIPPED part {c['part']} cut-{c['edge']} at {c['at_s']}s is inside \"{c['word']}\"")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check")
    c.add_argument("cuts")
    c.add_argument("words")
    j = sub.add_parser("join")
    j.add_argument("input")
    j.add_argument("cuts")
    j.add_argument("--out", required=True)
    j.add_argument("--words")
    j.add_argument("--overlap-ms", type=float, default=60)
    j.add_argument("--hard", action="store_true", help="plain cuts with no overlap, to compare by ear")
    a = ap.parse_args(argv)
    try:
        ranges = load_ranges(a.cuts)
        words = load_words(a.words) if a.words else []
        clipped = check_clipped(ranges, words)
        report(clipped)
        if a.cmd == "check":
            print(f"{len(ranges)} parts, {len(clipped)} clipped words")
            return 1 if clipped else 0
        if os.path.exists(a.out) and os.path.samefile(a.out, a.input):
            raise ValueError("--out must not be the input file")
        samples, rate, channels = read_audio(a.input)
        if a.hard:  # plain butt join, no fades
            out = array.array("h")
            for r in ranges:
                out.extend(samples[round(r["start"] * rate) * channels:round(r["end"] * rate) * channels])
            halves = []
        else:
            if not words and len(ranges) > 1:
                print("warning: no word times, so the overlap can bring back part of a cut word", file=sys.stderr)
            halves = joins(ranges, words, a.overlap_ms / 1000)
            out = join(samples, rate, channels, ranges, halves)
        write_wav(a.out, out, rate, channels)
        tight = sum(h == 0 for h in halves)
        print(f"{a.out}: {len(out) / channels / rate:.2f}s, {max(0, len(ranges) - 1)} joins, "
              f"{tight} with no room to overlap, {len(clipped)} clipped words")
        return 1 if clipped else 0
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as e:
        print(e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
