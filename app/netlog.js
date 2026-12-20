// Collegamento con i programmi di log su Windows (IU6CWS), tutto via UDP.
// Stessa interfaccia di mldx.js (radio, lookup, log) così la pagina non cambia.
//
// - QSO: un record ADIF inviato via UDP. Formato "adif" (testo ADIF, come il
//   "secondary UDP server / N1MM Logger+ broadcast" di WSJT-X) oppure "wsjtx"
//   (messaggio WSJT-X "Logged ADIF", tipo 12).
//     Log4OM 2      ADIF  → porta 2234 (Connessioni › UDP inbound › ADIF_MESSAGE)
//     HRD Logbook   ADIF  → porta 2333 (QSO Forwarding › UDP Receive)
//     N1MM Logger+  ADIF  → porta 2333
// - Frequenza: ascolta i pacchetti <RadioInfo> in stile N1MM (porta 12060),
//   mandati da N1MM Logger+, DXLab Commander, Logger32, Log4OM e altri.
//   Con Log4OM chiede anche GetRadioStatus alla "Remote control" (porta 2241).
// - Log4OM: SetCallsign mette il nominativo nella finestra di inserimento,
//   WorkedBefore dice se la stazione è già nel log.
"use strict";

const dgram = require("node:dgram");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { cleanCall, cleanRst, bandOf } = require("./mldx");

const PRESETS = {
  log4om: { name: "Log4OM", host: "127.0.0.1", qsoPort: 2234, qsoFormat: "adif", radioPort: 12060, remotePort: 2241 },
  hrd: { name: "HRD Logbook", host: "127.0.0.1", qsoPort: 2333, qsoFormat: "adif", radioPort: 12060, remotePort: 0 },
  n1mm: { name: "N1MM Logger+", host: "127.0.0.1", qsoPort: 2333, qsoFormat: "adif", radioPort: 12060, remotePort: 0 },
  custom: { name: "Log UDP", host: "127.0.0.1", qsoPort: 2333, qsoFormat: "adif", radioPort: 12060, remotePort: 0 },
};
const DEFAULT_CONFIG = { preset: "log4om", ...PRESETS.log4om, myCall: "" };

const asPort = (v, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 65535 ? n : fallback;
};

function sanitize(raw) {
  const c = { ...DEFAULT_CONFIG, ...(raw && typeof raw === "object" ? raw : {}) };
  const preset = PRESETS[c.preset] ? c.preset : "log4om";
  return {
    preset,
    name: PRESETS[preset].name,
    host: /^[A-Za-z0-9.\-:]{1,100}$/.test(String(c.host)) ? String(c.host) : "127.0.0.1",
    qsoPort: asPort(c.qsoPort, PRESETS[preset].qsoPort),
    qsoFormat: c.qsoFormat === "wsjtx" ? "wsjtx" : "adif",
    radioPort: asPort(c.radioPort, 12060),
    remotePort: preset === "log4om" ? asPort(c.remotePort, 2241) : 0,
    myCall: cleanCall(c.myCall),
  };
}

// ------------------------------------------------------------------ ADIF
const adifField = (name, value) => {
  const v = String(value ?? "");
  return v ? `<${name}:${Buffer.byteLength(v, "utf8")}>${v}` : "";
};
const pad = (n, w = 2) => String(n).padStart(w, "0");

