# CW DECODER – allenamento e misura del decoder (IU6CWS, v1.5.0)

## Cosa c'è qui

| File | A cosa serve |
|---|---|
| `simulatore_contest_v2.py` | Simulatore contest CW corretto: audio WAV + trascrizione esatta (JSON) + log |
| `eventi_originali_v1.py` | Lo scenario II9P del simulatore originale (stazioni, toni, WPM, disturbi) |
| `cwbench.py` | Misura il decoder su un WAV con la sua trascrizione (stessa pipeline dell'app) |
| `compare.py` | Confronta modello originale e riallenato (scenario, contest casuali, CW pulito) |
| `train_data.py` | Genera le clip di allenamento (spettrogramma + testo) |
| `train.py` | Fine-tuning del modello inglese, salva un ONNX compatibile con l'app |
| `onnx_fold_qdq.py`, `onnx_to_torch.py`, `torch_model.py` | Conversione ONNX ⇄ PyTorch |
| `audio/contest_II9P_v2.*` | Lo scenario II9P ritemporizzato: WAV 16 kHz (319 s), verità JSON, log |
| `registro_allenamento.txt` | Registro dei 3000 passi di allenamento |

## Perché il simulatore originale non andava bene per allenare

1. **Tempi sbagliati.** Le partenze erano calcolate come se il CW andasse circa il doppio
   più veloce. Esempio: "DL6FBL 5NN 15" a 36 WPM dura 4,7 s (7,3 → 12,0 s), ma la risposta
   di DL6FBL partiva a 9,6 s. Risultato: 221 sovrapposizioni sulla stessa frequenza, run e
   risposta insieme. Lo stesso traffico con i tempi reali dura 319 s, non 180.
2. **Filtro del ricevitore inesistente.** La formula RBJ usata vuole la banda in ottave:
   `bw=450` diventava 450 ottave e il filtro lasciava passare tutto.

La v2 calcola la durata reale di ogni trasmissione e fa partire ogni turno dopo la fine
del precedente (+0,2–0,45 s). I chiamanti di un pile-up restano sovrapposti tra loro,
come in aria. Il filtro usa la larghezza in Hz.

## Risultati (audio mai usato in allenamento)

Scenario II9P + 4 contest casuali, filtro 50 Hz:

| | Trasmissioni singole esatte | Parole giuste | Errore caratteri | Pile-up esatte |
|---|---|---|---|---|
| Originale DeepCW | 283/334 | 92,8% | 4,6% | 73/174 |
| Contest (riallenato) | 293/334 | 94,4% | 3,2% | 75/174 |

CW pulito, segnali forti (controllo regressione): originale 195/200, riallenato 195/200.

Larghezza banda (scenario II9P, modello originale): 50 Hz → 79/117 trasmissioni esatte,
150 Hz → 68/117. Il guadagno viene dai pile-up. A 50 Hz regge un errore AFC fino a ~15 Hz.

**Limite:** tutto è misurato su audio simulato. Il modello "Contest" va provato in aria:
in Impostazioni > Modello decoder si passa da uno all'altro in un clic.

## Usarli sul Mac

```bash
cd training
python3 -m pip install numpy scipy onnxruntime onnx torch onnx2torch
# nuovo audio di prova
python3 simulatore_contest_v2.py --scenario --out audio
python3 simulatore_contest_v2.py --random 10 --seed 5 --out prova
# misura
python3 cwbench.py audio/contest_II9P_v2.wav audio/contest_II9P_v2.json \
    --model ../web/public/models/en/39578E22-27CE-4AFB-989F-450345767A53 --width 50
python3 compare.py ../web/public/models/en_contest/model_en_contest.onnx prova
```

Per misurare una **tua registrazione reale** basta un JSON con
`[{"text": "...", "start": s, "end": s, "freq": Hz, "wpm": n}]` per ogni trasmissione.
È la prova più utile da fare.

### Riallenare

```bash
mkdir lavoro
python3 onnx_fold_qdq.py ../web/public/models/en/39578E22-27CE-4AFB-989F-450345767A53 lavoro/en_float.onnx
python3 -c "import sys; sys.path.insert(0,'.'); import torch; from onnx_to_torch import convert; torch.save(convert('lavoro/en_float.onnx'), 'lavoro/en_torch.pt')"
CW_TRAIN_DIR=lavoro python3 train.py 3000      # ~70 min su CPU; salva lavoro/en_finetuned.onnx
```

Poi copia `lavoro/en_finetuned.onnx` in `web/public/models/en_contest/model_en_contest.onnx`
e ricompila (vedi `BUILD.md`). Per allenare su altri disturbi, modifica `station()` e
`make_clip()` in `train_data.py`.
