# Ricompilare

    cd web && npm install && npm run build          # app web (DeepCW + hook HamNoise)
    cd ../app && rm -rf web && cp -r ../web/dist web && npm install
    npx electron .                                   # prova
    npx @electron/packager . "CW DECODER CONTEST" --platform=darwin --arch=arm64 \
        --out=../out --icon=../icon/icon.icns --app-bundle-id=it.iu6cws.deepcw --extend-info=../icon/extend-info.plist
    codesign --force --deep -s - "../out/CW DECODER-darwin-arm64/CW DECODER.app"   # sul Mac

Modifiche rispetto a DeepCW originale: `web/src/hooks/useDenoisedStream.ts` (nuovo),
`web/src/Decoder.tsx` (controlli NR, instradamento), rimossi PWA/analytics/modello JA
(non presente nel repository). `web/public/denoise-*` vengono da HamNoise.

## Modifiche 1.2.2 (decodifica)

- `web/src/utils/afc.ts`, `web/src/hooks/useAfc.ts` (nuovi): aggancio automatico
  della frequenza (AFC). Finché non trova un segnale il decoder legge tutta la banda
  400-1200 Hz; trovato il segnale usa il filtro stretto e lo segue. Un clic sul
  waterfall aggancia la stazione cliccata. Impostazione "Aggancio automatico (AFC)".
- `web/src/Decoder.tsx`: larghezza banda di default 150 Hz (nuova chiave
  `decoder.filterWidth.v2`, così vale anche per chi aveva 800 salvato), selettore AFC.
- `web/src/hooks/useStreamingDecode.ts`: spostare o stringere il filtro non butta più
  l'audio in attesa di decodifica; si riparte da zero solo con un salto fuori dalla
  banda precedente (cambio di stazione).
- `web/src/i18n.ts`: testi AFC in italiano e inglese.

## Modifiche 1.3.0 (keyer CW)

- `app/keyer.js` (nuovo): keyer software. Testo → Morse con timing PARIS, coda,
  stop immediato, prosegni `<SK> <KN> <AR> <BT> <AS>`. Manipola alzando DTR o RTS.
- `app/main.js`, `app/preload.js`: porta seriale con `serialport` (binari N-API già
  inclusi per macOS arm64 e Windows x64), apertura con DTR/RTS subito bassi, tasto
  sempre rilasciato alla chiusura dell'app. Canali IPC `keyer:*`.
- `web/src/Keyer.tsx`, `web/src/hooks/useKeyer.ts` (nuovi): barra del keyer sotto il
  testo (F1-F6, riga di scrittura con Invio, Esc ferma, WPM, nominativo) e sezione
  "Keyer CW" nelle Impostazioni (porta, linea, mio nominativo, RST, numero, messaggi).
- `web/src/StreamingTranscriptDisplay.tsx`: clic su un nominativo → campo {CALL}.
- FTDX101MP: usare la porta USB "Standard" (la "Enhanced" resta a MacLoggerDX),
  menu radio PC KEYING = DTR, BK-IN acceso.

## Modifiche 1.3.1

- Impostazioni su due colonne (a sinistra audio, rumore, decoder, aspetto; a destra
  keyer CW). Sotto i 1150 px di larghezza finestra tornano su una colonna.

## Modifiche 1.4.0 (MacLoggerDX)

- `app/mldx.js` (nuovo): ascolta il "UDP Broadcast" di MacLoggerDX (porta 9932) per
  frequenza, banda e modo; se non arriva legge frequenza e modo via AppleScript.
  Con AppleScript fa `lookup` del nominativo e registra il QSO (`setRSTS`, `setRSTR`,
  `setNOTE`, `log`). Non avvia mai MacLoggerDX se è chiuso.
- `icon/extend-info.plist`: `NSAppleEventsUsageDescription`, necessario perché macOS
  chieda il permesso di comandare MacLoggerDX. Nel pacchetto: `--extend-info=../icon/extend-info.plist`.
