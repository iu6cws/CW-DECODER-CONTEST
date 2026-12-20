export type Language = "it" | "en";
export const LANGUAGE_OPTIONS = ["it", "en"] as const;

export const DEFAULT_LANGUAGE: Language =
  typeof navigator !== "undefined" &&
  navigator.language.toLowerCase().startsWith("it")
    ? "it"
    : "en";

const it = {
  start: "Avvia",
  stop: "Ferma",
  settings: "Impostazioni",
  loadingModel: "Carico il modello…",
  idle: "Fermo",
  listening: "In ascolto",
  listeningNrAll: "In ascolto, riduzione rumore su ascolto e decoder",
  listeningNrListen: "In ascolto, riduzione rumore sull'ascolto",
  audio: "Audio",
  input: "Ingresso",
  inputAfterStart: "Disponibile dopo l'avvio",
  device: "Dispositivo",
  monitorOutput: "Uscita ascolto",
  monitorNone: "Nessuna (muto)",
  noiseReduction: "Riduzione rumore",
  nrOff: "Spenta",
  nrListen: "Solo ascolto",
  nrAll: "Ascolto + decoder",
  strength: "Intensità",
  decoder: "Decoder",
  mode: "Modalità",
  modeNormal: "Normale",
  engine: "Motore",
  bandwidth: "Larghezza banda",
  logRstSent: "RST inv.",
  logRstRcvd: "RST ric.",
  logNote: "Note",
  logButton: "Log QSO",
  logDone: "Registrato in {LOG}",
  logNotRunning: "{LOG} non risponde: è aperto?",
  logError: "Errore {LOG}",
  logNeedCall: "Inserisci il nominativo",
  radioNone: "Radio: avvia {LOG}",
  audioDenied:
    "Accesso al microfono negato. Windows: Impostazioni › Privacy e sicurezza › Microfono › attiva \"Consenti alle app desktop di accedere al microfono\".",
  audioBusy: "Ingresso audio occupato o non disponibile: chiudi i programmi che lo usano in modo esclusivo e riprova.",
  audioNotFound: "Nessun ingresso audio trovato: collega la scheda audio USB della radio e riprova.",
  audioError: "Errore ingresso audio",
  logger: "Programma di log",
  loggerProgram: "Programma",
  loggerCustom: "Altro (UDP)",
  loggerHost: "Indirizzo IP",
  loggerQsoPort: "Porta QSO",
  loggerFormat: "Formato QSO",
  loggerFormatAdif: "ADIF",
  loggerFormatWsjtx: "WSJT-X (Logged ADIF)",
  loggerRadioPort: "Porta frequenza (RadioInfo)",
  loggerRemotePort: "Porta Remote control",
  loggerTest: "Prova collegamento",
  loggerTestOk: "Collegato",
  loggerTestRadio: "frequenza ricevuta",
  loggerTestNoRadio: "nessuna frequenza ricevuta",
  loggerTestFail: "Nessuna risposta",
  loggerOff: "0 = spento",
  loggerHelp: {
    log4om:
      "In Log4OM: Impostazioni › Configurazione programma › Connessioni software › Connessioni. UDP inbound: aggiungi ADIF_MESSAGE sulla porta QSO (2234). Remote control: abilita sulla porta 2241 (nominativo, \"già collegato\" e frequenza).",
    hrd: "In HRD Logbook: Tools › Configure › QSO Forwarding › UDP Receive, porta 2333, scegli il log di destinazione. Frequenza: qualunque programma che invii RadioInfo stile N1MM sulla porta 12060.",
    n1mm: "In N1MM Logger+ i QSO ADIF arrivano sulla porta 2333. Frequenza: Config › Configure Ports › Broadcast Data › Radio, indirizzo 127.0.0.1:12060.",
    custom:
      "ADIF via UDP (WSJT-X \"secondary UDP server\"): Log4OM, HRD, N1MM, Wavelog, GridTracker, UcxLog... Il formato WSJT-X va bene per i programmi che leggono i messaggi di WSJT-X. Frequenza: RadioInfo stile N1MM (DXLab Commander, Logger32, N1MM).",
  },
  workedBefore: {
    NotWorked: "Nuovo: mai collegato",
    Worked: "Già collegato",
    WorkedSameBand: "Già collegato su questa banda",
    WorkedSameMode: "Già collegato in CW",
    WorkedSameEmissionType: "Già collegato in CW",
    WorkedSameBandMode: "Già collegato su questa banda in CW",
    WorkedSameBandEmissionType: "Già collegato su questa banda in CW",
  } as Record<string, string>,
  keyer: "Keyer CW",
  keyerPort: "Porta seriale (USB Standard della radio)",
  keyerLine: "Linea di manipolazione",
  keyerConnect: "Collega",
  keyerDisconnect: "Scollega",
  keyerRefresh: "Aggiorna porte",
  keyerNoPort: "Nessuna porta",
  keyerHint:
    "FTDX101MP: scegli la porta USB Standard (non la Enhanced usata da {LOG}) e imposta nella radio PC KEYING = DTR e BK-IN acceso. IC-7300: scegli la stessa porta del CAT (la radio ne ha una sola) e imposta nella radio USB Keying (CW) = DTR e BK-IN acceso.",
  keyerMyCall: "Mio nominativo",
  keyerRst: "Rapporto {RST}",
  keyerNr: "Numero {NR}",
  keyerMacros: "Messaggi F1-F6",
  keyerMacrosRun: "Messaggi contest RUN · {C}",
  keyerMacrosSp: "Messaggi contest S&P · {C}",
  keyerMacrosActive: "in uso",
  keyerMacrosNormal: "Messaggi F1-F6 fuori contest",
  keyerMacrosReset: "Di serie",
  keyerMacrosRunHint: "Invio (ESM): F3 sul nominativo, F4 sullo scambio.",
  keyerMacrosSpHint: "Invio (ESM): F1 sul nominativo, F2 sullo scambio.",
  keyerContestMacroHint: "Segnaposto in più nel contest: {CQ} (CQ TEST, CQ CWT, CQ EU... secondo il contest) e {EXCH} (5NN + zona, numero, provincia...). I messaggi valgono per tutti i contest.",
  keyerMacroHint: "Segnaposto: {MYCALL} {CALL} {RST} {NR}. Prosegni: <SK> <KN> <AR> <BT>.",
  keyerType: "Scrivi e premi Invio per trasmettere · Esc ferma",
  keyerSend: "Invia",
  keyerStop: "Stop",
  keyerCall: "Nominativo",
  keyerOff: "Keyer non collegato: aprilo in Impostazioni › Keyer CW",
  keyerTx: "TX",
  keyerError: "Errore porta",
  decoderModel: "Modello decoder",
  modelOriginal: "Originale DeepCW",
  modelContest: "Contest (riallenato IU6CWS)",
  afc: "Aggancio automatico (AFC)",
  pileupHint:
    "Pile-up: la banda è la parte di cascata da controllare, centrata sulla nota CW. Modello veloce = più stazioni insieme; originale o contest = più preciso ma più lento con molte stazioni. AFC centra ogni stazione sul suo segnale. Finestra: più lunga = cascata più lenta e testo leggibile più a lungo.",
  pileupSpan: "Banda del pile-up",
  pileupSpanAll: "Tutta (100-2000 Hz)",
  modelPileupFast: "Pile-up veloce (stretto)",
  afcPileupOn: "Attivo: centra ogni stazione",
  afcPileupOff: "Spento",
  afcOn: "Attivo: segue il segnale",
  afcOff: "Spento: solo manuale",
  window: "Finestra",
  waterfallHint:
    "Clic sul waterfall per spostare la banda, rotella per la regolazione fine.",
  appearance: "Aspetto",
  language: "Lingua",
  waterfallHeight: "Altezza waterfall",
  low: "Bassa",
  medium: "Media",
  high: "Alta",
  credit: "DeepCW e HamNoise © 2026",
  textSize: "Dimensione testo",
  textColor: "Colore testo",
  decodedText: "Testo decodificato",
  modeNormalShort: "Normale",
  colorNames: {
    cream: "Crema",
    white: "Bianco",
    yellow: "Giallo",
    cyan: "Azzurro",
    green: "Verde",
    orange: "Arancione",
    red: "Rosso",
    pink: "Rosa",
    violet: "Viola",
  },
  smallerText: "Testo più piccolo",
  largerText: "Testo più grande",
  copyText: "Copia testo",
  copied: "Copiato",
  clear: "Cancella",
  emptyListening: "In ascolto. Il testo decodificato comparirà qui.",
  emptyIdle:
    "Premi Avvia e scegli l'ingresso audio della radio. Il testo decodificato comparirà qui.",
  // ---- 1.7.0
  meterSnr: "S/N",
  replay: "Riascolta 30 s",
  replayStop: "Ferma ascolto",
  redecode: "Ridecodifica 30 s",
  redecodeTitle: "Ridecodifica degli ultimi 30 s",
  redecodeCurrent: "Modello attuale",
  redecodeAlt: "Altro modello",
  redecodeNarrow: "Filtro 50 Hz",
  redecodeRunning: "Decodifico…",
  redecodeEmpty: "(nessun testo)",
  replayNoAudio: "Ancora niente audio da riascoltare",
  close: "Chiudi",
  station: "Stazione e contest",
  locator: "Mio locatore",
  rotor: "Rotore",
  rotorOn: "Usa il rotore",
  rotorHost: "Indirizzo",
  rotorPort: "Porta",
  rotorTest: "Leggi posizione",
  rotorAt: "Antenna a {A}°",
  rotorHint:
    "Protocollo rotctld (Hamlib). Radio Station Control: ponte GS-232 sul Mac, 127.0.0.1 porta 4533. Su Windows: rotctld di Hamlib o un programma compatibile.",
  cwPitch: "Tono CW della radio (Hz)",
  sideband: "Lato del CW",
  sidebandAuto: "Automatico (dal modo)",
  sidebandUsb: "Superiore (CW-U)",
  sidebandLsb: "Inferiore (CW-L / CW-R)",
  qsyHint:
    "Doppio clic su un segnale nel waterfall: la radio si sposta su quella stazione (battimento zero) tramite {LOG}.",
  autoFill: "Compila nominativo e rapporto dal testo decodificato",
  esm: "Invio manda il messaggio giusto (ESM)",
  esmHint:
    "Nominativo vuoto: F1 (CQ). Con il nominativo: F3 (rapporto). Nel campo Nr ric.: F4 (TU) e registra il QSO.",
  autoCqEvery: "CQ automatico: pausa",
  seconds: "s",
  followWpm: "Velocità keyer uguale alla stazione ascoltata",
  confidence: "Caratteri incerti più tenui",
  waterfallStyle: "Stile cascata",
  waterfallSharp: "Nitida (righe sottili)",
  waterfallClassic: "Classica",
  autoCorrect: "Correggi parole attaccate e nominativi spezzati",
  autoCorrectHint: "Usa parole CW, SCP e nominativi già sentiti: F5OKBF5OKB → F5OKB F5OKB, IU0 OYT → IU0OYT, 5NN T41 → 5NN 041.",
  lineBreaks: "A capo con l'ora quando cambia stazione",
  lineBreaksHint: "Riconosce un'altra stazione da tono, velocità e peso del CW; va a capo anche dopo una pausa lunga.",
  lineStation: "Altra stazione",
  linePause: "Dopo una pausa",
  lineRetune: "Cambio di frequenza",
  scp: "Controllo nominativi (Super Check Partial)",
  scpInfo: "{N} nominativi · versione {V}",
  scpUpdate: "Aggiorna SCP",
  scpUpdating: "Scarico…",
  scpUpdated: "Aggiornato",
  scpFailed: "Download non riuscito",
  newContest: "Nuova gara (azzera i doppi)",
  newContestSure: "Sicuro? Clic di nuovo",
  workedCount: "QSO nella gara: {N}",
  updates: "Avvisa se c'è una nuova versione",
  updateAvailable: "Nuova versione {V}",
  updateBannerTitle: "È uscita la versione {V} di CW DECODER CONTEST",
  updateBannerText: "Tu hai la {C}. Scarica lo zip dalla pagina della release e sostituisci l'app: impostazioni e log restano.",
  updateDownload: "Scarica",
  updateLater: "Più tardi",
  updateSkip: "Salta questa versione",
  updateNotifyTitle: "CW DECODER CONTEST {V}",
  updateNotifyBody: "È disponibile una nuova versione. Clic per aprire la pagina di download.",
  coffee: "Buy me a Coffee",
  coffeeTitle: "Ti piace CW DECODER CONTEST? Offrimi un caffè su Ko-fi (ko-fi.com/iu6cws)",
  dupe: "DOPPIO",
  scpUnknown: "non in SCP",
  scpMaybe: "Forse",
  rotorTurn: "Gira",
  rotorLong: "Lungo",
  rotorTurning: "Giro l'antenna a {A}°",
  rotorError: "Rotore: nessuna risposta",
  rotorMap: "Mappa del rotore",
  rotorMapHint: "Clic sulla mappa: l'antenna gira in quella direzione",
  rotorNoTarget: "Nessuna stazione",
  rotorNoLocator: "Inserisci il locatore",
  rotorOffShort: "Rotore spento (Stazione)",
  nrRcvd: "Nr ric.",
  autoCq: "CQ auto",
  zeroBeat: "Battimento zero",
  qsyDone: "QSY a {F}",
  qsyFail: "QSY non riuscito",
  qsyNoRadio: "Frequenza della radio sconosciuta",
  followShort: "AUTO",
  followTitle: "Velocità uguale alla stazione ascoltata",

  // ---- 1.9.0: barra, striscia, schede, CAT, temi, guida, comandi, registro
  freqCaption: "Frequenza",
  sMeterCaption: "S-meter",
  nrCaption: "HamNoise",
  nrOffShort: "Off",
  nrListenShort: "Ascolto",
  nrAllShort: "+ Decoder",
  radioOff: "radio non collegata",
  radioViaCat: "CAT",
  modeCaption: "Modalità",
  pileupLabel: "Pile-up",
  tone: "Tono",
  searching: "ricerca…",
  lockTone: "Blocca tono",
  lockToneOn: "Tono bloccato: l'aggancio automatico (AFC) è spento e il filtro resta fermo. Clic per sbloccare.",
  lockToneOff: "L'aggancio automatico (AFC) segue il segnale. Clic per bloccare il filtro dov'è.",
  tabAudio: "Audio",
  tabDecoder: "Decoder",
  tabRadio: "Radio",
  tabKeyer: "Keyer",
  tabStation: "Stazione",
  tabContest: "Contest",
  panelResize: "Trascina per cambiare la larghezza (doppio clic: normale)",
  tabAppearance: "Aspetto",
  catTitle: "Controllo CAT",
  catMode: "Collegamento",
  catOff: "Spento",
  catSerial: "Porta seriale (diretto)",
  catRigctld: "Hamlib rigctld (rete)",
  catProtocol: "Tipo di radio",
  catModel: "Modello della radio",
  catModelOther: "Altra radio {B}",
  catModelHint: "{N} modelli in lista: scegliendo il tuo si impostano da soli velocità, indirizzo CI-V e potenza massima. Con rigctld (Hamlib) va bene qualsiasi radio che Hamlib conosce: scegli quella con lo stesso tipo di comandi.",
  protoYaesu: "Yaesu (FTDX101, FTDX10, FT-991A, FT-710…)",
  protoKenwood: "Kenwood / Elecraft",
  protoIcom: "Icom CI-V (IC-7300, IC-705, IC-7610…)",
  catPort: "Porta",
  catBaud: "Velocità (baud)",
  catCiv: "Indirizzo CI-V (hex)",
  catHost: "Indirizzo",
  catTcpPort: "Porta TCP",
  catConnected: "Collegato",
  catNotConnected: "Non collegato",
  catNoPort: "— scegli la porta —",
  catPortOther: "Altra porta (scrivi il percorso)…",
  catPortPath: "Percorso della porta",
  catPortPathHint: "Per esempio la porta virtuale di MacLoggerDX (/tmp/…) o un'altra porta non in elenco.",
  catRts: "Linea RTS",
  catRtsLow: "Bassa (sicura)",
  catRtsHigh: "Alta (menu CAT RTS della radio attivo)",
  catHintSerial:
    "La velocità deve essere uguale a quella del menu CAT della radio. FTDX101MP: porta USB \"Enhanced\" (CAT); se la usa già {LOG}, scegli rigctld. IC-7300: CI-V USB, indirizzo 94.",
  catHintRigctld:
    "rigctld di Hamlib apre la porta CAT una volta sola e la condivide con più programmi. Esempio: rigctld -m 1040 -r /dev/cu.SLAB_USBtoUART -s 38400",
  catHintUse: "Con il CAT: frequenza e S-meter in alto, battimento zero senza passare dal programma di log.",
  waterfallColors: "Colori",
  schemeClassic: "Classico",
  schemeAmber: "Ambra",
  schemeGreen: "Fosfori verdi",
  schemeViridis: "Viridis",
  schemeGray: "Grigio",
  theme: "Tema",
  themeNight: "Notte",
  themeGreen: "Fosfori verdi",
  themeAmber: "Fosfori ambra",
  themeDay: "Giorno (chiaro)",
  confidenceStyle: "Caratteri incerti",
  confDim: "Più tenui",
  confColor: "A colori (giallo / rosso)",
  wizardTitle: "Benvenuto in CW DECODER CONTEST",
  wizardNext: "Avanti",
  wizardBack: "Indietro",
  wizardSkip: "Salta",
  wizardFinish: "Inizia",
  wizardStepLook: "Lingua e tema",
  wizardStepStation: "La tua stazione",
  wizardStepRadio: "Radio",
  wizardStepAudio: "Audio",
  wizardStepReady: "Pronto",
  wizardLookText: "Scegli la lingua e l'aspetto. Puoi cambiarli quando vuoi in Impostazioni › Aspetto.",
  wizardStationText: "Il tuo nominativo e il locatore servono per il keyer, il log, la direzione e la distanza delle stazioni.",
  wizardRadioText: "Come legge la frequenza CW DECODER CONTEST? Con il CAT vedi anche l'S-meter e fai il battimento zero direttamente.",
  wizardRadioLog: "Dal programma di log ({LOG})",
  wizardAudioText:
    "Premi Avvia: macOS o Windows chiede il permesso del microfono. Poi scegli l'ingresso audio della radio (per esempio \"USB Audio CODEC\").",
  wizardAudioStart: "Avvia l'ascolto",
  wizardReadyText: "Tutto pronto. Qualche scorciatoia utile:",
  wizardTipPalette: "cerca un comando o un'impostazione",
  wizardTipClick: "clic sulla cascata: aggancia la stazione · doppio clic: battimento zero",
  wizardTipSettings: "apre e chiude le impostazioni",
  wizardAgain: "Rifai la procedura guidata",
  paletteTitle: "Comandi",
  palettePlaceholder: "Cerca un comando…",
  paletteEmpty: "Nessun comando",
  cmdStart: "Avvia / ferma l'ascolto",
  cmdNormal: "Modalità Normale",
  cmdPileup: "Modalità Pile-up",
  cmdNrOff: "HamNoise spento",
  cmdNrListen: "HamNoise solo ascolto",
  cmdNrAll: "HamNoise ascolto + decoder",
  cmdSettings: "Apri / chiudi le impostazioni",
  cmdSettingsTab: "Impostazioni: {T}",
  cmdZeroBeat: "Battimento zero sulla stazione",
  cmdLockTone: "Blocca / sblocca il tono",
  cmdCopy: "Copia il testo decodificato",
  cmdClear: "Cancella il testo",
  cmdTheme: "Tema: {T}",
  cmdScheme: "Colori cascata: {T}",
  cmdWaterfallStyle: "Cascata nitida / classica",
  cmdBandwidth: "Larghezza banda {T}",
  cmdWindow: "Finestra {T}",
  cmdSessions: "Registro delle sessioni",
  cmdWizard: "Procedura guidata",
  sessions: "Registro delle sessioni",
  sessionsSave: "Salva il testo decodificato nel registro",
  sessionsHint: "Un file per giorno, con ora UTC e frequenza di ogni riga.",
  sessionsOpen: "Apri registro",
  sessionsFolder: "Apri la cartella",
  sessionsEmpty: "Nessuna sessione salvata",

  // ---- 2.0.0: pannello radio (CAT) e registro QSO
  rpTitle: "Radio",
  rpNoCat: "CAT non collegato",
  rpSetupCat: "Imposta CAT",
  rpTheme: "Stile del pannello",
  rpThemeYaesu: "Yaesu",
  rpThemeIcom: "Icom",
  rpThemeKenwood: "Kenwood",
  rpCollapse: "Riduci il pannello radio",
  rpExpand: "Mostra il pannello radio",
  rpBand: "Banda",
  rpMode: "Modo",
  rpVfoSwap: "A/B",
  rpVfoSwapTitle: "Scambia VFO A e B",
  rpVfoCopy: "A=B",
  rpVfoCopyTitle: "Copia VFO A su B",
  rpFilter: "Filtro",
  rpNarrow: "NAR",
  rpWide: "WIDE",
  rpPower: "PWR",
  rpPowerTitle: "Potenza: attenzione all'amplificatore lineare",
  rpAnt: "ANT",
  rpStep: "Passo",
  rpKnobTitle: "Trascina o usa la rotella per cambiare frequenza. Clic sul passo per cambiarlo.",
  rpCmdError: "Comando non riuscito",
  rpSplit: "SPLIT",
  rpSplitTitle: "SPLIT: ascolti su VFO A e trasmetti su VFO B",
  rpUpTitle: "Trasmetti {N} kHz sopra la frequenza di ascolto (VFO B = A + {N} kHz, SPLIT acceso)",
  rpTxFreq: "TX",
  rpKnobVfo: "La manopola muove il VFO A (ascolto) o il VFO B (trasmissione in SPLIT)",
  rpRadios: "Radio",
  rpRadio: "Radio",
  rpRadioNew: "Radio {N}: non ancora usata. Sceglila, poi imposta CAT, schede audio e keyer: verranno ricordati.",
  rpModelTitle: "Doppio clic per scrivere il modello della tua radio",
  rpRx: "RX",
  rpTx: "TX",
  rpRxTitle: "Ricezione",
  rpTxTitle: "Trasmissione: lo strumento mostra la potenza in uscita (PO)",
  qlTitle: "Registro QSO",
  qlFile: "Salva i QSO nel file ADIF locale",
  qlFileHint: "Ogni QSO registrato va anche in questo file, da importare in LoTW, QRZ, Club Log o un altro log.",
  qlOpen: "Mostra il file",
  qlCount: "{N} QSO nel file",
  qlUdp: "Invia i QSO anche via UDP",
  qlUdpHint: "Seconda destinazione oltre a {LOG}. WSJT-X (porta 2237) per MacLoggerDX, GridTracker, JTAlert; ADIF per Log4OM, N1MM, HRD.",
  qlHost: "Indirizzo",
  qlPort: "Porta UDP",
  qlFormat: "Formato",
  qlFormatWsjtx: "WSJT-X (Logged ADIF)",
  qlFormatAdif: "Testo ADIF",
  qlSavedFile: "file ADIF",
  onTitle: "QRZ.com e LoTW",
  onQrzHint: "Ricerca del nominativo con il servizio XML di QRZ (dati completi solo con abbonamento XML). Password e chiave restano nel Mac, cifrate.",
  onQrzUser: "Utente QRZ",
  onQrzPass: "Password QRZ",
  onQrzLookup: "Cerca il nominativo su QRZ",
  onQrzKey: "Chiave API del logbook QRZ",
  onQrzKeyHint: "Su qrz.com: My Logbook → Settings → API Key. Serve un abbonamento QRZ.",
  onQrzUpload: "Manda ogni QSO al logbook QRZ",
  onSaved: "salvata",
  onNotSaved: "non inserita",
  onTest: "Prova QRZ",
  onLotwHint: "LoTW si usa tramite TQSL (TrustedQSL): serve il certificato del nominativo e una Station Location creata in TQSL.",
  onTqsl: "TQSL",
  onTqslMissing: "non trovato",
  onTqslPick: "Scegli TQSL…",
  onLotwLocation: "Station Location di TQSL (nome esatto)",
  onLotwAuto: "Carica ogni QSO su LoTW subito dopo la registrazione",
  onLotwUploadContest: "Carica il log del contest",
  onLotwUploadFile: "Carica un file ADIF…",
  onLotwRunning: "TQSL sta caricando…",
  onLotwDone: "LoTW: {M}",
  onLotwError: "LoTW: {M}",
  onQrzSaved: "QRZ",
  onQrzFailed: "QRZ non ha preso il QSO: {E}",
  qrzUsesLotw: "usa LoTW",
  qlSavedUdp: "UDP",
  qlLoggerMissing: "{LOG} non ha risposto",
  loggerLinkOn: "{LOG} collegato: clic per scollegare (i QSO vanno solo nel file ADIF e via UDP)",
  loggerLinkOff: "{LOG} scollegato: clic per ricollegare",
  loggerOffNote: "{LOG} scollegato",

  // ---- 2.0.0: contest
  contestTitle: "Contest CW",
  contestPick: "Contest",
  contestNone: "Nessuno (QSO normali)",
  contestHint: "Con un contest scelto, F1-F6 diventano CQ TEST, mio nominativo, scambio, TU, suo nominativo, AGN?. Invio (ESM) manda lo scambio e poi TU e registra. Lo scambio ricevuto si legge dal testo decodificato.",
  contestRules: "Controlla sempre il regolamento dell'anno sul sito degli organizzatori.",
  contestSent: "Scambio che mandi",
  contestCqZone: "Zona CQ",
  contestItuZone: "Zona ITU",
  contestProvince: "Provincia (sigla)",
  contestPower: "Potenza",
  contestAge: "Età",
  contestYear: "Anno 1ª licenza (2 cifre)",
  contestName: "Nome",
  contestMember: "Numero CWops (vuoto se non socio)",
  contestPrefix: "Prefisso del paese",
  contestCut: "Numeri tagliati (001 → TT1)",
  contestStats: "{N} QSO nel contest · {R10}/h negli ultimi 10 min · {R60} nell'ultima ora",
  contestNew: "Nuovo contest",
  contestNewSure: "Sicuro? Cancella il log del contest e riporta il numero a 001",
  contestExport: "Salva Cabrillo",
  contestExported: "Salvato: {F}",
  contestDupe: "DOPPIO {B}",
  contestFolder: "Cartella del log del contest",
  contestFolderPick: "Scegli cartella…",
  contestFolderOpen: "Apri",
  contestFolderDefault: "Di serie",
  contestFiles: "File: {A} (ADIF, aggiornato a ogni QSO) e {C} (Cabrillo)",
  contestExportAdif: "Salva ADIF",
  contestAutoAdif: "Aggiorna il file ADIF a ogni QSO",
  cdRunHint: "RUN: chiami CQ. Invio sul nominativo manda nominativo + scambio, Invio sullo scambio manda TU e registra.",
  cdSpHint: "S&P: cerchi e rispondi. Invio sul nominativo manda il tuo nominativo, Invio sullo scambio manda lo scambio e registra.",
  cdRateHint: "QSO nel contest · ritmo degli ultimi 10 minuti (QSO/ora) · QSO dell'ultima ora",
  cdNewMult: "NUOVO MOLT. {M}",
  cdNewQso: "NUOVO",
  cdN1Hint: "N+1: differisce di una sola lettera. Controlla di aver copiato bene.",
  myDataTitle: "I miei dati per lo scambio",
  myDataHint: "Valgono per tutti i contest; in evidenza quelli che servono al contest scelto.",
  myBirthDate: "Data di nascita (età: {A})",
  myLicenseDate: "Prima licenza (anno: {Y})",
  cabTitle: "Intestazione Cabrillo",
  cabHint: "Va nel file Cabrillo da mandare all'organizzatore. Il locatore si prende dalla pagina Stazione.",
  cabName: "Nome",
  cabEmail: "Email",
  cabLocation: "Location (sezione ARRL/RSGB, se chiesta)",
  cabAddress: "Indirizzo",
  cabCity: "Città",
  cabState: "Provincia/Stato",
  cabPostcode: "CAP",
  cabCountry: "Paese",
  cabClub: "Club",
  cabOperators: "Operatori (vuoto = il tuo nominativo)",
  cabTransmitter: "Trasmettitori",
  cabPower: "Potenza",
  cabOperator: "Operatore",
  cabAssisted: "Assistito",
  cabStation: "Stazione",
  cabTime: "Tempo",
  cabOverlay: "Overlay",
  cabBand: "Banda",
  cabSoapbox: "Soapbox (commenti)",
  clusterNodesHint: "Si collega al primo nodo acceso; se non risponde passa da solo al successivo.",
  clusterName: "Nome",
  clusterAddress: "Indirizzo:porta",
  clusterUse: "Usa questo nodo",
  clusterUp: "Su",
  clusterDown: "Giù",
  clusterRemove: "Togli",
  cdResizeWidth: "Trascina per cambiare la larghezza (doppio clic: normale)",
  cdResizeSplit: "Trascina per dividere fra log e attività (doppio clic: metà)",
  autoSend: "AutoSend (RUN)",
  autoSendOff: "Spento",
  autoSendSuffix: "Alla prima lettera dopo il numero (come N1MM)",
  autoSendN: "Dopo {N} caratteri",
  autoSendHint: "Mentre scrivi il nominativo il keyer lo trasmette già; le lettere scritte dopo partono subito dietro. Invio manda solo lo scambio. Se correggi il nominativo dopo lo scambio, Invio lo ripete giusto prima del TU.",
  prefillHint: "Se il campo dello scambio ricevuto resta vuoto, si registra lo scambio previsto (in grigio): quello di un QSO precedente o la zona dal paese.",
  cdWorkedBands: "Bande già collegate",
  cdWorkedHere: "Già collegato su questa banda",
  cdPartials: "Nominativi simili",
  cdInLog: "Già nel log",
  cdBand: "Banda",
  cdLogTitle: "Log ({N})",
  cdSearch: "Cerca…",
  cdSent: "Inv.",
  cdRcvd: "Ric.",
  cdDelete: "Cancella QSO",
  cdDeleteSure: "Clicca ancora per cancellare",
  cdEditHint: "Clic: richiama · doppio clic: correggi",
  cdLogEmpty: "Nessun QSO ancora",
  cdActivity: "Attività {B}",
  cdAllBands: "Tutte",
  cdNeeded: "Da fare",
  cdConnect: "Collega",
  cdDisconnect: "Scollega",
  cdNeedCall: "Inserisci il tuo nominativo nella pagina Stazione",
  cdSpotter: "Da",
  cdNote: "Nota",
  cdSpotMult: "Nuovo moltiplicatore: clic per andarci",
  cdSpotNew: "Da collegare: clic per andarci",
  cdNoSpots: "Nessuno spot CW su questa banda",
  cdClusterOff: "DX cluster non collegato",
  cdClusterApp: "Il DX cluster funziona nell'app per Mac",
  cdCmdHint: "Comando al cluster (es. sh/dx 20)",
  // 2.0.1: Log e DX cluster anche nei QSO normali
  qdTitle: "Log QSO · DX cluster",
  qdButton: "Log/DX",
  qdShow: "Mostra Log e DX cluster",
  qdHide: "Nascondi Log e DX cluster",
  qdWorked: "GIÀ COLLEGATO {B}",
  qdNewCountry: "NUOVO PAESE",
  qdSpotNewCountry: "Paese nuovo: clic per andarci",
  clusterTitle: "DX cluster",
  clusterServer: "Server",
  clusterHost: "Indirizzo",
  clusterPort: "Porta",
  clusterCommands: "Comandi dopo l'accesso (separati da ;)",
  clusterAuto: "Collega all'avvio",
  clusterHint: "Gli spot CW compaiono nella finestra del contest: rossi = doppi, arancio = nuovo moltiplicatore, verdi = da fare. Un clic porta la radio sulla frequenza e mette il nominativo.",
};

