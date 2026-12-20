// Controllo CAT della radio per CW DECODER (IU6CWS 1.9.0, pannello radio 2.0.0).
// Legge frequenza, modo e S-meter e sposta la frequenza (battimento zero).
// 2.0.0: legge anche VFO B, potenza, antenna e filtro, e comanda banda, modo,
// VFO A/B, filtro, potenza e antenna dal pannello radio (metodo command()).
//
// Comandi del pannello per protocollo:
//   Yaesu (FTDX101): BSnn; banda (band stack)  MD0x; modo  SV; scambia A/B
//     AB; A=B  NA0x; filtro stretto  PCnnn; potenza W  AN0n; antenna
//   Kenwood (TS-590): MDx; modo  FR/FT0-1 VFO  VV; A=B  FWnnnn; larghezza CW
//     PCnnn; potenza W  ANn99; antenna
//   Icom CI-V (IC-7300): 06 modo+filtro (FIL1-3)  07 B0 scambia  07 A0 A=B
//     25 01 VFO B  14 0A potenza 0-255  12 antenna
//   rigctld: M modo larghezza  G XCHG / G CPY  L RFPOWER  Y antenna
//
// RX/TX e potenza in uscita (2.0.0), letti ogni 0,5 s:
//   Yaesu TX; → TX0 ricezione, TX1/TX2 trasmissione; in TX RM5; → strumento PO 0-255
//   Kenwood IF; → carattere 28 = 0 RX / 1 TX; in TX SM0; dà la potenza (0-30)
//   Icom 1C 00 → 00 RX / 01 TX; in TX 15 11 → PO 0000-0255 (0213 = 100%)
//   rigctld: t → 0/1; in TX l RFPOWER_METER → 0-1
//
// Tre modi di collegarsi:
// - "serial", protocollo Yaesu (FTDX101, FTDX10, FT-991A, FT-710, FT-891...):
//     FA; → FA014025000;   MD0; → MD03;   SM0; → SM0123;   FA014025000; imposta
// - "serial", protocollo Kenwood (TS-590, TS-890, Elecraft...):
//     FA; → FA00014025000;  MD; → MD3;   SM0; → SM00015;
// - "serial", protocollo Icom CI-V (IC-7300, IC-705, IC-7610, IC-9700...):
//     FE FE <radio> E0 03 FD → frequenza in BCD, 04 → modo, 15 02 → S-meter,
//     05 + frequenza → imposta. Accetta anche i messaggi "transceive" (00, 01).
// - "rigctld": Hamlib in rete (porta 4532): f, m, "l STRENGTH", F <Hz>.
//   Serve quando la porta CAT è già usata da un altro programma (MacLoggerDX,
//   Log4OM...): rigctld la apre una volta sola e la condivide.
//
// Aprendo la porta seriale DTR e RTS vengono abbassati subito: su molte radio
// quelle linee sono PTT o tasto e la radio andrebbe in trasmissione.
"use strict";

const net = require("node:net");
const fs = require("node:fs");

const DEFAULT_CONFIG = {
  mode: "off", // off | serial | rigctld
  protocol: "yaesu", // yaesu | kenwood | icom
  path: "",
  baud: 38400,
  civAddr: "94", // IC-7300
  host: "127.0.0.1",
  port: 4532,
  rts: "low", // low | high (menu CAT RTS della FTDX101 ecc.)
  // modello scelto dalla lista (2.0.0): nome, potenza massima e cifre di FA
  model: "",
  maxPower: 200, // W: tetto dei pulsanti potenza (FTDX101MP 200, FTDX101D 100...)
  faDigits: 9, // Yaesu: 9 cifre (FTDX101, FT-991...) o 8 (FTDX3000, FT-950...)
};

// 100 ms (2.0.0): lo strumento si aggiorna 10 volte al secondo. Le domande
// alla radio non si accodano: se la radio non ha ancora risposto a
// MAX_INFLIGHT domande, quel giro si salta (prima la coda cresceva e lo
// S-meter arrivava con secondi di ritardo).
const TICK_MS = 100;
const MAX_INFLIGHT = 2;
const INFLIGHT_RESET_MS = 600;

// Frequenza CW di partenza per banda, quando la radio non ha il "band stack".
const BAND_CW_HZ = {
  "160M": 1820000, "80M": 3525000, "60M": 5351500, "40M": 7025000, "30M": 10115000, "20M": 14025000,
  "17M": 18075000, "15M": 21025000, "12M": 24905000, "10M": 28025000, "6M": 50090000,
};
// Yaesu BS (band select): codice di ogni banda (FTDX101, FTDX10, FT-991, FT-710...)
const YAESU_BAND = {
  "160M": "00", "80M": "01", "60M": "02", "40M": "03", "30M": "04", "20M": "05",
  "17M": "06", "15M": "07", "12M": "08", "10M": "09", "6M": "10",
};
// Modo dal pannello → codice della radio
const PANEL_MODES = ["CW", "CW-R", "USB", "LSB", "AM", "FM"];
const YAESU_SET = { CW: "3", "CW-R": "7", USB: "2", LSB: "1", AM: "5", FM: "4" };
const KENWOOD_SET = { CW: "3", "CW-R": "7", USB: "2", LSB: "1", AM: "5", FM: "4" };
const ICOM_SET = { CW: 0x03, "CW-R": 0x07, USB: 0x01, LSB: 0x00, AM: 0x02, FM: 0x05 };
const HAMLIB_SET = { CW: "CW", "CW-R": "CWR", USB: "USB", LSB: "LSB", AM: "AM", FM: "FM" };
// Larghezze CW proposte (Kenwood FW, rigctld)
const CW_WIDTHS = [50, 100, 250, 500, 1000, 2400];
const LOST_AFTER_MS = 3000;

