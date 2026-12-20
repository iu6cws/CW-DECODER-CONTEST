"""Banco di prova offline per CW DECODER (DeepCW).

Replica in Python la pipeline dell'app (web/src/utils/spectrogramUtils.ts +
textDecoder.ts): audio a 9600 Hz, STFT Hann 768/144 centrata, banda 400-1200 Hz
(65 bin), spostamento del segnale a 800 Hz con larghezza filtro, normalizzazione
noise_q90_log1p, modello ONNX, decodifica CTC greedy.

Uso:
    python3 cwbench.py audio.wav eventi.json --model model.onnx [--width 150]
eventi.json: lista di {"text","start","freq","wpm","qrm"}.
"""
import argparse, json, math, sys
import numpy as np
import onnxruntime as ort
from scipy.io import wavfile
from scipy.signal import resample_poly

SR = 9600
FFT, HOP = 768, 144
BINRES = SR / FFT
START_BIN = math.ceil(400 / BINRES)
END_BIN = math.floor(1200 / BINRES) + 1
NB = END_BIN - START_BIN
CENTER_IDX = round((START_BIN + END_BIN - 1) / 2) - START_BIN
VOCAB = list(",./0123456789?ABCDEFGHIJKLMNOPQRSTUVWXYZ ")
BLANK = 41
WIN = 0.5 * (1 - np.cos(2 * np.pi * np.arange(FFT) / FFT))
MORSE = {'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.', 'G': '--.', 'H': '....',
         'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..', 'M': '--', 'N': '-.', 'O': '---', 'P': '.--.',
         'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
         'Y': '-.--', 'Z': '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
         '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', '/': '-..-.', '?': '..--..'}


def load_audio(path):
    sr, x = wavfile.read(path)
    x = x.astype(np.float32)
    if x.ndim > 1:
        x = x.mean(axis=1)
    x /= 32768.0
    if sr != SR:
        g = math.gcd(sr, SR)
        x = resample_poly(x, SR // g, sr // g).astype(np.float32)
    return x


def mag_stft(audio):
    pad = FFT // 2
    if len(audio) <= pad + 1:
        return None
    p = np.concatenate([audio[1:pad + 1][::-1], audio, audio[-pad - 1:-1][::-1]])
    n = (len(p) - FFT) // HOP + 1
    idx = np.arange(FFT)[None, :] + HOP * np.arange(n)[:, None]
    return np.abs(np.fft.rfft(p[idx] * WIN, axis=1)).astype(np.float32)


def normalize(spec, src):
    s = np.sort(src.ravel())
    if s.size == 0:
        return spec
    ray = math.sqrt(-2 * math.log(1 - 0.9))
    noise = max(s[int(0.9 * (s.size - 1))] / ray, s[-1] * 1e-3, 1e-5)
    return np.log1p(spec / noise).astype(np.float32)


def shifted_spec(audio, freq, width):
    m = mag_stft(audio)
    if m is None:
        return None
    tb = round(freq / BINRES)
    hw = math.ceil(width / 2 / BINRES)
    out = np.zeros((m.shape[0], NB), np.float32)
    for d in range(-hw, hw + 1):
        s, dst = tb + d, CENTER_IDX + d
        if 0 <= s < m.shape[1] and 0 <= dst < NB:
            out[:, dst] = m[:, s]
    lo, hi = max(0, CENTER_IDX - hw), min(NB, CENTER_IDX + hw + 1)
    return normalize(out, out[:, lo:hi])


def full_spec(audio):
    m = mag_stft(audio)
    if m is None:
        return None
    out = m[:, START_BIN:END_BIN].copy()
    return normalize(out, out)


def ctc(logp):
    ids = logp.argmax(-1)
    res, prev = [], None
    for i in ids:
        if i == BLANK:
            prev = None
            continue
        if i == prev:
            continue
        prev = i
        res.append(VOCAB[i])
    return "".join(res)


class Model:
    def __init__(self, path):
        self.s = ort.InferenceSession(path)
        self.i = self.s.get_inputs()[0].name

    def decode(self, spec):
        out = self.s.run(None, {self.i: spec[None, None]})[0][0]
        return ctc(out)


def norm_text(t):
    return " ".join(t.upper().split())


def lev(a, b):
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def cer(ref, hyp):
    r, h = norm_text(ref), norm_text(hyp)
    return lev(r, h) / max(1, len(r))


def text_duration(text, wpm, weight=1.0):
    dit = 1.2 / wpm
    units = 0.0
    for ch in text.upper():
        if ch == ' ':
            units += 4
            continue
        code = MORSE.get(ch)
        if not code:
            continue
        for s in code:
            units += (1 if s == '.' else 3) * weight + 1
        units += 2
    return units * dit


def bench(audio, events, model, width, pad_before=0.4, pad_after=0.6, verbose=True):
    rows = []
    for ev in events:
        if ev.get("qrm"):
            continue
        end = ev.get("end") or ev["start"] + text_duration(ev["text"], ev["wpm"], ev.get("weight", 1.0))
        a = int(max(0, ev["start"] - pad_before) * SR)
        b = int(min(len(audio) / SR, end + pad_after) * SR)
        spec = shifted_spec(audio[a:b], ev["freq"], width)
        hyp = model.decode(spec) if spec is not None else ""
        c = cer(ev["text"], hyp)
        rows.append((ev, hyp, c))
        if verbose:
            mark = "OK " if c == 0 else ("~  " if c < 0.25 else "XX ")
            print(f"{mark}{ev['start']:6.1f}s {ev['freq']:4d}Hz {ev['wpm']:2d}wpm  "
                  f"REF: {ev['text']:<28} DEC: {norm_text(hyp):<30} CER {c*100:5.1f}%")
    tot_err = sum(lev(norm_text(e['text']), norm_text(h)) for e, h, _ in rows)
    tot_len = sum(len(norm_text(e['text'])) for e, _, _ in rows)
    exact = sum(1 for *_, c in rows if c == 0)
    return tot_err / max(1, tot_len), exact, len(rows), rows


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("wav")
    ap.add_argument("events")
    ap.add_argument("--model", required=True)
    ap.add_argument("--width", type=float, default=150)
    ap.add_argument("-q", action="store_true")
    a = ap.parse_args()
    audio = load_audio(a.wav)
    events = json.load(open(a.events))
    c, ex, n, _ = bench(audio, events, Model(a.model), a.width, verbose=not a.q)
    print(f"\nCER totale {c*100:.2f}%  |  trasmissioni esatte {ex}/{n}  |  filtro {a.width:.0f} Hz")


def token_hits(rows):
    """Quote di parole (nominativi, rapporti) copiate esattamente, ignorando i frammenti ai bordi."""
    ok = tot = 0
    for ev, hyp, _ in rows:
        h = norm_text(hyp).split()
        for tok in norm_text(ev["text"]).split():
            tot += 1
            ok += tok in h
    return ok / max(1, tot)