function buildAdifRecord({ call, rstSent, rstRcvd, note, myCall, radio, nrSent, nrRcvd, contestId, when = new Date() }) {
  const date = `${when.getUTCFullYear()}${pad(when.getUTCMonth() + 1)}${pad(when.getUTCDate())}`;
  const time = `${pad(when.getUTCHours())}${pad(when.getUTCMinutes())}${pad(when.getUTCSeconds())}`;
  const mhz = radio?.mhz;
  const band = radio?.band || (mhz ? bandOf(mhz) : "");
  const fields = [
    adifField("CALL", call),
    adifField("QSO_DATE", date),
    adifField("TIME_ON", time),
    adifField("QSO_DATE_OFF", date),
    adifField("TIME_OFF", time),
    band ? adifField("BAND", band.toLowerCase()) : "",
    mhz ? adifField("FREQ", mhz.toFixed(6)) : "",
    adifField("MODE", "CW"),
    adifField("RST_SENT", rstSent),
    adifField("RST_RCVD", rstRcvd),
    // numeri progressivi del contest (IU6CWS 1.7.0)
    /^[0-9]+$/.test(String(nrSent ?? "")) ? adifField("STX", String(Number(nrSent))) : "",
    /^[0-9]+$/.test(String(nrRcvd ?? "")) ? adifField("SRX", String(Number(nrRcvd))) : "",
    nrSent ? adifField("STX_STRING", String(nrSent).slice(0, 20)) : "",
    nrRcvd ? adifField("SRX_STRING", String(nrRcvd).slice(0, 20)) : "",
    myCall ? adifField("STATION_CALLSIGN", myCall) : "",
    myCall ? adifField("OPERATOR", myCall) : "",
    note ? adifField("COMMENT", String(note).replace(/[\r\n<>]+/g, " ").slice(0, 200)) : "",
    // contest (2.0.0): CQ-WW-CW, CQ-WPX-CW, ARI-DX...
    /^[A-Z0-9-]{2,40}$/.test(String(contestId ?? "")) ? adifField("CONTEST_ID", String(contestId)) : "",
  ];
  return fields.join("") + "<EOR>";
}

function buildAdifText(record) {
  return adifField("ADIF_VER", "3.1.4") + adifField("PROGRAMID", "CW DECODER CONTEST") + "<EOH>\n" + record + "\n";
}