// ------------------------------------------------------------ modi radio
const YAESU_MODES = {
  1: "LSB", 2: "USB", 3: "CW-U", 4: "FM", 5: "AM", 6: "RTTY-L", 7: "CW-L", 8: "DATA-L",
  9: "RTTY-U", A: "DATA-FM", B: "FM-N", C: "DATA-U", D: "AM-N", E: "PSK", F: "DATA-FM-N",
};
const KENWOOD_MODES = { 1: "LSB", 2: "USB", 3: "CW", 4: "FM", 5: "AM", 6: "FSK", 7: "CW-R", 9: "FSK-R" };
const ICOM_MODES = { 0: "LSB", 1: "USB", 2: "AM", 3: "CW", 4: "RTTY", 5: "FM", 6: "WFM", 7: "CW-R", 8: "RTTY-R", 0x17: "DV" };

// ------------------------------------------------------------ S-meter
/**
 * S-meter grezzo → dB rispetto a S9 (S9 = 0, S0 = -54, S9+60 = +60).
 * Ogni radio ha la sua scala: punto di S9 e fondo scala.
 */
function rawToDb(raw, s9, full) {
  if (!Number.isFinite(raw)) return null;
  if (raw <= s9) return -54 + (raw / s9) * 54;
  return Math.min(60, ((raw - s9) / (full - s9)) * 60);
}
const SMETER_SCALE = { yaesu: [128, 255], kenwood: [15, 30], icom: [120, 241] };

// ------------------------------------------------------------ Icom CI-V
const bcdToNumber = (bytes) => {
  // little-endian, due cifre per byte (frequenza) — la cifra bassa nel nibble basso
  let value = 0;
  let mult = 1;
  for (const b of bytes) {
    value += (b & 0x0f) * mult;
    mult *= 10;
    value += ((b >> 4) & 0x0f) * mult;
    mult *= 10;
  }
  return value;
};
const numberToBcd = (value, nBytes) => {
  const out = [];
  let v = Math.round(value);
  for (let i = 0; i < nBytes; i++) {
    const lo = v % 10;
    v = Math.floor(v / 10);
    const hi = v % 10;
    v = Math.floor(v / 10);
    out.push((hi << 4) | lo);
  }
  return out;
};
/** S-meter Icom: due byte BCD big-endian, 0000-0255. */
const icomMeter = (b0, b1) => ((b0 >> 4) * 1000 + (b0 & 15) * 100 + (b1 >> 4) * 10 + (b1 & 15));

class RigCat {
  /**
   * @param {(state: object) => void} emit stato verso la pagina
   * @param {string} configPath file JSON delle impostazioni
   * @param {() => string|null} busyPath porta già usata dal keyer, da non aprire
   */
  constructor(emit, configPath, busyPath = () => null) {
    this.emit = emit;
    this.configPath = configPath;
    this.busyPath = busyPath;
    this.config = this.loadConfig();
    this.port = null;
    this.socket = null;
    this.timer = null;
    this.tick = 0;
    this.inflight = 0; // domande inviate senza risposta
    this.waiting = []; // altre domande (frequenza, modo...) in attesa del loro turno
    this.meterTurn = true; // a turno: strumento, poi una domanda in attesa
    this.lastReplyAt = 0;
    this.buffer = "";
    this.bytes = [];
    this.lineQueue = [];
    this.state = this.emptyState();
  }

  emptyState() {
    return {
      connected: false, mhz: null, mode: "", sDb: null, error: "", at: 0, via: this.config.mode,
      protocol: this.config.protocol,
      // pannello radio (2.0.0): null = la radio non lo dice
      mhzB: null, vfo: "A", power: null, powerUnit: this.config.protocol === "icom" || this.config.mode === "rigctld" ? "%" : "W",
      antenna: null, narrow: null, filter: null, widthHz: null,
      // SPLIT (2.0.0): null = la radio non lo dice
      split: null,
      // trasmissione e potenza in uscita (% del fondo scala dello strumento PO)
      tx: false, po: null,
      model: this.config.model, maxPower: this.config.maxPower,
    };
  }

  loadConfig() {
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(this.configPath, "utf8")) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  getConfig() {
    return { ...this.config };
  }