const en: typeof it = {
  start: "Start",
  stop: "Stop",
  settings: "Settings",
  loadingModel: "Loading the model…",
  idle: "Stopped",
  listening: "Listening",
  listeningNrAll: "Listening, noise reduction on monitor and decoder",
  listeningNrListen: "Listening, noise reduction on monitor",
  audio: "Audio",
  input: "Input",
  inputAfterStart: "Available after you start",
  device: "Device",
  monitorOutput: "Monitor output",
  monitorNone: "None (muted)",
  noiseReduction: "Noise reduction",
  nrOff: "Off",
  nrListen: "Monitor only",
  nrAll: "Monitor + decoder",
  strength: "Strength",
  decoder: "Decoder",
  mode: "Mode",
  modeNormal: "Normal",
  engine: "Engine",
  bandwidth: "Bandwidth",
  logRstSent: "RST sent",
  logRstRcvd: "RST rcvd",
  logNote: "Note",
  logButton: "Log QSO",
  logDone: "Logged in {LOG}",
  logNotRunning: "{LOG} is not answering: is it running?",
  logError: "{LOG} error",
  logNeedCall: "Enter the callsign",
  radioNone: "Radio: start {LOG}",
  audioDenied:
    "Microphone access denied. Windows: Settings › Privacy & security › Microphone › turn on \"Let desktop apps access your microphone\".",
  audioBusy: "Audio input busy or unavailable: close programs using it in exclusive mode and try again.",
  audioNotFound: "No audio input found: connect the radio's USB audio interface and try again.",
  audioError: "Audio input error",
  logger: "Logging program",
  loggerProgram: "Program",
  loggerCustom: "Other (UDP)",
  loggerHost: "IP address",
  loggerQsoPort: "QSO port",
  loggerFormat: "QSO format",
  loggerFormatAdif: "ADIF",
  loggerFormatWsjtx: "WSJT-X (Logged ADIF)",
  loggerRadioPort: "Frequency port (RadioInfo)",
  loggerRemotePort: "Remote control port",
  loggerTest: "Test connection",
  loggerTestOk: "Connected",
  loggerTestRadio: "frequency received",
  loggerTestNoRadio: "no frequency received",
  loggerTestFail: "No answer",
  loggerOff: "0 = off",
  loggerHelp: {
    log4om:
      "In Log4OM: Settings › Program Configuration › Software integration › Connections. UDP inbound: add ADIF_MESSAGE on the QSO port (2234). Remote control: enable it on port 2241 (callsign, worked-before and frequency).",
    hrd: "In HRD Logbook: Tools › Configure › QSO Forwarding › UDP Receive, port 2333, pick the target log. Frequency: any program sending N1MM-style RadioInfo to port 12060.",
    n1mm: "N1MM Logger+ receives ADIF QSOs on port 2333. Frequency: Config › Configure Ports › Broadcast Data › Radio, address 127.0.0.1:12060.",
    custom:
      "ADIF over UDP (WSJT-X \"secondary UDP server\"): Log4OM, HRD, N1MM, Wavelog, GridTracker, UcxLog... Use the WSJT-X format for programs that read WSJT-X messages. Frequency: N1MM-style RadioInfo (DXLab Commander, Logger32, N1MM).",
  },
  workedBefore: {
    NotWorked: "New: never worked",
    Worked: "Worked before",
    WorkedSameBand: "Worked on this band",
    WorkedSameMode: "Worked in CW",
    WorkedSameEmissionType: "Worked in CW",
    WorkedSameBandMode: "Worked on this band in CW",
    WorkedSameBandEmissionType: "Worked on this band in CW",
  } as Record<string, string>,
  keyer: "CW keyer",
  keyerPort: "Serial port (radio's USB Standard port)",
  keyerLine: "Keying line",
  keyerConnect: "Connect",
  keyerDisconnect: "Disconnect",
  keyerRefresh: "Refresh ports",
  keyerNoPort: "No port",
  keyerHint:
    "FTDX101MP: pick the USB Standard port (not the Enhanced one used by {LOG}) and set PC KEYING = DTR and BK-IN on in the radio. IC-7300: pick the same port as the CAT (the radio has only one) and set USB Keying (CW) = DTR and BK-IN on in the radio.",
  keyerMyCall: "My callsign",
  keyerRst: "Report {RST}",
  keyerNr: "Serial {NR}",
  keyerMacros: "Messages F1-F6",
  keyerMacrosRun: "Contest messages RUN · {C}",
  keyerMacrosSp: "Contest messages S&P · {C}",
  keyerMacrosActive: "in use",
  keyerMacrosNormal: "F1-F6 messages outside contests",
  keyerMacrosReset: "Default",
  keyerMacrosRunHint: "Enter (ESM): F3 on the call, F4 on the exchange.",
  keyerMacrosSpHint: "Enter (ESM): F1 on the call, F2 on the exchange.",
  keyerContestMacroHint: "Extra placeholders in contests: {CQ} (CQ TEST, CQ CWT, CQ EU... depending on the contest) and {EXCH} (5NN + zone, serial, province...). The messages apply to all contests.",
  keyerMacroHint: "Placeholders: {MYCALL} {CALL} {RST} {NR}. Prosigns: <SK> <KN> <AR> <BT>.",
  keyerType: "Type and press Enter to send · Esc stops",
  keyerSend: "Send",
  keyerStop: "Stop",
  keyerCall: "Callsign",
  keyerOff: "Keyer not connected: open it in Settings › CW keyer",
  keyerTx: "TX",
  keyerError: "Port error",
  decoderModel: "Decoder model",
  modelOriginal: "Original DeepCW",
  modelContest: "Contest (retrained IU6CWS)",
  afc: "Automatic tuning (AFC)",
  pileupHint:
    "Pile-up: the bandwidth is the part of the waterfall to watch, centred on the CW pitch. Fast model = more stations at once; original or contest = more accurate but slower with many stations. AFC centres every station on its signal. Window: longer = slower waterfall and text readable for longer.",
  pileupSpan: "Pile-up bandwidth",
  pileupSpanAll: "All (100-2000 Hz)",
  modelPileupFast: "Fast pile-up (narrow)",
  afcPileupOn: "On: centres every station",
  afcPileupOff: "Off",
  afcOn: "On: follows the signal",
  afcOff: "Off: manual only",
  window: "Window",
  waterfallHint:
    "Click the waterfall to move the passband, scroll to fine-tune it.",
  appearance: "Appearance",
  language: "Language",
  waterfallHeight: "Waterfall height",
  low: "Low",
  medium: "Medium",
  high: "High",
  credit: "DeepCW and HamNoise © 2026",
  textSize: "Text size",
  textColor: "Text color",
  decodedText: "Decoded text",
  modeNormalShort: "Normal",
  colorNames: {
    cream: "Cream",
    white: "White",
    yellow: "Yellow",
    cyan: "Light blue",
    green: "Green",
    orange: "Orange",
    red: "Red",
    pink: "Pink",
    violet: "Violet",
  },
  smallerText: "Smaller text",
  largerText: "Larger text",
  copyText: "Copy text",
  copied: "Copied",
  clear: "Clear",
  emptyListening: "Listening. Decoded text will appear here.",
  emptyIdle:
    "Press Start and pick your radio's audio input. Decoded text will appear here.",
  // ---- 1.7.0
  meterSnr: "S/N",
  replay: "Replay 30 s",
  replayStop: "Stop replay",
  redecode: "Re-decode 30 s",
  redecodeTitle: "Re-decode of the last 30 s",
  redecodeCurrent: "Current model",
  redecodeAlt: "Other model",
  redecodeNarrow: "50 Hz filter",
  redecodeRunning: "Decoding…",
  redecodeEmpty: "(no text)",
  replayNoAudio: "No audio to replay yet",
  close: "Close",
  station: "Station and contest",
  locator: "My locator",
  rotor: "Rotator",
  rotorOn: "Use the rotator",
  rotorHost: "Address",
  rotorPort: "Port",
  rotorTest: "Read position",
  rotorAt: "Antenna at {A}°",
  rotorHint:
    "rotctld protocol (Hamlib). Radio Station Control: GS-232 bridge on the Mac, 127.0.0.1 port 4533. On Windows: Hamlib rotctld or a compatible program.",
  cwPitch: "Radio CW pitch (Hz)",
  sideband: "CW side",
  sidebandAuto: "Automatic (from mode)",
  sidebandUsb: "Upper (CW-U)",
  sidebandLsb: "Lower (CW-L / CW-R)",
  qsyHint:
    "Double-click a signal in the waterfall: the radio moves onto that station (zero beat) through {LOG}.",
  autoFill: "Fill callsign and report from the decoded text",
  esm: "Enter sends the right message (ESM)",
  esmHint:
    "Empty callsign: F1 (CQ). With a callsign: F3 (report). In the Nr rcvd field: F4 (TU) and log the QSO.",
  autoCqEvery: "Auto CQ: pause",
  seconds: "s",
  followWpm: "Keyer speed follows the station you hear",
  confidence: "Uncertain characters dimmed",
  waterfallStyle: "Waterfall style",
  waterfallSharp: "Sharp (thin lines)",
  waterfallClassic: "Classic",
  autoCorrect: "Fix run-together words and broken callsigns",
  autoCorrectHint: "Uses CW words, SCP and callsigns already heard: F5OKBF5OKB → F5OKB F5OKB, IU0 OYT → IU0OYT, 5NN T41 → 5NN 041.",
  lineBreaks: "New line with time when another station sends",
  lineBreaksHint: "Tells stations apart by CW tone, speed and weight; also starts a new line after a long pause.",
  lineStation: "Another station",
  linePause: "After a pause",
  lineRetune: "Frequency change",
  scp: "Callsign check (Super Check Partial)",
  scpInfo: "{N} callsigns · release {V}",
  scpUpdate: "Update SCP",
  scpUpdating: "Downloading…",
  scpUpdated: "Updated",
  scpFailed: "Download failed",
  newContest: "New contest (clear dupes)",
  newContestSure: "Sure? Click again",
  workedCount: "QSOs in this contest: {N}",
  updates: "Tell me when a new version is out",
  updateAvailable: "New version {V}",
  updateBannerTitle: "CW DECODER CONTEST {V} is out",
  updateBannerText: "You have {C}. Download the zip from the release page and replace the app: settings and logs are kept.",
  updateDownload: "Download",
  updateLater: "Later",
  updateSkip: "Skip this version",
  updateNotifyTitle: "CW DECODER CONTEST {V}",
  updateNotifyBody: "A new version is available. Click to open the download page.",
  coffee: "Buy me a Coffee",
  coffeeTitle: "Enjoying CW DECODER CONTEST? Buy me a coffee on Ko-fi (ko-fi.com/iu6cws)",
  dupe: "DUPE",
  scpUnknown: "not in SCP",
  scpMaybe: "Maybe",
  rotorTurn: "Turn",
  rotorLong: "Long",
  rotorTurning: "Turning the antenna to {A}°",
  rotorError: "Rotator: no answer",
  rotorMap: "Rotator map",
  rotorMapHint: "Click on the map: the antenna turns that way",
  rotorNoTarget: "No station",
  rotorNoLocator: "Enter your locator",
  rotorOffShort: "Rotator off (Station)",
  nrRcvd: "Nr rcvd",
  autoCq: "Auto CQ",
  zeroBeat: "Zero beat",
  qsyDone: "QSY to {F}",
  qsyFail: "QSY failed",
  qsyNoRadio: "Radio frequency unknown",
  followShort: "AUTO",
  followTitle: "Speed follows the station you hear",

  // ---- 1.9.0
  freqCaption: "Frequency",
  sMeterCaption: "S-meter",
  nrCaption: "HamNoise",
  nrOffShort: "Off",
  nrListenShort: "Monitor",
  nrAllShort: "+ Decoder",
  radioOff: "radio not connected",
  radioViaCat: "CAT",
  modeCaption: "Mode",
  pileupLabel: "Pile-up",
  tone: "Tone",
  searching: "searching…",
  lockTone: "Lock tone",
  lockToneOn: "Tone locked: automatic tuning (AFC) is off and the filter stays put. Click to unlock.",
  lockToneOff: "Automatic tuning (AFC) follows the signal. Click to lock the filter where it is.",
  tabAudio: "Audio",
  tabDecoder: "Decoder",
  tabRadio: "Radio",
  tabKeyer: "Keyer",
  tabStation: "Station",
  tabContest: "Contest",
  panelResize: "Drag to change the width (double-click: default)",
  tabAppearance: "Appearance",
  catTitle: "CAT control",
  catMode: "Connection",
  catOff: "Off",
  catSerial: "Serial port (direct)",
  catRigctld: "Hamlib rigctld (network)",
  catProtocol: "Radio type",
  catModel: "Radio model",
  catModelOther: "Other {B} radio",
  catModelHint: "{N} models listed: picking yours sets the speed, CI-V address and maximum power. With rigctld (Hamlib) any radio Hamlib knows works: pick one with the same command set.",
  protoYaesu: "Yaesu (FTDX101, FTDX10, FT-991A, FT-710…)",
  protoKenwood: "Kenwood / Elecraft",
  protoIcom: "Icom CI-V (IC-7300, IC-705, IC-7610…)",
  catPort: "Port",
  catBaud: "Speed (baud)",
  catCiv: "CI-V address (hex)",
  catHost: "Address",
  catTcpPort: "TCP port",
  catConnected: "Connected",
  catNotConnected: "Not connected",
  catNoPort: "— pick the port —",
  catPortOther: "Other port (type the path)…",
  catPortPath: "Port path",
  catPortPathHint: "For example MacLoggerDX's virtual port (/tmp/…) or a port not in the list.",
  catRts: "RTS line",
  catRtsLow: "Low (safe)",
  catRtsHigh: "High (radio CAT RTS menu on)",
  catHintSerial:
    "The speed must match the radio's CAT menu. FTDX101MP: USB \"Enhanced\" port (CAT); if {LOG} already uses it, pick rigctld. IC-7300: CI-V USB, address 94.",
  catHintRigctld:
    "Hamlib rigctld opens the CAT port once and shares it with several programs. Example: rigctld -m 1040 -r /dev/cu.SLAB_USBtoUART -s 38400",
  catHintUse: "With CAT: frequency and S-meter at the top, zero beat without going through the logger.",
  waterfallColors: "Colours",
  schemeClassic: "Classic",
  schemeAmber: "Amber",
  schemeGreen: "Green phosphor",
  schemeViridis: "Viridis",
  schemeGray: "Grey",
  theme: "Theme",
  themeNight: "Night",
  themeGreen: "Green phosphor",
  themeAmber: "Amber phosphor",
  themeDay: "Day (light)",
  confidenceStyle: "Uncertain characters",
  confDim: "Dimmed",
  confColor: "Coloured (yellow / red)",
  wizardTitle: "Welcome to CW DECODER CONTEST",
  wizardNext: "Next",
  wizardBack: "Back",
  wizardSkip: "Skip",
  wizardFinish: "Start",
  wizardStepLook: "Language and theme",
  wizardStepStation: "Your station",
  wizardStepRadio: "Radio",
  wizardStepAudio: "Audio",
  wizardStepReady: "Ready",
  wizardLookText: "Pick the language and the look. You can change them any time in Settings › Appearance.",
  wizardStationText: "Your callsign and locator are used by the keyer, the log, and the heading and distance of stations.",
  wizardRadioText: "How does CW DECODER CONTEST read the frequency? With CAT you also get the S-meter and zero beat goes straight to the radio.",
  wizardRadioLog: "From the logging program ({LOG})",
  wizardAudioText:
    "Press Start: macOS or Windows asks for microphone access. Then pick the radio's audio input (for example \"USB Audio CODEC\").",
  wizardAudioStart: "Start listening",
  wizardReadyText: "All set. A few handy shortcuts:",
  wizardTipPalette: "find a command or a setting",
  wizardTipClick: "click the waterfall: lock on a station · double-click: zero beat",
  wizardTipSettings: "opens and closes the settings",
  wizardAgain: "Run the setup guide again",
  paletteTitle: "Commands",
  palettePlaceholder: "Search a command…",
  paletteEmpty: "No commands",
  cmdStart: "Start / stop listening",
  cmdNormal: "Normal mode",
  cmdPileup: "Pile-up mode",
  cmdNrOff: "HamNoise off",
  cmdNrListen: "HamNoise monitor only",
  cmdNrAll: "HamNoise monitor + decoder",
  cmdSettings: "Open / close settings",
  cmdSettingsTab: "Settings: {T}",
  cmdZeroBeat: "Zero beat on the station",
  cmdLockTone: "Lock / unlock the tone",
  cmdCopy: "Copy the decoded text",
  cmdClear: "Clear the text",
  cmdTheme: "Theme: {T}",
  cmdScheme: "Waterfall colours: {T}",
  cmdWaterfallStyle: "Sharp / classic waterfall",
  cmdBandwidth: "Bandwidth {T}",
  cmdWindow: "Window {T}",
  cmdSessions: "Session log",
  cmdWizard: "Setup guide",
  sessions: "Session log",
  sessionsSave: "Save the decoded text in the log",
  sessionsHint: "One file per day, with UTC time and frequency on every line.",
  sessionsOpen: "Open log",
  sessionsFolder: "Open the folder",
  sessionsEmpty: "No saved sessions",

  // ---- 2.0.0: radio panel (CAT) and QSO log
  rpTitle: "Radio",
  rpNoCat: "CAT not connected",
  rpSetupCat: "Set up CAT",
  rpTheme: "Panel style",
  rpThemeYaesu: "Yaesu",
  rpThemeIcom: "Icom",
  rpThemeKenwood: "Kenwood",
  rpCollapse: "Collapse the radio panel",
  rpExpand: "Show the radio panel",
  rpBand: "Band",
  rpMode: "Mode",
  rpVfoSwap: "A/B",
  rpVfoSwapTitle: "Swap VFO A and B",
  rpVfoCopy: "A=B",
  rpVfoCopyTitle: "Copy VFO A to B",
  rpFilter: "Filter",
  rpNarrow: "NAR",
  rpWide: "WIDE",
  rpPower: "PWR",
  rpPowerTitle: "Power: mind the linear amplifier",
  rpAnt: "ANT",
  rpStep: "Step",
  rpKnobTitle: "Drag or scroll to tune. Click the step to change it.",
  rpCmdError: "Command failed",
  rpSplit: "SPLIT",
  rpSplitTitle: "SPLIT: listen on VFO A, transmit on VFO B",
  rpUpTitle: "Transmit {N} kHz up from the listening frequency (VFO B = A + {N} kHz, SPLIT on)",
  rpTxFreq: "TX",
  rpKnobVfo: "The knob moves VFO A (listening) or VFO B (transmitting in SPLIT)",
  rpRadios: "Radios",
  rpRadio: "Radio",
  rpRadioNew: "Radio {N}: not used yet. Pick it, then set CAT, audio devices and keyer: they will be remembered.",
  rpModelTitle: "Double-click to type your radio's model",
  rpRx: "RX",
  rpTx: "TX",
  rpRxTitle: "Receiving",
  rpTxTitle: "Transmitting: the meter shows output power (PO)",
  qlTitle: "QSO log",
  qlFile: "Save QSOs to a local ADIF file",
  qlFileHint: "Every logged QSO also goes into this file, ready to import into LoTW, QRZ, Club Log or another log.",
  qlOpen: "Show the file",
  qlCount: "{N} QSOs in the file",
  qlUdp: "Also send QSOs via UDP",
  qlUdpHint: "A second destination besides {LOG}. WSJT-X (port 2237) for MacLoggerDX, GridTracker, JTAlert; ADIF for Log4OM, N1MM, HRD.",
  qlHost: "Address",
  qlPort: "UDP port",
  qlFormat: "Format",
  qlFormatWsjtx: "WSJT-X (Logged ADIF)",
  qlFormatAdif: "ADIF text",
  qlSavedFile: "ADIF file",
  onTitle: "QRZ.com and LoTW",
  onQrzHint: "Callsign lookup with the QRZ XML service (full data only with an XML subscription). Password and key stay on the Mac, encrypted.",
  onQrzUser: "QRZ username",
  onQrzPass: "QRZ password",
  onQrzLookup: "Look up the call on QRZ",
  onQrzKey: "QRZ logbook API key",
  onQrzKeyHint: "On qrz.com: My Logbook → Settings → API Key. Needs a QRZ subscription.",
  onQrzUpload: "Send every QSO to the QRZ logbook",
  onSaved: "saved",
  onNotSaved: "not set",
  onTest: "Test QRZ",
  onLotwHint: "LoTW goes through TQSL (TrustedQSL): you need your callsign certificate and a Station Location created in TQSL.",
  onTqsl: "TQSL",
  onTqslMissing: "not found",
  onTqslPick: "Choose TQSL…",
  onLotwLocation: "TQSL Station Location (exact name)",
  onLotwAuto: "Upload every QSO to LoTW right after logging",
  onLotwUploadContest: "Upload the contest log",
  onLotwUploadFile: "Upload an ADIF file…",
  onLotwRunning: "TQSL is uploading…",
  onLotwDone: "LoTW: {M}",
  onLotwError: "LoTW: {M}",
  onQrzSaved: "QRZ",
  onQrzFailed: "QRZ did not take the QSO: {E}",
  qrzUsesLotw: "uses LoTW",
  qlSavedUdp: "UDP",
  qlLoggerMissing: "{LOG} did not answer",
  loggerLinkOn: "{LOG} connected: click to disconnect (QSOs go only to the ADIF file and UDP)",
  loggerLinkOff: "{LOG} disconnected: click to reconnect",
  loggerOffNote: "{LOG} disconnected",
  // ---- 2.0.0: contest
  contestTitle: "CW contest",
  contestPick: "Contest",
  contestNone: "None (normal QSOs)",
  contestHint: "With a contest picked, F1-F6 become CQ TEST, my call, exchange, TU, his call, AGN?. Enter (ESM) sends the exchange, then TU, and logs. The received exchange is read from the decoded text.",
  contestRules: "Always check this year's rules on the organizers' website.",
  contestSent: "Exchange you send",
  contestCqZone: "CQ zone",
  contestItuZone: "ITU zone",
  contestProvince: "Province (code)",
  contestPower: "Power",
  contestAge: "Age",
  contestYear: "Year first licensed (2 digits)",
  contestName: "Name",
  contestMember: "CWops number (empty if not a member)",
  contestPrefix: "Country prefix",
  contestCut: "Cut numbers (001 → TT1)",
  contestStats: "{N} QSOs in the contest · {R10}/h last 10 min · {R60} last hour",
  contestNew: "New contest",
  contestNewSure: "Sure? Clears the contest log and resets the serial to 001",
  contestExport: "Save Cabrillo",
  contestExported: "Saved: {F}",
  contestDupe: "DUPE {B}",
  contestFolder: "Contest log folder",
  contestFolderPick: "Choose folder…",
  contestFolderOpen: "Open",
  contestFolderDefault: "Default",
  contestFiles: "Files: {A} (ADIF, updated on every QSO) and {C} (Cabrillo)",
  contestExportAdif: "Save ADIF",
  contestAutoAdif: "Update the ADIF file on every QSO",
  cdRunHint: "RUN: you call CQ. Enter on the call sends call + exchange, Enter on the exchange sends TU and logs.",
  cdSpHint: "S&P: search and pounce. Enter on the call sends your call, Enter on the exchange sends the exchange and logs.",
  cdRateHint: "Contest QSOs · rate of the last 10 minutes (QSOs/hour) · QSOs in the last hour",
  cdNewMult: "NEW MULT {M}",
  cdNewQso: "NEW",
  cdN1Hint: "N+1: differs by one letter. Check your copy.",
  myDataTitle: "My exchange data",
  myDataHint: "Shared by all contests; the ones the chosen contest needs are highlighted.",
  myBirthDate: "Birth date (age: {A})",
  myLicenseDate: "First licensed (year: {Y})",
  cabTitle: "Cabrillo header",
  cabHint: "Goes into the Cabrillo file for the sponsor. The grid comes from the Station page.",
  cabName: "Name",
  cabEmail: "Email",
  cabLocation: "Location (ARRL/RSGB section, if asked)",
  cabAddress: "Address",
  cabCity: "City",
  cabState: "State/Province",
  cabPostcode: "Postal code",
  cabCountry: "Country",
  cabClub: "Club",
  cabOperators: "Operators (empty = your call)",
  cabTransmitter: "Transmitter",
  cabPower: "Power",
  cabOperator: "Operator",
  cabAssisted: "Assisted",
  cabStation: "Station",
  cabTime: "Time",
  cabOverlay: "Overlay",
  cabBand: "Band",
  cabSoapbox: "Soapbox",
  clusterNodesHint: "Connects to the first enabled node; if it does not answer, it moves to the next one by itself.",
  clusterName: "Name",
  clusterAddress: "Address:port",
  clusterUse: "Use this node",
  clusterUp: "Up",
  clusterDown: "Down",
  clusterRemove: "Remove",
  cdResizeWidth: "Drag to change the width (double-click: default)",
  cdResizeSplit: "Drag to split between log and activity (double-click: half)",
  autoSend: "AutoSend (RUN)",
  autoSendOff: "Off",
  autoSendSuffix: "At the first letter after the digit (like N1MM)",
  autoSendN: "After {N} characters",
  autoSendHint: "While you type the call the keyer already sends it; letters typed later follow right behind. Enter sends only the exchange. If you correct the call after the exchange, Enter repeats it right before TU.",
  prefillHint: "If the received exchange field is left empty, the expected exchange (in grey) is logged: the one from an earlier QSO or the zone from the country.",
  cdWorkedBands: "Bands already worked",
  cdWorkedHere: "Already worked on this band",
  cdPartials: "Similar calls",
  cdInLog: "Already in the log",
  cdBand: "Band",
  cdLogTitle: "Log ({N})",
  cdSearch: "Search…",
  cdSent: "Sent",
  cdRcvd: "Rcvd",
  cdDelete: "Delete QSO",
  cdDeleteSure: "Click again to delete",
  cdEditHint: "Click: recall · double-click: correct",
  cdLogEmpty: "No QSOs yet",
  cdActivity: "Activity {B}",
  cdAllBands: "All",
  cdNeeded: "Needed",
  cdConnect: "Connect",
  cdDisconnect: "Disconnect",
  cdNeedCall: "Enter your callsign on the Station page",
  cdSpotter: "By",
  cdNote: "Note",
  cdSpotMult: "New multiplier: click to go there",
  cdSpotNew: "Needed: click to go there",
  cdNoSpots: "No CW spots on this band",
  cdClusterOff: "DX cluster not connected",
  cdClusterApp: "The DX cluster works in the Mac app",
  cdCmdHint: "Cluster command (e.g. sh/dx 20)",
  // 2.0.1: Log and DX cluster in normal QSO mode too
  qdTitle: "QSO log · DX cluster",
  qdButton: "Log/DX",
  qdShow: "Show Log and DX cluster",
  qdHide: "Hide Log and DX cluster",
  qdWorked: "WORKED {B}",
  qdNewCountry: "NEW COUNTRY",
  qdSpotNewCountry: "New country: click to go there",
  clusterTitle: "DX cluster",
  clusterServer: "Server",
  clusterHost: "Address",
  clusterPort: "Port",
  clusterCommands: "Commands after login (separated by ;)",
  clusterAuto: "Connect at startup",
  clusterHint: "CW spots show in the contest window: red = dupes, orange = new multiplier, green = needed. One click tunes the radio there and fills in the call.",
};