// WSJT-X NetworkMessage: magic, schema 2, tipo 12 (Logged ADIF), id, testo ADIF.
function qByteArray(text) {
  const data = Buffer.from(text, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  return Buffer.concat([len, data]);
}
function buildWsjtxLoggedAdif(adifText) {
  const head = Buffer.alloc(12);
  head.writeUInt32BE(0xadbccbda, 0);
  head.writeUInt32BE(2, 4);
  head.writeUInt32BE(12, 8);
  return Buffer.concat([head, qByteArray("CW DECODER CONTEST"), qByteArray(adifText)]);
}

// ------------------------------------------------------- RadioInfo (N1MM)
const tag = (xml, name) => {
  const m = new RegExp(`<${name}>([^<]*)</${name}>`, "i").exec(xml);
  return m ? m[1].trim() : "";
};
/** <Freq> in decine di Hz (1410000 = 14.100.00 MHz). */
function parseRadioInfo(xml) {
  const text = String(xml);
  if (!/<RadioInfo>/i.test(text)) return null;
  const tens = Number.parseFloat(tag(text, "Freq") || tag(text, "TXFreq") || tag(text, "TxFreq"));
  if (!Number.isFinite(tens) || tens <= 0) return null;
  const mhz = tens / 100000;
  return { mhz, band: bandOf(mhz), mode: tag(text, "Mode"), app: tag(text, "app") };
}

class NetLogger {
  constructor(emit, configPath) {
    this.emit = emit;
    this.configPath = configPath;
    this.config = sanitize(this.readConfig());
    this.radio = null;
    this.radioSock = null;
    this.ctrlSock = null;
    this.pending = new Map(); // MessageId → resolve
    this.pollTimer = null;
    this.lastLookup = "";
  }

  readConfig() {
    try {
      return JSON.parse(fs.readFileSync(this.configPath, "utf8"));
    } catch {
      return null;
    }
  }

  getConfig() {
    return { ...this.config, presets: Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, { ...v }])) };
  }

  setConfig(raw) {
    const before = this.config;
    this.config = sanitize({ ...this.config, ...(raw ?? {}) });
    const network = ["host", "radioPort", "remotePort"].some((k) => before[k] !== this.config[k]);
    try {
      fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
      const { name: _n, ...saved } = this.config;
      fs.writeFileSync(this.configPath, JSON.stringify(saved, null, 2));
    } catch {
      /* non indispensabile */
    }
    if (network) this.restart();
    this.emit("logger:config", this.getConfig());
    return this.getConfig();
  }

  start() {
    this.openRadioListener();
    this.openControl();
    this.pollTimer = setInterval(() => this.tick(), 2000);
  }

  stop() {
    clearInterval(this.pollTimer);
    for (const s of [this.radioSock, this.ctrlSock]) {
      try { s?.close(); } catch { /* già chiuso */ }
    }
    this.radioSock = null;
    this.ctrlSock = null;
  }

  restart() {
    this.stop();
    this.radio = null;
    this.emit("mldx:radio", null);
    this.start();
  }

  openRadioListener() {
    const port = this.config.radioPort;
    if (!port) return;
    try {
      const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
      sock.on("message", (msg) => {
        const info = parseRadioInfo(msg.toString("utf8"));
        if (info) this.setRadio({ ...info, source: "udp" });
      });
      sock.on("error", () => {
        try { sock.close(); } catch { /* già chiuso */ }
        if (this.radioSock === sock) this.radioSock = null;
      });
      sock.bind(port);
      this.radioSock = sock;
    } catch {
      this.radioSock = null;
    }
  }

  openControl() {
    try {
      const sock = dgram.createSocket("udp4");
      sock.on("message", (msg) => this.onControl(msg.toString("utf8")));
      sock.on("error", () => {});
      sock.bind(0);
      this.ctrlSock = sock;
    } catch {
      this.ctrlSock = null;
    }
  }

  onControl(text) {
    const id = tag(text, "MessageId");
    const info = parseRadioInfo(text);
    if (info) this.setRadio({ ...info, source: "log4om" });
    const resolve = id && this.pending.get(id);
    if (resolve) {
      this.pending.delete(id);
      resolve(text);
    }
  }

  /** Messaggio alla "Remote control" di Log4OM; risolve con la risposta o "" dopo il timeout. */
  remote(command, extra = "", timeoutMs = 1500) {
    const port = this.config.remotePort;
    if (!port || !this.ctrlSock) return Promise.resolve("");
    const id = crypto.randomUUID().toUpperCase();
    const xml =
      `<?xml version="1.0" encoding="utf-8"?><RemoteControlRequest><MessageId>${id}</MessageId>` +
      `<RemoteControlMessage>${command}</RemoteControlMessage>${extra}</RemoteControlRequest>`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve("");
      }, timeoutMs);
      this.pending.set(id, (answer) => {
        clearTimeout(timer);
        resolve(answer);
      });
      this.ctrlSock.send(Buffer.from(xml, "utf8"), port, this.config.host, (err) => {
        if (err) {
          clearTimeout(timer);
          this.pending.delete(id);
          resolve("");
        }
      });
    });
  }

  tick() {
    if (this.config.remotePort) void this.remote("GetRadioStatus", "", 1500);
    if (this.radio && Date.now() - this.radio.at > 15000) {
      this.radio = null;
      this.emit("mldx:radio", null);
    }
  }

  setRadio(radio) {
    if (!Number.isFinite(radio.mhz) || radio.mhz <= 0) return;
    this.radio = { ...radio, at: Date.now() };
    this.emit("mldx:radio", this.radio);
  }

  sendUdp(port, payload) {
    return new Promise((resolve) => {
      const sock = dgram.createSocket("udp4");
      sock.on("error", (err) => {
        try { sock.close(); } catch { /* già chiuso */ }
        resolve({ ok: false, error: String(err?.message ?? err) });
      });
      sock.bind(0, () => {
        try { sock.setBroadcast(true); } catch { /* non indispensabile */ }
        sock.send(payload, port, this.config.host, (err) => {
          try { sock.close(); } catch { /* già chiuso */ }
          resolve(err ? { ok: false, error: String(err.message ?? err) } : { ok: true });
        });
      });
    });
  }

  /** Log4OM: nominativo nella finestra di inserimento + "già collegato?". */
  async lookup(call) {
    const c = cleanCall(call);
    if (c.length < 3) return { ok: false, error: "call" };
    if (!this.config.remotePort) return { ok: true };
    const set = await this.remote("SetCallsign", `<Callsign>${c}</Callsign>`);
    if (!set) return { ok: false, error: "not_running" };
    this.lastLookup = c;
    const band = this.radio?.band ? `<Band>${this.radio.band.toLowerCase()}</Band>` : "";
    const worked = await this.remote("WorkedBefore", `<Callsign>${c}</Callsign>${band}<Mode>CW</Mode>`);
    const value = tag(worked, "Worked");
    if (value) this.emit("mldx:lookup", { Call: c, Worked: value });
    return { ok: true };
  }

  /**
   * Sposta la radio (IU6CWS 1.7.0). Solo Log4OM ha un comando per farlo
   * (Remote control: SetRxFrequency e SetTxFrequency, in Hz).
   */
  async qsy(hz) {
    const value = Math.round(Number(hz));
    if (!Number.isFinite(value) || value < 100000 || value > 1.5e9) return { ok: false, error: "frequency" };
    if (!this.config.remotePort) return { ok: false, error: "unsupported" };
    const alive = await this.remote("Alive");
    if (!alive) return { ok: false, error: "not_running" };
    await this.remote("SetRxFrequency", `<Frequency>${value}</Frequency>`, 800);
    await this.remote("SetTxFrequency", `<Frequency>${value}</Frequency>`, 800);
    this.setRadio({ ...(this.radio ?? { mode: "CW", source: "log4om" }), mhz: value / 1e6, band: bandOf(value / 1e6) });
    return { ok: true };
  }

  async log({ call, rstSent, rstRcvd, note, myCall, nrSent, nrRcvd, contestId }) {
    const c = cleanCall(call);
    if (c.length < 3) return { ok: false, error: "call" };
    if (this.config.remotePort) {
      // con Log4OM controlla prima che sia aperto, altrimenti il QSO andrebbe perso
      const alive = await this.remote("Alive");
      if (!alive) return { ok: false, error: "not_running" };
    }
    const record = buildAdifRecord({
      call: c,
      rstSent: cleanRst(rstSent),
      rstRcvd: cleanRst(rstRcvd),
      note,
      myCall: cleanCall(myCall) || this.config.myCall,
      radio: this.radio,
      nrSent: String(nrSent ?? "").replace(/[^0-9A-Z]/gi, ""),
      nrRcvd: String(nrRcvd ?? "").replace(/[^0-9A-Z]/gi, ""),
      contestId,
    });
    const text = buildAdifText(record);
    const payload = this.config.qsoFormat === "wsjtx" ? buildWsjtxLoggedAdif(text) : Buffer.from(text, "utf8");
    const r = await this.sendUdp(this.config.qsoPort, payload);
    if (r.ok) {
      this.lastLookup = "";
      if (this.config.remotePort) void this.remote("ClearUI");
    }
    return r;
  }

  /** Prova del collegamento: Log4OM risponde ad "Alive"; per gli altri dice solo se arriva la frequenza. */
  async test() {
    const radio = Boolean(this.radio && Date.now() - this.radio.at < 15000);
    if (this.config.remotePort) {
      const alive = Boolean(await this.remote("Alive"));
      return { ok: alive, remote: alive, radio };
    }
    return { ok: radio, remote: null, radio };
  }
}

module.exports = { NetLogger, PRESETS, sanitize, buildAdifRecord, buildAdifText, buildWsjtxLoggedAdif, parseRadioInfo };
