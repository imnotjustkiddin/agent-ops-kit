"""Write chapter marks (ID3v2 CHAP and CTOC) into an MP3 without re-encoding it. Standard library only.

    python3 mp3_chapters.py write EPISODE.mp3 CHAPTERS.json
    python3 mp3_chapters.py show EPISODE.mp3

CHAPTERS.json: {"chapters": [{"startTime": 0, "title": "Intro"}, ...]} with times in seconds.
Only the tag at the front changes. Other tags are kept, and the audio bytes are checked to be the same.
"""
import argparse
import json
import os
import shutil
import struct
import sys
import tempfile

BITRATES = {  # kbit/s for Layer III, by MPEG version bits
    3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
RATES = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}
NO_OFFSET = 0xFFFFFFFF


def syncsafe(n):
    return bytes((n >> s) & 0x7F for s in (21, 14, 7, 0))


def unsyncsafe(b):
    return b[0] << 21 | b[1] << 14 | b[2] << 7 | b[3]


def split(data):
    """(tag version, [(id, flags, body)], audio bytes). Refuses tags it cannot rewrite safely."""
    if data[:3] != b"ID3":
        return 3, [], data
    version, flags = data[3], data[5]
    if version not in (3, 4):
        raise ValueError(f"ID3v2.{version} tags are not supported")
    if flags:
        raise ValueError("this tag uses unsynchronisation, an extended header or a footer, which is not supported")
    end = 10 + unsyncsafe(data[6:10])
    if end > len(data):
        raise ValueError("the tag says it is longer than the file")
    frames, i = [], 10
    while i + 10 <= end and data[i] != 0:
        raw = data[i + 4:i + 8]
        size = unsyncsafe(raw) if version == 4 else struct.unpack(">I", raw)[0]
        if i + 10 + size > end:
            raise ValueError("a frame in the tag is damaged")
        frames.append((data[i:i + 4], data[i + 8:i + 10], data[i + 10:i + 10 + size]))
        i += 10 + size
    return version, frames, data[end:]


def duration_ms(audio):
    """Length from the MPEG frame headers. Raises if this does not look like a Layer III stream."""
    if audio[-128:-125] == b"TAG":
        audio = audio[:-128]
    i, seconds, count = 0, 0.0, 0
    while i + 4 <= len(audio):
        b1, b2 = audio[i + 1], audio[i + 2]
        version, layer = (b1 >> 3) & 3, (b1 >> 1) & 3
        bitrate, sample = b2 >> 4, (b2 >> 2) & 3
        if audio[i] != 0xFF or b1 & 0xE0 != 0xE0 or version == 1 or layer != 1 or bitrate in (0, 15) or sample == 3:
            i += 1  # not a frame header: look for the next one
            continue
        rate = RATES[version][sample]
        samples = 1152 if version == 3 else 576
        length = samples // 8 * BITRATES[3 if version == 3 else 2][bitrate] * 1000 // rate + ((b2 >> 1) & 1)
        # a Xing or Info frame describes the file and plays no sound
        if not (count == 0 and any(t in audio[i:i + 64] for t in (b"Xing", b"Info"))):
            seconds += samples / rate
        count += 1
        i += length
    if count < 3:
        raise ValueError("no MP3 audio found")
    return round(seconds * 1000)


def load_chapters(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    items = data.get("chapters") if isinstance(data, dict) else data
    if not items:
        raise ValueError("no chapters in the file")
    out = []
    for c in items:
        title = str(c.get("title", "")).strip()
        if not title or float(c["startTime"]) < 0:
            raise ValueError("every chapter needs a title and a startTime of 0 or more")
        out.append((round(float(c["startTime"]) * 1000), title))
    out.sort()
    if len({s for s, _ in out}) != len(out):
        raise ValueError("two chapters start at the same time")
    if len(out) > 255:
        raise ValueError("255 chapters at most")
    return out


def frame(version, fid, body, flags=b"\0\0"):
    return fid + (syncsafe(len(body)) if version == 4 else struct.pack(">I", len(body))) + flags + body


def text_frame(version, text):
    body = b"\x03" + text.encode() if version == 4 else b"\x01" + text.encode("utf-16")
    return frame(version, b"TIT2", body)


def build(data, chapters):
    """The new file bytes."""
    version, frames, audio = split(data)
    length = duration_ms(audio)
    if chapters[-1][0] >= length:
        raise ValueError(f"the last chapter starts after the audio ends ({length / 1000:.1f}s)")
    body = b"".join(frame(version, fid, b, flags) for fid, flags, b in frames if fid not in (b"CHAP", b"CTOC"))
    ids = []
    for n, (start, title) in enumerate(chapters):
        end = chapters[n + 1][0] if n + 1 < len(chapters) else length
        ids.append(f"chp{n}".encode() + b"\0")
        body += frame(version, b"CHAP",
                      ids[-1] + struct.pack(">IIII", start, end, NO_OFFSET, NO_OFFSET) + text_frame(version, title))
    body += frame(version, b"CTOC", b"toc\0\x03" + bytes([len(ids)]) + b"".join(ids) + text_frame(version, "Chapters"))
    return b"ID3" + bytes([version, 0, 0]) + syncsafe(len(body)) + body + audio


def read_chapters(data):
    """[(start ms, end ms, title)] in time order."""
    version, frames, _ = split(data)
    out = []
    for fid, _, body in frames:
        if fid != b"CHAP":
            continue
        rest = body[body.index(b"\0") + 1:]
        start, end = struct.unpack(">II", rest[:8])
        sub, title = rest[16:], ""
        while len(sub) >= 10:
            raw = sub[4:8]
            size = unsyncsafe(raw) if version == 4 else struct.unpack(">I", raw)[0]
            if sub[:4] == b"TIT2" and size:
                enc = ("latin-1", "utf-16", "utf-16-be", "utf-8")[sub[10]]
                title = sub[11:10 + size].decode(enc).rstrip("\0")
            sub = sub[10 + size:]
        out.append((start, end, title))
    return sorted(out)


def write(mp3_path, chapters, out=None):
    """Rewrite the tag in place, through a temporary file so a failure leaves the original."""
    with open(mp3_path, "rb") as f:
        data = f.read()
    new = build(data, chapters)
    if split(new)[2] != split(data)[2]:
        raise ValueError("the audio would change; nothing written")
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(os.path.abspath(mp3_path)), suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(new)
        shutil.copymode(mp3_path, tmp)
        if out:
            os.link(tmp, out)
        else:
            os.replace(tmp, mp3_path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("cmd", choices=["write", "show"])
    ap.add_argument("mp3")
    ap.add_argument("--out", help="new MP3 file, leave input untouched")
    ap.add_argument("chapters", nargs="?")
    a = ap.parse_args(argv)
    if (a.cmd == "write") != bool(a.chapters):
        ap.error("write needs a chapters file; show takes only the MP3")
    try:
        if a.cmd == "write":
            chapters = load_chapters(a.chapters)
            write(a.mp3, chapters, a.out)
            print(f"{a.out or a.mp3}: {len(chapters)} chapters written, audio unchanged")
        else:
            with open(a.mp3, "rb") as f:
                found = read_chapters(f.read())
            for start, end, title in found:
                print(f"{start / 1000:8.2f} {end / 1000:8.2f}  {title}")
            if not found:
                print("no chapters")
        return 0
    except (OSError, ValueError, KeyError, TypeError, IndexError, struct.error) as e:
        print(e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