export const STRINGS: Record<Language, typeof it> = { it, en };

export type KeyerPortInfo = {
  path: string;
  manufacturer: string;
  serialNumber: string;
};

export type KeyerStatus = {
  busy: boolean;
  pending: string;
  sent: number;
  wpm: number;
  port: string | null;
  line: "dtr" | "rts";
};

export type KeyerBridge = {
  listPorts: () => Promise<KeyerPortInfo[]>;
  open: (path: string, line: "dtr" | "rts") => Promise<{ ok: boolean; error?: string }>;
  close: () => Promise<void>;
  send: (text: string) => Promise<boolean>;
  stop: () => Promise<void>;
  setWpm: (wpm: number) => Promise<number>;
  status: () => Promise<KeyerStatus | null>;
  onStatus: (callback: (status: KeyerStatus) => void) => () => void;
};

export type MldxRadio = {
  mhz: number;
  band: string;
  mode: string;
  source: "udp" | "applescript" | "log4om";
  app?: string;
  at: number;
};

export type MldxResult = {
  ok: boolean;
  error?: string;
  /** 2.0.0: dove è finito il QSO (null = destinazione spenta). */
  logger?: boolean;
  loggerError?: string;
  file?: boolean | null;
  udp?: boolean | null;
  /** QRZ Logbook e LoTW (2.0.0). lotw "pending": TQSL sta caricando. */
  qrz?: boolean | null;
  qrzError?: string;
  lotw?: "pending" | null;
};

