#!/usr/bin/env python3
"""Simulatore contest CW v2 (IU6CWS) - audio + trascrizione esatta per CW DECODER.

Correzioni rispetto alla v1:
  * i tempi di partenza vengono calcolati dalla durata reale del Morse: ogni turno
    parte dopo la fine del precedente (+ pausa di reazione). Nella v1 le
    trasmissioni duravano circa il doppio dello spazio previsto e si
    sovrapponevano sulla stessa frequenza (run e risposta insieme);
  * il filtro del ricevitore usa davvero una larghezza in Hz (nella v1 la formula
    RBJ riceveva 450 "ottave" e lasciava passare tutto);
  * generazione vettorializzata con numpy (secondi invece di minuti);
  * scrive anche un file JSON con testo, inizio, fine, tono e WPM di ogni
    trasmissione, da usare come "verità" per misurare il decoder.

I chiamanti di un pile-up restano volutamente sovrapposti tra loro, come in aria.

Uso:
  python3 simulatore_contest_v2.py --scenario   # lo scenario II9P originale, ritemporizzato
  python3 simulatore_contest_v2.py --random 20 --seed 1 --out dataset/
"""
import argparse, json, math, os, random
import numpy as np
import wave

SR = 16000
MORSE = {'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.', 'G': '--.', 'H': '....',
         'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..', 'M': '--', 'N': '-.', 'O': '---', 'P': '.--.',
         'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
         'Y': '-.--', 'Z': '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
         '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', '/': '-..-.', '?': '..--..',
         '=': '-...-', '+': '.-.-.', '-': '-....-', ',': '--..--', '.': '.-.-.-'}


# ---------------------------------------------------------------- segnale CW
def keying(text, wpm, weight, jitter, rng):
    """Lista (inizio, durata) degli elementi, relativi a 0, e durata totale."""
    dit = 1.2 / wpm
    j = lambda: rng.uniform(1 - jitter, 1 + jitter)
    t, elems = 0.0, []
    for ch in text.upper():
        if ch == ' ':
            t += dit * 4 * j()
            continue
        code = MORSE.get(ch)
        if not code:
            continue
        for s in code:
            d = (dit if s == '.' else 3 * dit) * weight * j()
            elems.append((t, d))
            t += d + dit * j()
        t += dit * 2 * j()
    end = elems[-1][0] + elems[-1][1] if elems else 0.0
    return elems, end


def render(ev, rng, total_samples):
    """Genera il segnale di un evento e lo restituisce come (indice0, campioni)."""
    elems, dur = keying(ev['text'], ev['wpm'], ev.get('weight', 1.0), ev.get('jitter', 0.02), rng)
    n = int((dur + 0.05) * SR)
    t_rel = np.arange(n) / SR
    t_abs = ev['start'] + t_rel
    env = np.zeros(n, np.float32)
    chirp_off = np.full(n, 1e9, np.float32)  # tempo dall'inizio dell'elemento
    rf = 0.0045
    for (s, d) in elems:
        a, b = int(s * SR), min(n, int((s + d) * SR))
        loc = np.arange(b - a) / SR
        e = np.ones(b - a, np.float32)
        r = loc < rf
        e[r] = 0.5 * (1 - np.cos(np.pi * loc[r] / rf))
        f = loc > d - rf
        e[f] = 0.5 * (1 - np.cos(np.pi * np.clip(d - loc[f], 0, None) / rf))
        env[a:b] = e
        chirp_off[a:b] = loc
    fading = np.ones(n, np.float32)
    if ev.get('qsb_rate', 0) > 0 and ev.get('qsb_depth', 0) > 0:
        fading -= ev['qsb_depth'] * 0.5 * (1 + np.sin(2 * np.pi * ev['qsb_rate'] * t_abs + rng.uniform(0, 2 * np.pi)))
    if ev.get('flutter'):
        fp = rng.uniform(0, 2 * np.pi)
        fading *= 0.55 + 0.45 * np.sin(2 * np.pi * 14.5 * t_abs + fp) * np.cos(2 * np.pi * 6.2 * t_abs)
    inst = ev['freq'] + ev.get('drift', 0.0) * (t_rel / 30.0)
    if ev.get('chirp'):
        inst = inst + np.where(chirp_off < 0.015, 28.0 * np.exp(-chirp_off / 0.005), 0.0)
    phase = rng.uniform(0, 2 * np.pi) + np.cumsum(2 * np.pi * inst / SR)
    sig = ev['amp'] * env * fading * np.sin(phase)
    i0 = int(ev['start'] * SR)
    sig = sig[: max(0, total_samples - i0)]
    return i0, sig.astype(np.float32), dur


