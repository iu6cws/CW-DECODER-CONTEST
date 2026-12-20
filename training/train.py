"""Uso: python3 train.py [passi]   (variabile CW_TRAIN_DIR = cartella di lavoro)

Fine-tuning del modello DeepCW (en) su clip simulate. Salva il migliore come ONNX compatibile con l'app."""
import os, sys, time, json, copy, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, torch, torch.nn.functional as F
import train_data as D, cwbench as B
from torch_model import load_trainable, onnx_mapping, write_back

torch.set_num_threads(2)
STEPS = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
BATCH, LR, KL_W = 8, 2e-5, 0.3
# Cartella di lavoro: deve contenere en_float.onnx ed en_torch.pt (vedi LEGGIMI.md)
W = os.environ.get('CW_TRAIN_DIR', 'lavoro') + '/'

model = load_trainable(W + 'en_torch.pt'); model.train()
mp = onnx_mapping(model, W + 'en_float.onnx')
teacher = copy.deepcopy(model).eval()
for p in teacher.parameters(): p.requires_grad_(False)
opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=0.0)
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / 100) * (0.5 * (1 + math.cos(math.pi * s / STEPS))))

val_rng = np.random.default_rng(999)
VAL = [D.make_clip(val_rng) for _ in range(300)]


def decode_t(m, spec):
    with torch.no_grad():
        return B.ctc(m(torch.from_numpy(spec)[None, None]).numpy()[0])


def evaluate(m):
    m.eval(); err = ln = ex = 0
    for s, l, txt in VAL:
        e = B.lev(B.norm_text(txt), B.norm_text(decode_t(m, s))); err += e; ln += max(1, len(txt)); ex += e == 0
    m.train(); return err / ln, ex


def batch(rng):
    items = [D.make_clip(rng) for _ in range(BATCH)]
    T = max(s.shape[0] for s, _, _ in items)
    x = np.zeros((BATCH, 1, T, 65), np.float32)
    for i, (s, _, _) in enumerate(items): x[i, 0, :s.shape[0]] = s
    in_len = torch.tensor([((s.shape[0] - 1) // 2) + 1 for s, _, _ in items])
    tgt = torch.tensor([c for _, l, _ in items for c in l], dtype=torch.long)
    tgt_len = torch.tensor([len(l) for _, l, _ in items])
    return torch.from_numpy(x), in_len, tgt, tgt_len


log = open(W + 'train_log.txt', 'a')
def P(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); log.write(s + '\n'); log.flush()

cer0, ex0 = evaluate(model); best = cer0
P(f'inizio: val CER {cer0*100:.2f}%  esatte {ex0}/300')
rng = np.random.default_rng(int(time.time()))
t0 = time.time(); run = 0
for step in range(1, STEPS + 1):
    x, il, tg, tl = batch(rng)
    lp = model(x)                                   # (B,T,42) log-prob
    ctc = F.ctc_loss(lp.transpose(0, 1), tg, il, tl, blank=B.BLANK, zero_infinity=True)
    with torch.no_grad(): tp = teacher(x)
    mask = (torch.arange(lp.shape[1])[None] < il[:, None]).float()
    kl = ((tp.exp() * (tp - lp)).sum(-1) * mask).sum() / mask.sum()
    loss = ctc + KL_W * kl
    opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); opt.step(); sched.step()
    run = 0.98 * run + 0.02 * loss.item() if step > 1 else loss.item()
    if step % 50 == 0:
        P(f'step {step}  loss {run:.4f}  ctc {ctc.item():.4f}  kl {kl.item():.4f}  {(time.time()-t0)/step:.2f}s/step')
    if step % 500 == 0 or step == STEPS:
        c, ex = evaluate(model)
        P(f'== step {step}: val CER {c*100:.2f}%  esatte {ex}/300  (originale {cer0*100:.2f}% / {ex0})')
        if c < best:
            best = c; write_back(model, mp, W + 'en_float.onnx', W + 'en_finetuned.onnx'); P('   salvato en_finetuned.onnx')
P('fine')
