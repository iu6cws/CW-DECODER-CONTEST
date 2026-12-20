"""Confronta modello originale e riallenato: scenario II9P v2, contest casuali, CW pulito (regressione)."""
import os, sys, json, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cwbench as B, train_data as D

HERE = os.path.dirname(os.path.abspath(__file__))
ORIG = os.path.join(HERE, '..', 'web', 'public', 'models', 'en', '39578E22-27CE-4AFB-989F-450345767A53')
NEW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'web', 'public', 'models', 'en_contest', 'model_en_contest.onnx')
models = {'originale': B.Model(ORIG), 'riallenato': B.Model(NEW)}


def scenario(path_wav, path_json, width):
    audio = B.load_audio(path_wav)
    evs = [e for e in json.load(open(path_json)) if not e.get('qrm')]
    ov = lambda e: any(o is not e and o['start'] < e['end'] and e['start'] < o['end'] for o in evs)
    out = {}
    for k, m in models.items():
        rows = {True: [], False: []}
        for e in evs:
            a = int(max(0, e['start'] - .15) * B.SR); b = int((e['end'] + .25) * B.SR)
            h = m.decode(B.shifted_spec(audio[a:b], e['freq'], width))
            rows[ov(e)].append((e, h, B.cer(e['text'], h)))
        out[k] = rows
    return out


def fmt(rows):
    ex = sum(1 for *_, c in rows if c == 0)
    err = sum(B.lev(B.norm_text(e['text']), B.norm_text(h)) for e, h, _ in rows)
    ln = sum(len(B.norm_text(e['text'])) for e, _, _ in rows)
    return f"esatte {ex:3d}/{len(rows):3d}  parole {B.token_hits(rows)*100:5.1f}%  CER {err/max(1,ln)*100:5.1f}%"


if __name__ == '__main__':
    # Uso: python3 compare.py [modello.onnx] [cartella_wav_di_prova]
    files = [(os.path.join(HERE, 'audio', 'contest_II9P_v2.wav'), os.path.join(HERE, 'audio', 'contest_II9P_v2.json'))]
    files += [(w, w[:-4] + '.json') for w in sorted(glob.glob(sys.argv[2] + '/*.wav'))] if len(sys.argv) > 2 else []
    for width in (50, 150):
        agg = {k: {True: [], False: []} for k in models}
        for i, (w, j) in enumerate(files):
            r = scenario(w, j, width)
            for k in models:
                for o in (True, False): agg[k][o] += r[k][o]
            if i == 0:
                for k in models:
                    print(f"II9P  filtro {width:3d} | {k:10s} singole {fmt(r[k][False])} | pile-up {fmt(r[k][True])}")
        if len(files) > 1:
            for k in models:
                print(f"{len(files)-1:d} contest casuali+II9P filtro {width:3d} | {k:10s} singole {fmt(agg[k][False])} | pile-up {fmt(agg[k][True])}")
    # Regressione: CW pulito, senza flutter/chirp, forte, velocità 15-40
    rng = np.random.default_rng(4242)
    res = {k: [0, 0, 0] for k in models}
    for _ in range(200):
        orig_station = D.station
        D.station = lambda r, f, strong=None: dict(orig_station(r, f, True), flutter=False, chirp=False, drift=0.0,
                                                     qsb_depth=float(r.uniform(0, 0.3)))
        s, l, txt = D.make_clip(rng)
        D.station = orig_station
        for k, m in models.items():
            e = B.lev(B.norm_text(txt), B.norm_text(m.decode(s)))
            res[k][0] += e; res[k][1] += max(1, len(txt)); res[k][2] += e == 0
    for k, (e, n, ex) in res.items():
        print(f"CW pulito (regressione) | {k:10s} CER {e/n*100:5.2f}%  esatte {ex}/200")
