"""Clip di allenamento per DeepCW: spettrogramma (come l'app) + testo esatto."""
import math, random
import numpy as np
from scipy.signal import resample_poly
import simulatore_contest_v2 as S
import cwbench as B

VOC = {c: i for i, c in enumerate(B.VOCAB)}
LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
WORDS = ("CQ DE TEST TU R RR 5NN 599 579 559 UR RST NAME QTH WX RIG ANT HR ES FB OM GM GE GA TNX FER QSO "
         "73 88 PSE AGN QRZ QRL QRM QRN QSB QSY QRS QRP BK K KN SK AR BT NR ? CFM UP DOWN DWN SRI HW CPY "
         "SOLID WKD BEST CUL GL DX ZONE TEMP SUNNY RAIN CLOUDY KW WATTS DIPOLE YAGI VERTICAL BAND HAPPY").split()


def call(rng):
    return S.rand_call(rng)[0]


def rand_text(rng):
    r = rng.random()
    c = call(rng)
    z = int(rng.integers(1, 41))
    if r < 0.18:
        return c
    if r < 0.30:
        return f"{c} {c}"
    if r < 0.48:
        return f"{rng.choice(['TU ', 'R ', '', 'CFM ', 'TU '])}5NN {rng.choice([z, int(rng.integers(1, 2000))])}"
    if r < 0.60:
        return f"{rng.choice(['TU ', ''])}{c} 5NN {z}"
    if r < 0.66:
        return f"CQ TEST {c} {c} TEST"
    if r < 0.71:
        return f"DE {c} {c} 5NN {z}"
    if r < 0.75:
        return (c[-3:] if rng.random() < .5 else c[:3]) + '?'
    if r < 0.82:
        return ' '.join(''.join(rng.choice(list(LETTERS + '0123456789'), int(rng.integers(1, 6))))
                        for _ in range(int(rng.integers(1, 4))))
    return ' '.join(rng.choice(WORDS + [c]) for _ in range(int(rng.integers(2, 7))))


def station(rng, freq, strong=None):
    weak = (rng.random() < 0.3) if strong is None else not strong
    st = dict(freq=float(freq), wpm=int(rng.integers(16, 46)),
              amp=float(rng.uniform(0.10, 0.18) if weak else rng.uniform(0.2, 0.45)),
              qsb_rate=float(rng.uniform(0.03, 0.35)),
              qsb_depth=float(rng.uniform(0.6, 0.85) if weak else rng.uniform(0.0, 0.6)),
              flutter=bool(rng.random() < 0.4), drift=float(rng.uniform(-10, 10) if rng.random() < 0.3 else 0),
              chirp=bool(rng.random() < 0.15), jitter=float(rng.uniform(0.01, 0.09)),
              weight=float(rng.uniform(0.85, 1.2)))
    return st


def render_flutter(ev, py_rng, n, rng):
    """Come S.render ma con flutter a frequenza/profondità casuale (per non imparare un solo schema)."""
    i0, sig, dur = S.render(dict(ev, flutter=False), py_rng, n)
    if ev.get('flutter'):
        t = (i0 + np.arange(len(sig))) / S.SR
        f1, f2, d = rng.uniform(5, 25), rng.uniform(2, 9), rng.uniform(0.3, 0.5)
        sig = sig * ((1 - d) + d * np.sin(2 * np.pi * f1 * t + rng.uniform(0, 6.3)) * np.cos(2 * np.pi * f2 * t))
    return i0, sig, dur


def make_clip(rng, width=None):
    """Restituisce (spettrogramma [T,65], etichetta [lista indici], testo)."""
    tf = float(rng.uniform(450, 1100))
    tgt = station(rng, tf)
    text = rand_text(rng) if rng.random() > 0.04 else ''
    ev = dict(tgt, text=text or 'E', start=0.0)
    _, dur = S.keying(ev['text'], ev['wpm'], ev['weight'], 0.0, random.Random(0))
    pre, post = float(rng.uniform(0.1, 1.5)), float(rng.uniform(0.15, 1.5))
    L = pre + dur + post
    ev['start'] = pre
    n = int(L * S.SR)
    events = [ev] if text else []
    if width is None:
        width = float(rng.choice([37.5, 50, 50, 75, 100, 150, 150, 250]))
    full = rng.random() < 0.08              # app senza AFC: tutta la banda 400-1200 Hz
    guard = 600 if full else width / 2 + 35
    for _ in range(int(rng.integers(0, 4))):  # stazioni vicine, fuori dal filtro
        df = float(rng.uniform(guard, guard + 350)) * rng.choice([-1, 1])
        if not (250 < tf + df < 1400) or full:
            continue
        o = station(rng, tf + df)
        o.update(text=rand_text(rng) or 'TEST', start=float(rng.uniform(-3, L)))
        if o['start'] < 0:
            o['text'] = o['text'][:int(len(o['text']) * rng.uniform(0.3, 1))] or 'E'; o['start'] = 0.0
        events.append(o)
    mix = S.band_noise(n, rng, float(rng.uniform(0.05, 0.22)), float(rng.uniform(0.2, 3.5)))
    py_rng = random.Random(int(rng.integers(1 << 30)))
    for e in events:
        i0, sig, _ = render_flutter(e, py_rng, n, rng)
        mix[i0:i0 + len(sig)] += sig[: max(0, n - i0)]
    y = S.rx_filter(mix, float(rng.uniform(650, 800)), float(rng.uniform(350, 2400)))
    y = np.tanh(y / (np.abs(y).max() or 1) * rng.uniform(1.0, 2.5))
    y = (y * rng.uniform(0.2, 1.0)).astype(np.float32)
    audio = resample_poly(y, 3, 5).astype(np.float32)   # 16000 -> 9600 Hz
    if full:
        spec = B.full_spec(audio)
    else:
        spec = B.shifted_spec(audio, tf + float(rng.uniform(-8, 8)), width)  # errore AFC
    label = [VOC[c] for c in ' '.join(text.split())]
    return spec, label, text