- `web/src/Keyer.tsx`: riga Nominativo / RST inv. / RST ric. / Note / Log QSO sempre
  visibile; lookup automatico in MacLoggerDX quando il nominativo è valido;
  Cmd+L registra; frequenza in alto (`RadioFrequency`).

## Modifiche 1.4.1 (Pile-up)

- `web/src/hooks/useSpectrogramRenderer.ts`: quando la finestra o il pannello cambiano
  dimensione la cascata viene ridimensionata invece di ripartire nera.
- `web/src/Decoder.tsx`: in Pile-up la barra log/keyer sta sotto la cascata, che si
  accorcia della sua altezza; il pannello impostazioni resta intero a destra.

## Modifiche 1.4.2

- Impostazioni uguali in Normale e Pile-up: in Pile-up banda, finestra, AFC e altezza
  cascata restano visibili ma bloccate (sono automatiche).
- Cambio Normale/Pile-up: la cascata riparte dal colore di sfondo, non nera.

## Modifiche 1.4.3

- Pile-up: finestra regolabile 8/12/16/24 s (default 16, prima fissa a 8) dal menu
  "Finestra". Più lunga = cascata più lenta e testo leggibile più a lungo.
  `const.ts`: `PILEUP_WINDOW_OPTIONS`, `DEFAULT_PILEUP_WINDOW_S`.

## Modifiche 1.4.4

- Pile-up: lettere decodificate gialle in grassetto con bordo nero e riquadro scuro
  dietro ogni lettera (`DecodeDisplay.tsx`, modalità textStroke).

## Modifiche 1.4.5

- Pulsanti per dimensione (A−/A+) e colore (crema, bianco, giallo, azzurro, verde,
  arancione) del testo decodificato: in Normale accanto a "Copia testo", in Pile-up in
  alto a destra sulla cascata. Valori salvati separatamente per le due modalità
  (`TextStyle.tsx`, `const.ts` TEXT_COLORS, `PILEUP_FONT_SIZE_OPTIONS`).

## Modifiche 1.4.6

- Dimensione e colore del testo decodificato spostati in Impostazioni > Aspetto, sotto
  "Altezza waterfall" (valgono per la modalità attiva). Nove colori: aggiunti rosso,
  rosa e viola.

## Modifiche 1.5.0 (modello riallenato sui contest)