export type OnlineConfig = {
  qrzUser: string;
  qrzLookup: boolean;
  qrzUpload: boolean;
  tqslPath: string;
  lotwLocation: string;
  lotwAuto: boolean;
  hasQrzPassword: boolean;
  hasQrzKey: boolean;
  tqslFound: string;
  error?: string;
};
export type QrzInfo = {
  ok: boolean;
  error?: string;
  call?: string;
  name?: string;
  city?: string;
  state?: string;
  country?: string;
  grid?: string;
  cqZone?: string;
  ituZone?: string;
  lotw?: boolean | null;
  eqsl?: boolean | null;
  qslMgr?: string;
  limited?: boolean;
};
export type LotwResult = { ok: boolean; code?: number; message?: string; detail?: string; error?: string; call?: string };
export type OnlineBridge = {
  getConfig: () => Promise<OnlineConfig | null>;
  setConfig: (patch: Partial<OnlineConfig> & { qrzPassword?: string; qrzKey?: string }) => Promise<OnlineConfig | null>;
  qrzLookup: (call: string) => Promise<QrzInfo>;
  qrzTest: () => Promise<{ login: { ok: boolean; info?: string; error?: string }; logbook: { ok: boolean; info?: string; error?: string } } | null>;
  pickTqsl: () => Promise<OnlineConfig | null>;
  lotwUpload: (file?: string) => Promise<LotwResult>;
  onLotw: (callback: (r: LotwResult) => void) => () => void;
};

