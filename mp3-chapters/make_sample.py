"""Write sample.mp3: about 3 seconds of silent MP3 frames (MPEG-1 Layer III, 128 kbit/s, 44.1 kHz)."""
import os

SILENT_FRAME = b"\xff\xfb\x90\x64" + bytes(413)

if __name__ == "__main__":
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample.mp3"), "xb") as f:
        f.write(SILENT_FRAME * 115)
    print("sample.mp3")