  async setConfig(next) {
    const c = { ...this.config, ...(next ?? {}) };
    c.mode = ["off", "serial", "rigctld"].includes(c.mode) ? c.mode : "off";
    c.protocol = ["yaesu", "kenwood", "icom"].includes(c.protocol) ? c.protocol : "yaesu";
    c.baud = [4800, 9600, 19200, 38400, 57600, 115200].includes(Number(c.baud)) ? Number(c.baud) : 38400;
    c.civAddr = /^[0-9a-fA-F]{1,2}$/.test(String(c.civAddr)) ? String(c.civAddr).toUpperCase() : "94";
    c.port = Math.max(1, Math.min(65535, Number(c.port) || 4532));
    c.host = String(c.host || "127.0.0.1").trim().slice(0, 100);
    c.path = String(c.path || "").trim();
    c.rts = c.rts === "high" ? "high" : "low";
    c.model = String(c.model ?? "").replace(/[^A-Za-z0-9 ._()+/-]/g, "").slice(0, 40);
    c.maxPower = Math.max(5, Math.min(500, Math.round(Number(c.maxPower)) || 200));
    c.faDigits = Number(c.faDigits) === 8 ? 8 : 9;
    this.config = c;
    try {
      fs.writeFileSync(this.configPath, JSON.stringify(c, null, 2));
    } catch {
      /* non indispensabile */
    }
    await this.restart();
    return this.getConfig();
  }

  update(patch) {
    this.state = { ...this.state, ...patch, via: this.config.mode };
    this.emit(this.state);
  }