export type QsoData = {
  call: string;
  rstSent: string;
  rstRcvd: string;
  note: string;
  myCall?: string;
  /** Numero progressivo inviato e ricevuto (contest). */
  nrSent?: string;
  nrRcvd?: string;
  /** ADIF CONTEST_ID del contest in corso (2.0.0). */
  contestId?: string;
};

export type MldxBridge = {
  radio: () => Promise<MldxRadio | null>;
  lookup: (call: string) => Promise<MldxResult>;
  log: (qso: QsoData) => Promise<MldxResult>;
  /** Sposta la radio (Hz) tramite il programma di log, se lo permette. */
  qsy?: (hz: number, mode: string) => Promise<MldxResult>;
  /** Collegamento acceso/spento (2.0.0). */
  getEnabled?: () => Promise<boolean | null>;
  setEnabled?: (on: boolean) => Promise<boolean | null>;
  on: (
    channel: "mldx:radio" | "mldx:lookup" | "mldx:logged" | "mldx:enabled",
    callback: (payload: never) => void,
  ) => () => void;
};

export type LoggerPreset = "log4om" | "hrd" | "n1mm" | "custom";

export type LoggerConfig = {
  preset: LoggerPreset;
  name: string;
  host: string;
  qsoPort: number;
  qsoFormat: "adif" | "wsjtx";
  radioPort: number;
  remotePort: number;
  myCall: string;
  presets?: Record<LoggerPreset, Omit<LoggerConfig, "preset" | "myCall" | "presets">>;
};