- `web/public/models/en_contest/model_en_contest.onnx` (nuovo): modello inglese DeepCW
  riallenato (fine-tuning, 3000 passi, CTC + vincolo KL verso l'originale) su clip CW
  simulate: contest, pile-up, flutter polare, QSB, chirp, drift, QRN, stazioni vicine,
  16-45 WPM, anche testo da QSO normale. Stessi ingressi/uscite dell'originale (65 bin, 42 classi).
- Impostazioni > "Modello decoder": Originale DeepCW / Contest (riallenato IU6CWS).
  Chiave `decoder.englishModel`. Cambiando modello il worker di inferenza si ricarica.
  File toccati: `utils/inferenceProtocol.ts` (messaggio `setEnglishModel`),
  `workers/inferenceWorker.ts`, `utils/inference.ts` (`setEnglishModelChoice`),
  `Decoder.tsx`, `i18n.ts`. Il Pile-up continua a usare il modello stretto originale.
- Larghezza banda: aggiunte 50 e 75 Hz (default invariato 150 Hz).
- Strumenti di allenamento e misura in `training/` (vedi `training/LEGGIMI.md`).

## Modifiche 1.6.0 (Windows: nome e programmi di log via UDP)

- Anche su Windows l'app si chiama "CW DECODER CONTEST" (`app/main.js` APP_NAME). Le
  impostazioni restano nella cartella dati "DeepCW", quindi non si perdono.
- `app/netlog.js` (nuovo, solo Windows): stessa interfaccia di `mldx.js`.
  QSO in ADIF via UDP (o messaggio WSJT-X "Logged ADIF" tipo 12); frequenza dai
  pacchetti RadioInfo stile N1MM (porta 12060); Log4OM Remote control (2241):
  GetRadioStatus, SetCallsign, WorkedBefore, Alive, ClearUI. Preset: Log4OM
  (ADIF 2234), HRD Logbook (2333), N1MM Logger+ (2333), Altro. Configurazione in
  `%APPDATA%\DeepCW\logger.json`; canali IPC `logger:*`.
- `web/src/Keyer.tsx`: `LoggerSettingsPanel` (Impostazioni > Programma di log,
  solo Windows), "già collegato" accanto al nominativo, Ctrl+L su Windows.
  Testi con segnaposto `{LOG}` al posto di "MacLoggerDX" (`i18n.ts`).
- Pacchetto Windows:
      npx @electron/packager . "CW DECODER CONTEST" --platform=win32 --arch=x64 \
          --out=../out --icon=../icon/icon.ico --app-version=1.6.0

## Modifiche 1.6.1

- `web/src/Decoder.tsx`: se `getUserMedia` fallisce l'errore non viene più ignorato:
  messaggio chiaro nella barra (microfono negato, scheda occupata, nessun ingresso);
  se il dispositivo salvato non c'è più riprova con quello predefinito.
  Nome "CW DECODER CONTEST" anche nella barra e nel titolo su Windows.
- `app/main.js`: errori della pagina, dei worker e crash scritti in
  `cw-decoder.log` nella cartella dati (Windows: `%APPDATA%\DeepCW`).

## Modifiche 1.7.0 (decodifica, contest, rotore, distribuzione)

Compilare: `bash build-mac.sh` (app firmata ad hoc + zip con ditto in `out/`) e
`bash build-win.sh` (zip per Windows). Le release su GitHub: zip chiamati
`CW-DECODER-CONTEST-<versione>-mac-arm64.zip` e `CW-DECODER-CONTEST-<versione>-win-x64.zip`
(l'avviso aggiornamenti legge la versione dal nome del file).

Decodifica
- `utils/textDecoder.ts`: confidenza di ogni carattere = exp(log-probabilità
  massima) sui fotogrammi del carattere (i modelli finiscono con LogSoftmax).
  `utils/renderText.tsx`: sotto 0,85 il carattere è più tenue, sotto 0,7 di più
  (soglie misurate sul contest simulato II9P, vedi training/).
- `utils/morse.ts`, `hooks/useSignalMeter.ts`: WPM dai tempi dei caratteri
  (errore mediano 0,4 WPM sul contest simulato), S/N con la stima dell'AFC.
  Pile-up: WPM (mediana tra caratteri vicini) e dB accanto a ogni stazione.
- `Station.tsx` `ReplayControls`, `hooks/useStationTools.ts` `useReplayBuffer`:
  memoria degli ultimi 32 s; riascolto col filtro passa-banda del decoder e
  ridecodifica con modello attuale, altro modello (chiave `en_alt` nel worker) e
  filtro 50 Hz.

Contest e DX
- `public/data/cty.json` da cty.dat (AD1C) con `tools/gen_cty.py`;
  `public/data/MASTER.SCP` da supercheckpartial.com. `utils/dx.ts`: paese,
  locatore → coordinate, direzione e distanza, SCP (parziale e a una lettera).
  "Aggiorna SCP" scarica il file nella cartella dati (`app/update.js`).
- `utils/exchange.ts`: nominativo, RST e numero dal testo dopo l'ultimo QSO.
- `hooks/useStation.ts`: impostazioni (locatore, rotore, tono CW, lato, ESM,
  CQ auto, velocità agganciata...), doppi della gara per banda (localStorage
  `contest.worked.v1`).
- `app/rotor.js`: rotctld (`P az 0`, `p`), canali IPC `rotor:*`.
- Campo Nr ric.; il numero inviato cresce solo alla registrazione del QSO.
  MacLoggerDX: `setRCVD` + note "TX/RX"; ADIF: STX/SRX e STX_STRING/SRX_STRING.

Radio e keyer
- Battimento zero (doppio clic sul waterfall o pulsante): MacLoggerDX
  `setVFOandMode "14.02550 CW"`; Log4OM `SetRxFrequency`/`SetTxFrequency` (Hz).
  Nuova frequenza = radio + (tono sentito − tono CW), al contrario in CW-L/CW-R.
- ESM, CQ automatico, velocità del keyer uguale alla stazione (`Keyer.tsx`).

Pile-up: storia del testo
- `hooks/usePileupHistory.ts`, `PileupOverlay.tsx`: a sinistra della cascata, un
  riquadro per stazione all'altezza della sua frequenza con le ultime parole
  (fino a 220 caratteri, ultime 3 righe). Ogni lettera ha il suo istante preciso
  (conteggio dei campioni audio, `totalSamples` in `useAudioProcessing.ts`,
  `timing` in `usePileupDecode.ts`): entra quando è lontana almeno 2 s dal bordo
  e solo se più recente dell'ultima presa, così le finestre sovrapposte non la
  ripetono. Spazi tra le parole dalla pausa in punti Morse. Nominativi cliccabili.

Distribuzione
- `app/update.js`: all'avvio legge le release GitHub e mostra "Nuova versione"
  se c'è uno zip più recente per la piattaforma (non scarica niente).
- `build-mac.sh`: firma ad hoc e `ditto -c -k --sequesterRsrc --keepParent`.

## Modifiche 1.8.0 (testo più pulito)

Idee prese dal confronto con CW Shack di YO6UI (GPL-3); il codice è scritto da
zero per il decoder neurale, nessuna riga copiata.

Correzione del testo
- `web/src/utils/textCorrector.ts` (nuovo): divide le parole attaccate
  (F5OKBF5OKB → F5OKB F5OKB, CMTCQDE → CMT CQ DE, IU0OYTK → IU0OYT K) e
  riunisce i nominativi spezzati (IU0 OYT → IU0OYT). Punteggio dei pezzi: parole
  CW, RST, nominativi noti (SCP, il mio, già sentiti da soli 2 volte), forma da
  nominativo; divisione migliore con programmazione dinamica. Regole prudenti:
  una parola con la forma di un nominativo si divide solo se dentro c'è un
  nominativo noto; al massimo un pezzo sconosciuto, mai accanto a un nominativo.
  Numero dopo il rapporto in cifre (5NN T41 → 5NN 041). Testo e tempi dei
  caratteri restano allineati (riascolto e confidenza funzionano).
- `web/src/hooks/useTranscriptSegments.ts` (nuovo): applica correzione e righe
  ai segmenti; ricorregge solo gli ultimi 40, gli altri dalla cache. I segmenti
  originali restano per WPM e riascolto. Copia testo con righe e ora.
- Impostazioni "Correggi parole attaccate e nominativi spezzati"
  (`decoder.autoCorrect`) e "A capo con l'ora quando cambia stazione"
  (`decoder.lineBreaks`), entrambe accese.

A capo al cambio di stazione
- `web/src/utils/cwAnalysis.ts` (nuovo): per ogni segmento tono (picco nello
  spettro medio, interpolato), durata del punto e peso linea/punto (inviluppo
  sul tono, soglia a metà ampiezza, due gruppi sul log della durata), livello.
  Riga nuova se rispetto alla stazione di prima: tono ≥ 15 Hz, velocità ≥ ×1,25,
  peso ≥ ×1,35, oppure due indizi deboli insieme (8 Hz, ×1,12, ×1,18, 8 dB).
  Velocità e peso contano solo con segnale ≥ 14 dB sopra il rumore vicino.
  Riga nuova anche dopo 8 s di silenzio o un salto di frequenza.
- `useStreamingDecode.ts`: ogni segmento ha `wallTime`, `startSample` (posizione
  assoluta, anche l'audio scartato conta come tempo) e `stats`.
- `StreamingTranscriptDisplay.tsx`: a capo con l'ora UTC (classe `line-time`),
  il suggerimento dice perché.

S/N
- Prima era misurato sull'audio dopo HamNoise (con "Ascolto + decoder"): il
  rumore sparisce e uscivano 55-60 dB. Ora `useSignalMeter` legge un buffer a
  parte con l'audio della radio e `measureToneSnr`: potenza del tono a tasto
  abbassato (90° percentile) contro la mediana del rumore fra 80 e 300 Hz di
  distanza, meno i 5 dB che dà il solo rumore.
- Finestra 3 s (`DECODE_WINDOW_OPTIONS` in `const.ts`): cascata e lettere sotto la
  cascata scorrono il doppio più veloci che a 6 s. Non si può scendere sotto:
  AFC e S/N usano gli ultimi 3 s del buffer.
- Cascata nitida (`hooks/useSpectrogramRenderer.ts`, impostazione "Stile cascata",
  chiave `ui.sharpWaterfall`, accesa): per ogni colonna solo i picchi dello
  spettro, disegnati come riga di 5 pixel alla frequenza interpolata; fondo di
  rumore tolto (30° percentile, soglia 8 dB); per ogni frequenza si ricorda il
  livello del tasto abbassato e si disegna solo sopra -6 dB, così punti e linee
  restano separati. FFT invariata (4096): due stazioni a 60 Hz restano distinte.
  "Classica" rimette la cascata di prima.
- Pile-up, stazione decodificata due volte (`findEchoTracks` in `utils/cwAnalysis.ts`,
  usata da `hooks/usePileupDetection.ts`): una stazione forte compariva anche a
  un'altra frequenza (es. 775 e 1775 Hz, armonica/immagine/distorsione della
  catena audio) con lo stesso testo. Ogni secondo si confronta l'inviluppo di
  ogni traccia sugli ultimi 6 s: correlazione ≥ 0,75 con un'altra traccia almeno
  10 dB più forte → è una copia e si nasconde.
- Cascata nitida: un picco si disegna solo se c'era un picco vicino (±1 bin)
  anche nella colonna prima: spariscono i puntini di rumore e i trattini
  verticali del clic del tasto.
- Pile-up: S/N di ogni stazione misurato sull'audio della radio (`measureToneSnr`,
  ±20 Hz, ogni 1,5 s, prop `snrOverride` di `PileupOverlay`): prima, con HamNoise
  su "Ascolto + decoder", segnava 50-90 dB anche senza segnale.
- Cascata nitida: la regola "picco anche nella colonna prima" vale solo con
  colonne ≤ 25 ms; con finestre lunghe (Pile-up) un punto occupa 1-2 colonne.
- Correttore: più parole intere comuni nei QSO (ANTENNA, WINDOM, CONTEST...); le
  parole di due lettere che stanno anche dentro parole normali (IN, ON, OM, OP,
  MY, IS...) valgono poco; senza cifre servono due parole sicure (ANTON resta
  intero). Frammenti di 1-2 lettere ammessi solo vicino a rapporti/numeri:
  YURRST579H → Y UR RST 579 H, UFBHEREIN → UFB HERE IN.
- A capo: con segnali deboli (sotto 12 dB sopra il rumore vicino) non si va a
  capo per "altra stazione" (tono e tempi ballano, il picco salta sulle stazioni
  vicine) e una riga con meno di 8 caratteri non si chiude per questo motivo.
  Restano le righe nuove dopo 8 s di pausa o un cambio di frequenza.
- Cascata nitida senza segnale: si vedevano tanti trattini verdi (residui di
  rumore, soprattutto dopo HamNoise, bassi ma "appuntiti" rispetto al fondo).
  Ora un picco si disegna solo sopra -66 dBFS (la classica parte da -70) e
  arriva a piena intensità 8 dB più su: senza segnale resta buia come la classica.
- Cascata nitida con HamNoise: la stazione appariva più debole, spezzata e
  ondulata rispetto alla classica. Ora:
  - luminosità come la classica (-70 dB nero, -30 dB pieno), al posto della
    soglia assoluta -66 dB;
  - isteresi: si accende a -6 dB dal livello del tasto abbassato, resta accesa
    fino a -12 dB (QSB e HamNoise non spezzano le linee);
  - posizione del tono smussata e ricordata anche fra un segno e l'altro
    (`lastPos`): punti e linee della stessa stazione sulla stessa riga dritta.
- Cascata nitida senza HamNoise: il rumore vero della radio (sopra -70 dB)
  appariva come trattini corti. Soglia sul fondo della colonna da 8 a 12 dB:
  sul simulatore il rumore passa da 1906 pixel accesi a 102, e una stazione
  debole (circa 12 dB sotto quella forte) resta visibile.

## Modifiche 1.9.0 (CAT e nuova interfaccia)

- Controllo CAT diretto della radio (`app/cat.js`): Yaesu (FTDX101, FTDX10, FT-991A, FT-710…), Kenwood/Elecraft, Icom CI-V (IC-7300, IC-7610…) su porta seriale, oppure Hamlib `rigctld` via TCP (porta 4532).
  Legge frequenza, modo e S-meter 4 volte al secondo; il battimento zero sposta la radio via CAT (senza passare dal programma di log).
  All'apertura della porta DTR e RTS vengono abbassati subito, per non andare in trasmissione. La porta CAT non può essere la stessa del keyer.
  Opzione "Linea RTS alta" per le radio con il menu CAT RTS attivo (FTDX101: senza RTS alto non risponde).
  Porta scrivibile a mano ("Altra porta…"), per esempio la porta virtuale di MacLoggerDX.
  Impostazioni salvate in `cat.json` nella cartella dati dell'app.
- Barra in alto a moduli: Avvia/Ferma, modo Normale/Pile-up, frequenza con banda/modo/CAT, S-meter, HamNoise, stato, ora UTC, comandi (⌘K) e impostazioni. Si compatta sulle finestre strette.
- Striscia del segnale sotto la cascata: tono con blocco AFC, WPM, S/N con barra, battimento zero, riascolto/ridecodifica, copia, cancella.
- Impostazioni in schede: Audio, Decoder, Radio (CAT + programma di log), Keyer, Stazione, Aspetto.
- Cascata: scala in Hz, banda del filtro con maniglie da trascinare, controlli rapidi (larghezza, finestra, colori, nitida/classica), 5 schemi di colore (classico, ambra, verde, viridis, grigio), nominativi sulle tracce in Pile-up.
- Testo: nominativi evidenziati a etichetta, caratteri incerti più tenui o colorati (giallo/rosso).
- Area QSO in stile fldigi: messaggi, scrittura, TX e sotto il log del QSO.
- Temi Notte, Fosfori verdi, Fosfori ambra, Giorno (chiaro); procedura guidata al primo avvio; palette dei comandi ⌘K / Ctrl+K e scorciatoie (⌘, impostazioni, ⌘1/⌘2 modo, ⌘E avvia/ferma, ⌘J battimento zero).
- Registro delle sessioni: il testo decodificato viene salvato con ora UTC e frequenza in `sessioni/AAAA-MM-GG.txt` nella cartella dati dell'app (si può spegnere nella scheda Decoder).

## Modifiche 2.0.1 (Log e DX cluster anche nei QSO normali)

- La finestra Log / DX cluster (`web/src/ContestDock.tsx`) c'è anche in modalità QSO
  normale, senza contest scelto: titolo "Log QSO · DX cluster", niente RUN/S&P né
  riepilogo per banda. Controllo del nominativo con paese, bande già fatte,
  "GIÀ COLLEGATO" sulla banda e "NUOVO PAESE" (DXCC mai collegato); log con RST
  inviato/ricevuto (ricevuto e nominativo correggibili con doppio clic, nota nel
  suggerimento della riga); attività in banda dal DX cluster con i paesi nuovi in
  evidenza, clic per andare in frequenza.
- `web/src/hooks/useQsoLog.ts` (nuovo): log dei QSO normali (chiave `qso.log`, ultimi
  5000). `Keyer.tsx`: "Log QSO" fuori dal contest aggiunge il QSO anche qui; programma
  di log, file ADIF e UDP restano come prima.
- Pulsante "Log/DX" nella barra in alto, voce nella palette e ⌘D / Ctrl+D per mostrare
  o nascondere la finestra (chiave `dock.normal`, accesa di serie). In contest la
  finestra resta sempre visibile come prima.