def band_noise(n, rng, level=0.14, qrn_rate=1.8):
    w = rng.standard_normal(n).astype(np.float32)
    from scipy.signal import lfilter
    p = (lfilter([0.0990460], [1, -0.99765], w) + lfilter([0.2965164], [1, -0.96300], w)
         + lfilter([1.0526913], [1, -0.57000], w))
    x = level * (w * 0.45 + p * 0.22)
    t = 0.4
    while t < n / SR - 0.5:
        i = int(t * SR)
        L = int(rng.integers(80, 950))
        L = min(L, n - i)
        k = np.arange(L)
        x[i:i + L] += rng.uniform(0.25, 0.95) * np.exp(-k / (L * 0.35)) * rng.uniform(-1, 1, L)
        t += rng.exponential(1 / qrn_rate)
    return x.astype(np.float32)


def rx_filter(x, f0=700.0, bw=450.0):
    """Passa-banda del ricevitore, larghezza in Hz (Q = f0/bw), 2 passaggi."""
    from scipy.signal import lfilter
    w0 = 2 * np.pi * f0 / SR
    alpha = np.sin(w0) / (2 * (f0 / bw))
    b = np.array([alpha, 0, -alpha]) / (1 + alpha)
    a = np.array([1, -2 * np.cos(w0) / (1 + alpha), (1 - alpha) / (1 + alpha)])
    return lfilter(b, a, lfilter(b, a, x))


def mix_and_write(events, path_wav, rng, tail=1.0, noise_level=0.14, qrn_rate=1.8, f0=700.0, bw=450.0):
    for ev in events:  # durata reale
        ev['end'] = ev['start'] + keying(ev['text'], ev['wpm'], ev.get('weight', 1.0), 0.0, random.Random(0))[1]
    total = max(e['end'] for e in events) + tail
    n = int(total * SR)
    mix = band_noise(n, rng, noise_level, qrn_rate)
    py_rng = random.Random(int(rng.integers(1 << 30)))
    for ev in events:
        i0, sig, dur = render(ev, py_rng, n)
        mix[i0:i0 + len(sig)] += sig
        ev['end'] = round(ev['start'] + dur, 3)
    y = rx_filter(mix, f0, bw)
    y = np.tanh(y / (np.abs(y).max() or 1) * 1.45) / np.tanh(1.45)
    pcm = np.clip(y * 30000, -32767, 32767).astype('<i2')
    with wave.open(path_wav, 'wb') as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    return total


# ---------------------------------------------------------------- scenario
def ev(text, freq, wpm, amp, qsb_rate=0.08, qsb_depth=0.35, flutter=False, drift=0.0, chirp=False,
       jitter=0.02, weight=1.0, who='', qrm=False):
    return dict(text=text, freq=freq, wpm=wpm, amp=amp, qsb_rate=qsb_rate, qsb_depth=qsb_depth,
                flutter=flutter, drift=drift, chirp=chirp, jitter=jitter, weight=weight, who=who, qrm=qrm)


def schedule(turns, rng, gap=(0.18, 0.45)):
    """turns: lista di liste di (offset_s, evento). Ogni turno parte dopo la fine del precedente."""
    t, out = 0.5, []
    for turn in turns:
        end = t
        for off, e in turn:
            e = dict(e); e['start'] = round(t + off, 3)
            d = keying(e['text'], e['wpm'], e['weight'], 0.0, random.Random(0))[1]
            end = max(end, e['start'] + d)
            out.append(e)
        t = end + rng.uniform(*gap)
    return out, t