export type LoggerBridge = {
  getConfig: () => Promise<LoggerConfig | null>;
  setConfig: (config: Partial<LoggerConfig>) => Promise<LoggerConfig | null>;
  test: () => Promise<{ ok: boolean; remote: boolean | null; radio: boolean }>;
  onConfig: (callback: (config: LoggerConfig) => void) => () => void;
};

export type RotorBridge = {
  turn: (host: string, port: number, azimuth: number) => Promise<MldxResult>;
  position: (host: string, port: number) => Promise<{ ok: boolean; azimuth?: number; error?: string }>;
};

export type DxBridge = {
  scpText: () => Promise<string | null>;
  scpUpdate: () => Promise<{ ok: boolean; text?: string; error?: string }>;
};

export type UpdateBridge = {
  check: () => Promise<{ available: boolean; version: string; url: string; current: string; notes?: string } | null>;
};

export type CatMode = "off" | "serial" | "rigctld";
export type CatProtocol = "yaesu" | "kenwood" | "icom";

export type CatConfig = {
  mode: CatMode;
  protocol: CatProtocol;
  path: string;
  baud: number;
  civAddr: string;
  host: string;
  port: number;
  rts?: "low" | "high";
  /** Modello scelto dalla lista (2.0.0). */
  model?: string;
  maxPower?: number;
  faDigits?: 8 | 9;
};

