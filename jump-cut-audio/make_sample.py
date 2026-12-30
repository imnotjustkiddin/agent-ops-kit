"""Write sample.wav: three made-up "words" as plain tones, matching sample_words.json."""
import array
import math
import os

from jump_cut_audio import write_wav

HERE = os.path.dirname(os.path.abspath(__file__))
RATE = 8000
TONES = [(0.10, 0.50, 220), (0.70, 1.10, 330), (1.40, 1.80, 440)]

if __name__ == "__main__":
    samples = array.array("h", bytes(2 * RATE * 2))
    for start, end, hz in TONES:
        for k in range(round(start * RATE), round(end * RATE)):
            samples[k] = int(9000 * math.sin(2 * math.pi * hz * k / RATE))
    write_wav(os.path.join(HERE, "sample.wav"), samples, RATE, 1)
    print("sample.wav")