  // -------------------------------------------------------- avvio/arresto
  async start() {
    await this.restart();
  }

  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const port = this.port;
    this.port = null;
    if (port?.isOpen) {
      await new Promise((resolve) => port.set({ dtr: false, rts: false }, () => port.close(() => resolve())));
    }
    if (this.socket) this.socket.destroy();
    this.socket = null;
    this.lineQueue = [];
    this.buffer = "";
    this.bytes = [];
  }

  async restart() {
    await this.stop();
    this.state = this.emptyState();
    this.emit(this.state);
    const c = this.config;
    if (c.mode === "serial") await this.openSerial();
    else if (c.mode === "rigctld") this.openRigctld();
    if (c.mode !== "off") {
      this.timer = setInterval(() => this.poll(), TICK_MS);
    }
  }

  async openSerial() {
    const c = this.config;
    if (!c.path) return this.update({ error: "nessuna porta" });
    if (this.busyPath() && this.busyPath() === c.path) {
      return this.update({ error: "porta già usata dal keyer" });
    }
    let SerialPort;
    try {
      SerialPort = require("serialport").SerialPort;
    } catch (e) {
      return this.update({ error: String(e?.message ?? e) });
    }
    const port = new SerialPort({
      path: c.path,
      baudRate: c.baud,
      autoOpen: false,
      hupcl: false,
      stopBits: c.protocol === "yaesu" ? 2 : 1,
    });
    try {
      await new Promise((resolve, reject) => port.open((err) => (err ? reject(err) : resolve())));
      // aprendo la porta DTR/RTS si alzano: abbassare subito DTR (PTT/tasto su molte radio).
      // RTS resta alto solo se richiesto (menu CAT RTS della radio). Su una porta virtuale
      // (pty) il comando può fallire: non è un errore.
      await new Promise((resolve) => port.set({ dtr: false, rts: c.rts === "high" }, () => resolve()));
    } catch (e) {
      return this.update({ error: String(e?.message ?? e) });
    }
    port.on("data", (chunk) => this.onSerialData(chunk));
    port.on("error", (e) => this.update({ error: String(e?.message ?? e) }));
    port.on("close", () => {
      if (this.port === port) {
        this.port = null;
        this.update({ connected: false, error: "porta chiusa" });
      }
    });
    this.port = port;
  }

  openRigctld() {
    const c = this.config;
    const socket = net.createConnection({ host: c.host, port: c.port });
    socket.setNoDelay(true);
    socket.on("data", (chunk) => this.onRigctldData(chunk.toString("utf8")));
    socket.on("error", (e) => this.update({ connected: false, error: String(e?.message ?? e) }));
    socket.on("close", () => {
      if (this.socket === socket) {
        this.socket = null;
        this.update({ connected: false });
        // riprova fra qualche secondo (rigctld avviato dopo)
        setTimeout(() => {
          if (this.config.mode === "rigctld" && !this.socket && this.timer) this.openRigctld();
        }, 3000);
      }
    });
    this.socket = socket;
  }

  // -------------------------------------------------------- interrogazioni
  poll() {
    this.tick += 1;
    const { mode, protocol } = this.config;
    // salute del collegamento
    if (this.state.connected && Date.now() - this.state.at > LOST_AFTER_MS) {
      this.update({ connected: false, error: "la radio non risponde" });
    }
    const k = this.tick;
    const tx = this.state.tx;
    // un giro ogni 100 ms: lo strumento sempre, il resto più di rado
    const txPoll = k % 3 === 0; // 0,3 s
    const freq = k % 4 === 1; // 0,4 s
    const md = k % 10 === 2; // 1 s
    const vfoB = k % 20 === 7; // 2 s
    const pwr = k % 40 === 13; // 4 s
    const ant = k % 40 === 33;
    const fil = k % 40 === 23;
    if (mode === "rigctld") {
      if (!this.socket || this.lineQueue.length > 2) return;
      this.rig(tx ? "l RFPOWER_METER" : "l STRENGTH", 1);
      if (txPoll) this.rig("t", 1);
      if (freq) this.rig("f", 1);
      if (md) this.rig("m", 2);
      if (pwr) this.rig("l RFPOWER", 1);
      if (vfoB) {
        this.rig("s", 2); // split acceso/spento e VFO di trasmissione
        this.rig("i", 1); // frequenza di trasmissione in split
      }
      return;
    }
    if (!this.port?.isOpen) return;
    // la radio non risponde da un po': si ricomincia a contare
    if (this.inflight > 0 && Date.now() - this.lastReplyAt > INFLIGHT_RESET_MS) this.inflight = 0;
    // Lo strumento si chiede a ogni giro; le altre domande vanno in una lista
    // d'attesa e passano a turno con lo strumento, così nessuna resta indietro.
    const icom = protocol === "icom";
    const yaesu = protocol === "yaesu";
    const due = [];
    if (icom) {
      // 1C 00 = PTT, 1C 01 = accordatore (02 = sta accordando: TUNE trasmette)
      if (txPoll) due.push(k % 6 === 0 ? "1c00" : "1c01");
      if (freq) due.push("03");
      if (md) due.push("04");
      if (vfoB) due.push("2501");
      if (freq && k % 8 === 5) due.push("0f"); // SPLIT ogni 0,8 s
      if (pwr) due.push("140a");
      if (ant) due.push("12");
    } else {
      // Yaesu: anche AC; (accordatore: AC002 = sta accordando, cioè trasmette)
      if (txPoll) due.push(yaesu ? (k % 6 === 0 ? "TX;" : "AC;") : "IF;");
      if (freq) due.push("FA;");
      if (md) due.push(yaesu ? "MD0;" : "MD;");
      if (vfoB) due.push("FB;");
      if (vfoB && !yaesu) due.push("FR;");
      // SPLIT ogni 0,8 s: Yaesu ST; (ST1 = acceso), Kenwood FT; (trasmette su B)
      if (freq && k % 8 === 5) due.push(yaesu ? "ST;" : "FT;");
      if (pwr) due.push("PC;");
      if (ant) due.push(yaesu ? "AN0;" : "AN;");
      if (fil) due.push(yaesu ? "NA0;" : "FW;");
    }
    for (const q of due) if (!this.waiting.includes(q)) this.waiting.push(q);
    // in TX lo strumento passa alla potenza in uscita (Kenwood: SM0 in TX è già PO)
    const meter = icom ? (tx ? "1511" : "1502") : tx && yaesu ? "RM5;" : "SM0;";
    let meterSent = false; // lo strumento al massimo una volta per giro
    while (this.inflight < MAX_INFLIGHT) {
      let q = null;
      if (this.waiting.length && (!this.meterTurn || meterSent)) q = this.waiting.shift();
      else if (!meterSent) q = meter;
      if (!q) break;
      if (q === meter) {
        meterSent = true;
        this.meterTurn = false;
      } else {
        this.meterTurn = true;
      }
      this.inflight += 1;
      if (icom) this.civ(q.match(/../g).map((h) => parseInt(h, 16)));
      else this.write(q);
    }
  }

  write(text) {
    if (this.port?.isOpen) this.port.write(Buffer.from(text, "ascii"));
  }

  civ(body) {
    const to = parseInt(this.config.civAddr, 16) || 0x94;
    if (this.port?.isOpen) this.port.write(Buffer.from([0xfe, 0xfe, to, 0xe0, ...body, 0xfd]));
  }

  rig(command, lines) {
    if (!this.socket) return;
    const [cmd, what = ""] = command.split(" ");
    this.lineQueue.push({ command: cmd, what, lines, got: [] });
    this.socket.write(command + "\n");
  }

  // -------------------------------------------------------- risposte
  /** Una risposta della radio: una domanda in meno in attesa. */
  replied() {
    this.inflight = Math.max(0, this.inflight - 1);
    this.lastReplyAt = Date.now();
  }

  alive(patch) {
    this.update({ ...patch, connected: true, error: "", at: Date.now() });
  }

  onSerialData(chunk) {
    if (this.config.protocol === "icom") {
      for (const b of chunk) this.bytes.push(b);
      this.parseCiv();
      return;
    }
    this.buffer += chunk.toString("ascii");
    let i;
    while ((i = this.buffer.indexOf(";")) >= 0) {
      const msg = this.buffer.slice(0, i);
      this.buffer = this.buffer.slice(i + 1);
      this.replied();
      this.parseAscii(msg.replace(/[\r\n\s]/g, ""));
    }
    if (this.buffer.length > 200) this.buffer = "";
  }

  parseAscii(msg) {
    const yaesu = this.config.protocol === "yaesu";
    if (/^FA\d{8,11}$/.test(msg)) {
      return this.alive({ mhz: Number(msg.slice(2)) / 1e6 });
    }
    if (yaesu && /^MD0[0-9A-F]$/.test(msg)) return this.alive({ mode: YAESU_MODES[msg[3]] ?? "" });
    if (!yaesu && /^MD\d$/.test(msg)) return this.alive({ mode: KENWOOD_MODES[msg[2]] ?? "" });
    if (/^SM0\d{3,4}$/.test(msg)) {
      const [s9, full] = SMETER_SCALE[this.config.protocol];
      const raw = Number(msg.slice(3));
      // Kenwood in trasmissione: lo stesso strumento misura la potenza (0-30)
      if (!yaesu && this.state.tx) return this.alive({ po: Math.min(100, Math.round((raw / 30) * 100)) });
      return this.alive({ sDb: rawToDb(raw, s9, full), sRaw: raw });
    }
    if (yaesu && /^TX[0-2]$/.test(msg)) {
      this.yaesuPtt = msg[2] !== "0";
      return this.alive(this.yaesuPtt || this.yaesuTuning ? { tx: true } : { tx: false, po: null });
    }
    if (yaesu && /^AC\d{3}$/.test(msg)) {
      this.yaesuTuning = msg[4] === "2";
      return this.alive(this.yaesuPtt || this.yaesuTuning ? { tx: true } : { tx: false, po: null });
    }
    if (yaesu && /^RM5\d{3}/.test(msg)) {
      const raw = Number(msg.slice(3, 6));
      return this.alive({ po: Math.min(100, Math.round((raw / 255) * 100)), poRaw: raw });
    }
    if (!yaesu && /^IF\d{11}/.test(msg) && msg.length >= 29) {
      const on = msg[28] === "1";
      return this.alive(on ? { tx: true } : { tx: false, po: null });
    }
    // pannello radio (2.0.0)
    if (/^FB\d{8,11}$/.test(msg)) return this.alive({ mhzB: Number(msg.slice(2)) / 1e6 });
    if (/^PC\d{3}$/.test(msg)) return this.alive({ power: Number(msg.slice(2)), powerUnit: "W" });
    if (yaesu && /^AN0[1-3]\d?$/.test(msg)) return this.alive({ antenna: Number(msg[3]) });
    if (!yaesu && /^AN[12]\d\d$/.test(msg)) return this.alive({ antenna: Number(msg[2]) });
    if (yaesu && /^NA0[01]$/.test(msg)) return this.alive({ narrow: msg[3] === "1" });
    if (!yaesu && /^FW\d{4}$/.test(msg)) return this.alive({ widthHz: Number(msg.slice(2)) });
    if (!yaesu && /^FR[01]$/.test(msg)) {
      this.kenwoodRx = msg[2];
      return this.alive({ vfo: msg[2] === "1" ? "B" : "A", ...(this.kenwoodTx ? { split: this.kenwoodTx !== msg[2] } : {}) });
    }
    // SPLIT (2.0.0)
    if (yaesu && /^ST[0-2]$/.test(msg)) return this.alive({ split: msg[2] !== "0" });
    if (!yaesu && /^FT[01]$/.test(msg)) {
      this.kenwoodTx = msg[2];
      return this.alive({ split: msg[2] !== (this.kenwoodRx ?? "0") });
    }
    if (msg === "?") this.update({ at: Date.now() }); // comando non capito, ma la radio c'è
  }

  parseCiv() {
    const b = this.bytes;
    const rig = parseInt(this.config.civAddr, 16) || 0x94;
    for (;;) {
      const start = b.findIndex((x, k) => x === 0xfe && b[k + 1] === 0xfe);
      if (start < 0) {
        if (b.length > 64) b.length = 0;
        return;
      }
      if (start > 0) b.splice(0, start);
      const end = b.indexOf(0xfd, 2);
      if (end < 0) return;
      const frame = b.splice(0, end + 1);
      const [, , to, from, cmd, ...rest] = frame;
      const data = rest.slice(0, -1);
      // la nostra eco (E0 → radio) si ignora; si accettano risposte e transceive
      if (from !== rig || (to !== 0xe0 && to !== 0x00)) continue;
      if (to === 0xe0) this.replied(); // risposta a una nostra domanda (anche OK/NG)
      if ((cmd === 0x03 || cmd === 0x00) && data.length >= 5) this.alive({ mhz: bcdToNumber(data.slice(0, 5)) / 1e6 });
      else if ((cmd === 0x04 || cmd === 0x01) && data.length >= 1) {
        this.alive({ mode: ICOM_MODES[data[0]] ?? "", ...(data.length >= 2 && data[1] >= 1 && data[1] <= 3 ? { filter: data[1] } : {}) });
      } else if (cmd === 0x25 && data[0] === 0x01 && data.length >= 6) this.alive({ mhzB: bcdToNumber(data.slice(1, 6)) / 1e6 });
      else if (cmd === 0x0f && data.length >= 1) this.alive({ split: data[0] === 0x01 });
      else if (cmd === 0x14 && data[0] === 0x0a && data.length >= 3) {
        this.alive({ power: Math.round((icomMeter(data[1], data[2]) / 255) * 100), powerUnit: "%" });
      } else if (cmd === 0x12 && data.length >= 1 && data[0] <= 0x03) this.alive({ antenna: data[0] + 1 });
      else if (cmd === 0x1c && (data[0] === 0x00 || data[0] === 0x01) && data.length >= 2) {
        // in trasmissione se c'è il PTT oppure se l'accordatore sta accordando (TUNE)
        if (data[0] === 0x00) this.icomPtt = data[1] === 0x01;
        else this.icomTuning = data[1] === 0x02;
        const on = Boolean(this.icomPtt || this.icomTuning);
        this.alive(on ? { tx: true } : { tx: false, po: null });
      }
      else if (cmd === 0x15 && data[0] === 0x11 && data.length >= 3) {
        // PO dell'IC-7300: 0213 = 100% della potenza massima
        const raw = icomMeter(data[1], data[2]);
        this.alive({ po: Math.min(100, Math.round((raw / 213) * 100)), poRaw: raw });
      } else if (cmd === 0x15 && data[0] === 0x02 && data.length >= 3) {
        const [s9, full] = SMETER_SCALE.icom;
        const raw = icomMeter(data[1], data[2]);
        // sRaw: lettura grezza della radio, mostrata nelle impostazioni per controllo
        this.alive({ sDb: rawToDb(raw, s9, full), sRaw: raw });
      } else if (cmd === 0xfb || cmd === 0xfa) this.update({ at: Date.now() });
    }
  }

  onRigctldData(text) {
    this.buffer += text;
    let i;
    while ((i = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, i).trim();
      this.buffer = this.buffer.slice(i + 1);
      const req = this.lineQueue[0];
      if (!req) continue;
      if (line.startsWith("RPRT")) {
        // errore (o conferma di F): la richiesta finisce qui
        this.lineQueue.shift();
        if (line !== "RPRT 0") this.update({ at: Date.now(), error: `rigctld ${line}` });
        else this.update({ at: Date.now() });
        continue;
      }
      req.got.push(line);
      if (req.got.length < req.lines) continue;
      this.lineQueue.shift();
      if (req.command === "f") this.alive({ mhz: Number(req.got[0]) / 1e6 });
      else if (req.command === "m") {
        const width = Number(req.got[1]);
        this.alive({ mode: req.got[0] === "CWR" ? "CW-R" : req.got[0], ...(width > 0 ? { widthHz: width } : {}) });
      } else if (req.command === "s") {
        this.alive({ split: req.got[0] === "1" });
      } else if (req.command === "i") {
        const hz = Number(req.got[0]);
        if (hz > 0) this.alive({ mhzB: hz / 1e6 });
      } else if (req.command === "t") {
        this.alive(req.got[0] === "1" ? { tx: true } : { tx: false, po: null });
      } else if (req.command === "l" && req.what === "RFPOWER_METER") {
        const v = Number(req.got[0]);
        if (Number.isFinite(v)) this.alive({ po: Math.max(0, Math.min(100, Math.round(v * 100))) });
      } else if (req.command === "l" && req.what === "RFPOWER") {
        const v = Number(req.got[0]);
        if (Number.isFinite(v)) this.alive({ power: Math.round(v * 100), powerUnit: "%" });
      } else if (req.command === "l") this.alive({ sDb: Math.max(-54, Math.min(60, Number(req.got[0]))) });
    }
    if (this.buffer.length > 2000) this.buffer = "";
  }

  // -------------------------------------------------------- comandi
  /** Sposta la radio a `hz` (VFO in uso). */
  async qsy(hz) {
    const f = Math.round(Number(hz));
    if (!Number.isFinite(f) || f < 100000 || f > 3e9) return { ok: false, error: "frequenza non valida" };
    const { mode, protocol } = this.config;
    if (mode === "rigctld") {
      if (!this.socket) return { ok: false, error: "rigctld non collegato" };
      this.lineQueue.push({ command: "F", lines: 0, got: [] });
      this.socket.write(`F ${f}\n`);
      return { ok: true };
    }
    if (mode !== "serial" || !this.port?.isOpen) return { ok: false, error: "CAT non collegato" };
    if (protocol === "icom") this.civ([0x05, ...numberToBcd(f, 5)]);
    else if (protocol === "yaesu") this.write(`FA${String(f).padStart(this.config.faDigits === 8 ? 8 : 9, "0")};`);
    else this.write(`FA${String(f).padStart(11, "0")};`);
    // rilegge subito la frequenza
    setTimeout(() => (protocol === "icom" ? this.civ([0x03]) : this.write("FA;")), 120);
    return { ok: true };
  }

  /** Comando rigctld che risponde solo "RPRT n". */
  rigSet(command) {
    if (!this.socket) return false;
    this.lineQueue.push({ command: command.split(" ")[0], what: "", lines: 0, got: [] });
    this.socket.write(command + "\n");
    return true;
  }

  /**
   * Comandi del pannello radio (2.0.0).
   * { type: "band", band: "20M", hz? }   { type: "mode", mode: "CW" }
   * { type: "tune", deltaHz }            { type: "swap" }   { type: "aeqb" }
   * { type: "filter", value }            (Yaesu: "narrow"/"wide"; Icom: 1-3; altri: Hz)
   * { type: "power", value }             (W per Yaesu/Kenwood, % per Icom e rigctld)
   * { type: "antenna", value: 1-3 }
   */
  async command(cmd) {
    const c = cmd && typeof cmd === "object" ? cmd : {};
    const { mode, protocol } = this.config;
    const serial = mode === "serial" && this.port?.isOpen;
    const rig = mode === "rigctld" && this.socket;
    if (!serial && !rig) return { ok: false, error: "CAT non collegato" };
    const reread = (fn) => setTimeout(fn, 150);

    switch (c.type) {
      case "band": {
        const band = String(c.band ?? "").toUpperCase();
        if (!BAND_CW_HZ[band]) return { ok: false, error: "banda" };
        // Yaesu: band stack della radio (torna all'ultima frequenza e modo usati)
        if (serial && protocol === "yaesu" && !c.hz) {
          this.write(`BS${YAESU_BAND[band]};`);
          reread(() => this.write("FA;MD0;"));
          return { ok: true };
        }
        return this.qsy(Number(c.hz) || BAND_CW_HZ[band]);
      }
      case "tune": {
        const delta = Math.round(Number(c.deltaHz));
        if (!Number.isFinite(delta) || Math.abs(delta) > 1e6) return { ok: false, error: "passo" };
        if (!this.state.mhz) return { ok: false, error: "frequenza sconosciuta" };
        const hz = Math.round(this.state.mhz * 1e6) + delta;
        this.update({ mhz: hz / 1e6 }); // la manopola risponde subito
        return this.qsy(hz);
      }
      case "mode": {
        const m = String(c.mode ?? "");
        if (!PANEL_MODES.includes(m)) return { ok: false, error: "modo" };
        if (rig) this.rigSet(`M ${HAMLIB_SET[m]} 0`);
        else if (protocol === "icom") this.civ([0x06, ICOM_SET[m]]);
        else if (protocol === "yaesu") this.write(`MD0${YAESU_SET[m]};`);
        else this.write(`MD${KENWOOD_SET[m]};`);
        reread(() => (rig ? this.rig("m", 2) : protocol === "icom" ? this.civ([0x04]) : this.write(protocol === "yaesu" ? "MD0;" : "MD;")));
        return { ok: true };
      }
      case "swap": {
        if (rig) this.rigSet("G XCHG");
        else if (protocol === "icom") this.civ([0x07, 0xb0]);
        else if (protocol === "yaesu") this.write("SV;");
        else {
          const toB = this.state.vfo !== "B";
          this.write(toB ? "FR1;FT1;" : "FR0;FT0;");
          this.update({ vfo: toB ? "B" : "A" });
        }
        reread(() => (rig ? this.rig("f", 1) : protocol === "icom" ? (this.civ([0x03]), this.civ([0x25, 0x01])) : this.write("FA;FB;")));
        return { ok: true };
      }
      case "tuneB": {
        // manopola B (2.0.0): sposta il VFO B, cioè la trasmissione in SPLIT
        const delta = Math.round(Number(c.deltaHz));
        if (!Number.isFinite(delta) || Math.abs(delta) > 1e6) return { ok: false, error: "passo" };
        if (!this.state.mhzB) return { ok: false, error: "VFO B sconosciuto" };
        const hzB = Math.round(this.state.mhzB * 1e6) + delta;
        if (hzB < 100000 || hzB > 3e9) return { ok: false, error: "frequenza non valida" };
        if (rig) this.rigSet(`I ${hzB}`);
        else if (protocol === "icom") this.civ([0x25, 0x01, ...numberToBcd(hzB, 5)]);
        else if (protocol === "yaesu") this.write(`FB${String(hzB).padStart(this.config.faDigits === 8 ? 8 : 9, "0")};`);
        else this.write(`FB${String(hzB).padStart(11, "0")};`);
        this.update({ mhzB: hzB / 1e6 }); // la manopola risponde subito
        return { ok: true };
      }
      case "split": {
        // SPLIT acceso/spento: si ascolta su A e si trasmette su B
        const on = Boolean(c.on);
        if (rig) this.rigSet(on ? "S 1 VFOB" : "S 0 VFOA");
        else if (protocol === "icom") this.civ([0x0f, on ? 0x01 : 0x00]);
        else if (protocol === "yaesu") this.write(on ? "ST1;" : "ST0;");
        else {
          this.write(on ? "FR0;FT1;" : "FR0;FT0;");
          this.kenwoodRx = "0";
          this.kenwoodTx = on ? "1" : "0";
        }
        this.update({ split: on });
        reread(() => (rig ? this.rig("s", 2) : protocol === "icom" ? this.civ([0x0f]) : this.write(protocol === "yaesu" ? "ST;" : "FT;")));
        return { ok: true };
      }
      case "splitUp": {
        // "UP 1" del DX: B = A + scostamento, poi SPLIT acceso
        const delta = Math.round(Number(c.deltaHz));
        if (!Number.isFinite(delta) || Math.abs(delta) > 100000) return { ok: false, error: "scostamento" };
        if (!this.state.mhz) return { ok: false, error: "frequenza sconosciuta" };
        const hzB = Math.round(this.state.mhz * 1e6) + delta;
        if (rig) {
          this.rigSet(`I ${hzB}`);
          this.rigSet("S 1 VFOB");
        } else if (protocol === "icom") {
          this.civ([0x25, 0x01, ...numberToBcd(hzB, 5)]);
          this.civ([0x0f, 0x01]);
        } else if (protocol === "yaesu") {
          this.write(`FB${String(hzB).padStart(this.config.faDigits === 8 ? 8 : 9, "0")};ST1;`);
        } else {
          this.write(`FB${String(hzB).padStart(11, "0")};FR0;FT1;`);
          this.kenwoodRx = "0";
          this.kenwoodTx = "1";
        }
        this.update({ mhzB: hzB / 1e6, split: true });
        reread(() =>
          rig ? (this.rig("s", 2), this.rig("i", 1)) : protocol === "icom" ? (this.civ([0x25, 0x01]), this.civ([0x0f])) : this.write(protocol === "yaesu" ? "FB;ST;" : "FB;FT;"),
        );
        return { ok: true };
      }
      case "aeqb": {
        if (rig) this.rigSet("G CPY");
        else if (protocol === "icom") this.civ([0x07, 0xa0]);
        else if (protocol === "yaesu") this.write("AB;");
        else this.write("VV;");
        reread(() => (protocol === "icom" ? this.civ([0x25, 0x01]) : !rig && this.write("FB;")));
        return { ok: true };
      }
      case "filter": {
        if (rig) {
          const w = Math.round(Number(c.value));
          if (!CW_WIDTHS.includes(w)) return { ok: false, error: "larghezza" };
          const m = HAMLIB_SET[this.state.mode] ?? (this.state.mode === "CW-R" ? "CWR" : "CW");
          this.rigSet(`M ${m} ${w}`);
          reread(() => this.rig("m", 2));
        } else if (protocol === "icom") {
          const f = Math.round(Number(c.value));
          if (![1, 2, 3].includes(f)) return { ok: false, error: "filtro" };
          const modeCode = ICOM_SET[this.state.mode] ?? ICOM_SET.CW;
          this.civ([0x06, modeCode, f]);
          reread(() => this.civ([0x04]));
        } else if (protocol === "yaesu") {
          this.write(c.value === "narrow" ? "NA01;" : "NA00;");
          reread(() => this.write("NA0;"));
        } else {
          const w = Math.round(Number(c.value));
          if (!CW_WIDTHS.includes(w)) return { ok: false, error: "larghezza" };
          this.write(`FW${String(w).padStart(4, "0")};`);
          reread(() => this.write("FW;"));
        }
        return { ok: true };
      }
      case "power": {
        const v = Math.round(Number(c.value));
        if (rig || protocol === "icom") {
          if (!Number.isFinite(v) || v < 0 || v > 100) return { ok: false, error: "potenza" };
          if (rig) {
            this.rigSet(`L RFPOWER ${(v / 100).toFixed(2)}`);
            reread(() => this.rig("l RFPOWER", 1));
          } else {
            this.civ([0x14, 0x0a, ...numberToBcd(Math.round((v / 100) * 255), 2).reverse()]);
            reread(() => this.civ([0x14, 0x0a]));
          }
        } else {
          // tetto dal modello scelto: FTDX101MP 200 W, FTDX101D 100 W, KX3 15 W...
          const max = this.config.maxPower || 200;
          if (!Number.isFinite(v) || v < (max <= 20 ? 1 : 5) || v > max) return { ok: false, error: "potenza" };
          this.write(`PC${String(v).padStart(3, "0")};`);
          reread(() => this.write("PC;"));
        }
        this.update({ power: v });
        return { ok: true };
      }
      case "antenna": {
        const a = Math.round(Number(c.value));
        if (![1, 2, 3].includes(a)) return { ok: false, error: "antenna" };
        if (rig) this.rigSet(`Y ${a} 0`);
        else if (protocol === "icom") this.civ([0x12, a - 1]);
        else if (protocol === "yaesu") this.write(`AN0${a};`);
        else this.write(`AN${a}99;`);
        reread(() => (rig ? null : protocol === "icom" ? this.civ([0x12]) : this.write(protocol === "yaesu" ? "AN0;" : "AN;")));
        this.update({ antenna: a });
        return { ok: true };
      }
      default:
        return { ok: false, error: "comando sconosciuto" };
    }
  }
}

module.exports = { RigCat, rawToDb, bcdToNumber, numberToBcd, icomMeter, DEFAULT_CONFIG, BAND_CW_HZ, PANEL_MODES, CW_WIDTHS };