export type CatState = {
  connected: boolean;
  mhz: number | null;
  mode: string;
  /** S-meter in dB rispetto a S9 (S0 = -54, S9+60 = 60). */
  sDb: number | null;
  error: string;
  at: number;
  via: CatMode;
  // pannello radio (2.0.0): null = la radio non lo dice
  protocol?: CatProtocol;
  mhzB?: number | null;
  vfo?: "A" | "B";
  power?: number | null;
  powerUnit?: "W" | "%";
  antenna?: number | null;
  narrow?: boolean | null;
  filter?: number | null;
  widthHz?: number | null;
  /** In trasmissione (dal CAT) e potenza in uscita in % del fondo scala PO. */
  tx?: boolean;
  po?: number | null;
  model?: string;
  maxPower?: number;
  /** SPLIT acceso (ascolto su A, trasmissione su B); null = non si sa. */
  split?: boolean | null;
  /** Lettura grezza dello S-meter e del PO (controllo). */
  sRaw?: number;
  poRaw?: number;
};

export type CatCommand =
  | { type: "band"; band: string; hz?: number }
  | { type: "mode"; mode: "CW" | "CW-R" | "USB" | "LSB" | "AM" | "FM" }
  | { type: "tune"; deltaHz: number }
  | { type: "swap" }
  | { type: "aeqb" }
  | { type: "split"; on: boolean }
  | { type: "splitUp"; deltaHz: number }
  | { type: "tuneB"; deltaHz: number }
  | { type: "filter"; value: number | "narrow" | "wide" }
  | { type: "power"; value: number }
  | { type: "antenna"; value: number };