def original_scenario_turns():
    """Lo scenario II9P del file originale, nello stesso ordine e con gli stessi parametri."""
    import ast
    here = os.path.dirname(os.path.abspath(__file__))
    src = open(os.path.join(here, 'eventi_originali_v1.py')).read()
    raw = ast.literal_eval(src)
    run, qrm = [], []
    for r in raw:
        text, start, freq, wpm, amp, qr, qd, fl, dr, ch, ji, we = r
        e = ev(text, freq, wpm, amp, qr, qd, fl, dr, ch, ji, we)
        if freq < 600 or freq > 820 or text in ("QRL? QRL?", "UP UP UP", "LID LID"):
            e['qrm'] = True; qrm.append((start, e))
        else:
            run.append((start, e))
    run.sort(key=lambda x: x[0])
    turns, cur, t0 = [], [], None
    for start, e in run:
        if cur and start - cur[-1][2] < 0.6:      # stesso turno (pile-up / fuori turno)
            cur.append((start - t0, e, start))
        else:
            if cur: turns.append([(o, x) for o, x, _ in cur])
            cur, t0 = [(0.0, e, start)], start
    turns.append([(o, x) for o, x, _ in cur])
    return turns, qrm


def place_qrm(qrm, orig_len, new_len):
    out = []
    for start, e in qrm:
        e = dict(e); e['start'] = round(start * new_len / orig_len, 3); out.append(e)
    return out


# ---------------------------------------------------------------- contest casuali
PREFIX = ['K', 'W', 'N', 'AA', 'KB', 'VE', 'DL', 'DK', 'F', 'G', 'M', 'ON', 'PA', 'OH', 'SM', 'LA', 'OZ', 'SP',
          'OK', 'OM', 'HA', 'YO', 'LZ', 'S5', '9A', 'UA', 'RA', 'UR', 'EA', 'CT', 'I', 'IK', 'IZ', 'IU', 'JA', 'JH',
          'VK', 'ZL', 'PY', 'LU', 'CE', 'ZS', '4X', 'HS', 'YB', 'BY', 'VU', 'EI', 'YL', 'LY', 'ES', 'CR3', 'EA8',
          'ZF', 'KH6', 'VP2', '7X', 'CN', 'A6', 'UN']
ZONES = {'K': 5, 'W': 5, 'N': 5, 'AA': 4, 'KB': 3, 'VE': 4, 'JA': 25, 'JH': 25, 'VK': 30, 'ZL': 32, 'PY': 11,
         'LU': 13, 'CE': 12, 'ZS': 38, '4X': 20, 'HS': 26, 'YB': 28, 'BY': 24, 'VU': 22, 'UA': 16, 'RA': 16,
         'KH6': 31, 'ZF': 8, 'VP2': 8, '7X': 33, 'CN': 33, 'A6': 21, 'UN': 17, 'EA8': 33, 'CR3': 33}


def rand_call(rng):
    p = rng.choice(PREFIX)
    if not p[-1].isdigit():
        p += str(rng.integers(0, 10))
    suf = ''.join(rng.choice(list('ABCDEFGHIJKLMNOPQRSTUVWXYZ')) for _ in range(int(rng.integers(1, 4))))
    zone = next((z for k, z in ZONES.items() if p.startswith(k)), 14 + int(rng.integers(0, 3)))
    return p + suf, zone


def rand_station(rng, call, zone, f_lo=590, f_hi=820):
    weak = rng.random() < 0.25
    return dict(call=call, zone=zone, freq=int(rng.integers(f_lo, f_hi)), wpm=int(rng.integers(24, 42)),
                amp=float(rng.uniform(0.12, 0.17) if weak else rng.uniform(0.2, 0.32)),
                qsb_rate=float(rng.uniform(0.05, 0.2)), qsb_depth=float(rng.uniform(0.75, 0.85) if weak else rng.uniform(0.2, 0.65)),
                flutter=bool(rng.random() < 0.35), drift=float(rng.uniform(-9, 9) if rng.random() < 0.3 else 0),
                chirp=bool(rng.random() < 0.15), jitter=float(rng.uniform(0.02, 0.08)), weight=float(rng.uniform(0.94, 1.08)))


