// Registro dei QSO di CW DECODER (IU6CWS 2.0.0).
// Ogni QSO registrato con "Log QSO" viene anche:
// - aggiunto a un file ADIF locale (cw-decoder.adi), importabile in qualsiasi
//   logger, LoTW, QRZ, Club Log;
// - inviato via UDP a una seconda destinazione: testo ADIF (Log4OM, N1MM,
//   HRD...) oppure messaggio WSJT-X "Logged ADIF" (tipo 12, porta 2237 di
//   solito: MacLoggerDX, GridTracker, JTAlert...).
// Il programma di log principale (MacLoggerDX su Mac) resta com'era.
"use strict";

const dgram = require("node:dgram");
const fs = require("node:fs");
const path = require("node:path");
const { buildAdifRecord, buildAdifText, buildWsjtxLoggedAdif } = require("./netlog");
const { cleanCall, cleanRst, bandOf } = require("./mldx");

const DEFAULT_CONFIG = {
  fileEnabled: true,
  filePath: "", // vuoto = cartella dei dati dell'app
  udpEnabled: false,
  udpHost: "127.0.0.1",
  udpPort: 2237,
  udpFormat: "wsjtx", // wsjtx | adif
};

const asPort = (v, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 65535 ? n : fallback;
};

class QsoLog {
  constructor(configPath, defaultDir) {
    this.configPath = configPath;
    this.defaultDir = defaultDir;
    this.config = this.sanitize(this.read());
  }

  read() {
    try {
      return JSON.parse(fs.readFileSync(this.configPath, "utf8"));
    } catch {
      return null;
    }
  }

  sanitize(raw) {
    const c = { ...DEFAULT_CONFIG, ...(raw && typeof raw === "object" ? raw : {}) };
    return {
      fileEnabled: c.fileEnabled !== false,
      filePath: typeof c.filePath === "string" && /\.adi[f]?$/i.test(c.filePath.trim()) ? c.filePath.trim() : "",
      udpEnabled: c.udpEnabled === true,
      udpHost: /^[A-Za-z0-9.\-:]{1,100}$/.test(String(c.udpHost)) ? String(c.udpHost) : "127.0.0.1",
      udpPort: asPort(c.udpPort, 2237),
      udpFormat: c.udpFormat === "adif" ? "adif" : "wsjtx",
    };
  }

  file() {
    return this.config.filePath || path.join(this.defaultDir, "cw-decoder.adi");
  }

  getConfig() {
    return { ...this.config, file: this.file() };
  }

  setConfig(patch) {
    this.config = this.sanitize({ ...this.config, ...(patch ?? {}) });
    try {
      fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
    } catch {
      /* non indispensabile */
    }
    return this.getConfig();
  }

  /** Numero di QSO nel file locale (conta i <EOR>). */
  count() {
    try {
      const text = fs.readFileSync(this.file(), "utf8");
      return (text.match(/<eor>/gi) ?? []).length;
    } catch {
      return 0;
    }
  }

  appendFile(record) {
    const file = this.file();
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
        fs.writeFileSync(
          file,
          `Log CW DECODER CONTEST\n` + buildAdifText("").replace(/\n+$/, "") + "\n",
        );
      }
      fs.appendFileSync(file, record + "\n");
      return { ok: true };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  sendUdp(payload) {
    const { udpHost, udpPort } = this.config;
    return new Promise((resolve) => {
      const sock = dgram.createSocket("udp4");
      sock.on("error", (err) => {
        try { sock.close(); } catch { /* già chiuso */ }
        resolve({ ok: false, error: String(err?.message ?? err) });
      });
      sock.bind(0, () => {
        try { sock.setBroadcast(true); } catch { /* non indispensabile */ }
        sock.send(payload, udpPort, udpHost, (err) => {
          try { sock.close(); } catch { /* già chiuso */ }
          resolve(err ? { ok: false, error: String(err.message ?? err) } : { ok: true });
        });
      });
    });
  }

  /**
   * Registra il QSO nel file e via UDP, secondo le impostazioni.
   * radio: { mhz, band } o null. Risponde { file, udp } (null se spento).
   */
  async record(qso, radio) {
    const q = qso ?? {};
    const call = cleanCall(q.call);
    if (call.length < 3) return { file: null, udp: null };
    const mhz = Number(radio?.mhz);
    const record = buildAdifRecord({
      call,
      rstSent: cleanRst(q.rstSent),
      rstRcvd: cleanRst(q.rstRcvd),
      note: q.note,
      myCall: cleanCall(q.myCall),
      radio: Number.isFinite(mhz) && mhz > 0 ? { mhz, band: radio.band || bandOf(mhz) } : null,
      nrSent: String(q.nrSent ?? "").replace(/[^0-9A-Z]/gi, ""),
      nrRcvd: String(q.nrRcvd ?? "").replace(/[^0-9A-Z ]/gi, "").trim(),
      contestId: q.contestId,
    });
    // SPLIT (2.0.0): frequenza e banda di ascolto in FREQ_RX e BAND_RX
    const rx = Number(radio?.mhzRx);
    const full =
      Number.isFinite(rx) && rx > 0
        ? record.replace(
            /<EOR>$/,
            `<FREQ_RX:${rx.toFixed(6).length}>${rx.toFixed(6)}` +
              (bandOf(rx) ? `<BAND_RX:${bandOf(rx).length}>${bandOf(rx).toLowerCase()}` : "") +
              "<EOR>",
          )
        : record;
    const file = this.config.fileEnabled ? this.appendFile(full) : null;
    let udp = null;
    if (this.config.udpEnabled) {
      const text = buildAdifText(full);
      udp = await this.sendUdp(this.config.udpFormat === "wsjtx" ? buildWsjtxLoggedAdif(text) : Buffer.from(text, "utf8"));
    }
    return { file, udp };
  }
}

module.exports = { QsoLog, DEFAULT_CONFIG };