export type QsoLogConfig = {
  fileEnabled: boolean;
  filePath: string;
  file: string;
  udpEnabled: boolean;
  udpHost: string;
  udpPort: number;
  udpFormat: "wsjtx" | "adif";
  count: number;
};

export type ClusterSpot = { spotter: string; khz: number; call: string; comment: string; utc: string; at: number };
export type ClusterState = { connected: boolean; connecting: boolean; host: string; port: number; error: string; name?: string };
export type ClusterBridge = {
  connect: (config: { nodes: { name: string; host: string; port: number }[]; call: string; commands?: string[] }) => Promise<{ ok: boolean; error?: string }>;
  disconnect: () => Promise<boolean>;
  send: (text: string) => Promise<boolean>;
  snapshot: () => Promise<{ state: ClusterState; spots: ClusterSpot[]; lines: string[] } | null>;
  onSpot: (callback: (spot: ClusterSpot) => void) => () => void;
  onState: (callback: (state: ClusterState) => void) => () => void;
  onLine: (callback: (line: string) => void) => () => void;
};

export type ContestBridge = {
  getFolder: () => Promise<string | null>;
  pickFolder: () => Promise<string | null>;
  resetFolder: () => Promise<string | null>;
  openFolder: () => Promise<boolean>;
  saveText: (name: string, text: string, reveal?: boolean) => Promise<{ ok: boolean; file?: string; error?: string }>;
};

export type QsoLogBridge = {
  getConfig: () => Promise<QsoLogConfig | null>;
  setConfig: (config: Partial<QsoLogConfig>) => Promise<QsoLogConfig | null>;
  openFolder: () => Promise<boolean>;
};

export type CatBridge = {
  getConfig: () => Promise<CatConfig | null>;
  setConfig: (config: Partial<CatConfig>) => Promise<CatConfig | null>;
  state: () => Promise<CatState | null>;
  qsy: (hz: number) => Promise<MldxResult>;
  command?: (command: CatCommand) => Promise<MldxResult>;
  onState: (callback: (state: CatState) => void) => () => void;
};

export type SessionBridge = {
  append: (text: string) => Promise<boolean>;
  list: () => Promise<{ name: string; size: number; mtime: number }[]>;
  read: (name: string) => Promise<string>;
  openFolder: () => Promise<boolean>;
};

declare global {
  interface Window {
    deepcw?: {
      cat?: CatBridge;
      qsolog?: QsoLogBridge;
      contest?: ContestBridge;
      cluster?: ClusterBridge;
      online?: OnlineBridge;
      session?: SessionBridge;
      setLanguage: (language: Language) => void;
      onLanguage: (callback: (language: string) => void) => () => void;
      keyer?: KeyerBridge;
      mldx?: MldxBridge;
      logger?: LoggerBridge;
      rotor?: RotorBridge;
      dx?: DxBridge;
      update?: UpdateBridge;
    };
  }
}