def random_contest(rng, waves=6):
    mycall, myzone = rand_call(rng)
    run = dict(call=mycall, freq=700, wpm=int(rng.integers(28, 40)), amp=0.42, qsb_rate=0.07, qsb_depth=0.3)
    sev = lambda st, text, who: ev(text, st['freq'], st['wpm'], st['amp'], st.get('qsb_rate', .08), st.get('qsb_depth', .3),
                                   st.get('flutter', False), st.get('drift', 0.0), st.get('chirp', False),
                                   st.get('jitter', .02), st.get('weight', 1.0), who=who)
    turns = [[(0.0, sev(run, f"CQ TEST {mycall} {mycall} TEST", mycall))]]
    for w in range(waves):
        callers = [rand_station(rng, *rand_call(rng)) for _ in range(int(rng.integers(3, 7)))]
        turns.append([(i * float(rng.uniform(0.08, 0.2)), sev(c, c['call'], c['call'])) for i, c in enumerate(callers)])
        order = list(rng.permutation(len(callers)))
        for k, ci in enumerate(order):
            c = callers[ci]
            if rng.random() < 0.18 and len(c['call']) > 3:   # nominativo parziale
                part = c['call'][-3:] if rng.random() < .5 else c['call'][:3]
                turns.append([(0.0, sev(run, part + '?', mycall))])
                turns.append([(0.0, sev(c, f"DE {c['call']} {c['call']} 5NN {c['zone']}", c['call']))])
                turns.append([(0.0, sev(run, f"{c['call']} TU 5NN {myzone}", mycall))])
                continue
            pre = 'TU ' if k > 0 and rng.random() < 0.6 else ''
            turns.append([(0.0, sev(run, f"{pre}{c['call']} 5NN {myzone}", mycall))])
            reply = rng.choice(['TU ', 'R ', '', 'CFM '])
            t = [(0.0, sev(c, f"{reply}5NN {c['zone']}", c['call']))]
            if rng.random() < 0.15 and k + 1 < len(order):   # chiamante fuori turno
                o = callers[order[k + 1]]
                t.append((float(rng.uniform(0.1, 0.6)), sev(o, o['call'], o['call'])))
            turns.append(t)
        turns.append([(0.0, sev(run, f"TU {mycall}", mycall))])
    events, end = schedule(turns, rng)
    # QRM su frequenze adiacenti e in frequenza
    t = 3.0
    while t < end - 3:
        call, _ = rand_call(rng)
        if rng.random() < 0.25:
            text, f = rng.choice(['QRL?', 'UP UP', 'LID', 'QSY']), int(rng.integers(690, 712))
        else:
            text, f = f"CQ TEST {call} {call} TEST", int(rng.choice([rng.integers(520, 560), rng.integers(850, 880)]))
        e = ev(text, f, int(rng.integers(26, 40)), float(rng.uniform(0.18, 0.33)), qrm=True, who=call); e['start'] = round(t, 3)
        events.append(e)
        t += float(rng.uniform(12, 30))
    return events


def write_log(events, path, title):
    with open(path, 'w') as f:
        f.write(f"{title}\n" + "=" * 80 + "\n")
        for e in sorted(events, key=lambda x: x['start']):
            tag = ' [QRM]' if e.get('qrm') else ''
            m, s = divmod(e['start'], 60)
            f.write(f"{int(m):02d}:{s:04.1f} - {e['end'] - e['start']:4.1f}s | {e['freq']:4d} Hz {e['wpm']:2d} WPM | {e['text']}{tag}\n")


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--scenario', action='store_true', help='scenario II9P originale ritemporizzato')
    ap.add_argument('--random', type=int, default=0, help='numero di contest casuali da generare')
    ap.add_argument('--seed', type=int, default=2026)
    ap.add_argument('--out', default='.')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rng = np.random.default_rng(a.seed)
    if a.scenario:
        turns, qrm = original_scenario_turns()
        events, end = schedule(turns, rng)
        events += place_qrm(qrm, 180.0, end)
        base = os.path.join(a.out, 'contest_II9P_v2')
        tot = mix_and_write(events, base + '.wav', rng)
        json.dump(events, open(base + '.json', 'w'), indent=1)
        write_log(events, base + '_log.txt', f"CQ WW CW simulato II9P - v2 tempi reali - {tot:.0f} s")
        print(f"{base}.wav  {tot:.1f} s  {len(events)} trasmissioni")
    for i in range(a.random):
        events = random_contest(rng)
        base = os.path.join(a.out, f'contest_{a.seed}_{i:03d}')
        tot = mix_and_write(events, base + '.wav', rng, noise_level=float(rng.uniform(0.08, 0.2)),
                            qrn_rate=float(rng.uniform(0.5, 3)))
        json.dump(events, open(base + '.json', 'w'), indent=1)
        write_log(events, base + '_log.txt', f"Contest casuale {a.seed}/{i} - {tot:.0f} s")
        print(f"{base}.wav  {tot:.1f} s  {len(events)} trasmissioni")
