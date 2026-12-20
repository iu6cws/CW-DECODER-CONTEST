// QRZ.com e LoTW (IU6CWS 2.0.0).
// - QRZ XML: ricerca del nominativo (nome, città, paese, locatore, LoTW).
//   Serve un abbonamento QRZ "XML Logbook Data" per i dati completi.
// - QRZ Logbook API: ogni QSO registrato va anche nel logbook di QRZ
//   (chiave API del logbook, dalle impostazioni del logbook su qrz.com).
// - LoTW: i QSO si firmano e si caricano con TQSL (TrustedQSL) da riga di
//   comando, con la Station Location già creata in TQSL.
// Password e chiavi restano nel Mac, cifrate con il portachiavi di sistema
// (safeStorage di Electron); la pagina non le rilegge mai.
"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");

const AGENT = "CWDECODER-IU6CWS/2.0.0";
const QRZ_XML = "https://xmldata.qrz.com/xml/current/";
const QRZ_LOGBOOK = "https://logbook.qrz.com/api";
const TQSL_PATHS = [
  "/Applications/TrustedQSL/tqsl.app/Contents/MacOS/tqsl",
  "/Applications/tqsl.app/Contents/MacOS/tqsl",
  "/Applications/TrustedQSL/TQSL.app/Contents/MacOS/tqsl",
  "C:\\Program Files (x86)\\TrustedQSL\\tqsl.exe",
  "C:\\Program Files\\TrustedQSL\\tqsl.exe",
  "/usr/bin/tqsl",
  "/usr/local/bin/tqsl",
];

const DEFAULTS = {
  qrzUser: "",
  qrzLookup: true,
  qrzUpload: false,
  tqslPath: "",
  lotwLocation: "",
  lotwAuto: false,
};

// codici di uscita di TQSL (riga di comando)
const TQSL_EXIT = {
  0: "ok",
  1: "annullato",
  2: "rifiutato da LoTW",
  3: "risposta inattesa da LoTW",
  4: "errore di TQSL",
  5: "errore della libreria TQSL",
  6: "file non leggibile",
  7: "file di uscita non scrivibile",
  8: "nessun QSO nuovo (già caricati o fuori dalle date)",
  9: "alcuni QSO erano già caricati",
  10: "comando non valido",
  11: "LoTW non raggiungibile",
};

const xmlTag = (xml, tag) => {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i").exec(xml);
  return m ? m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim() : "";
};

class Online {
  constructor(file, safeStorage, emit) {
    this.file = file;
    this.safe = safeStorage;
    this.emit = emit;
    this.session = "";
    this.cache = new Map();
    this.data = { ...DEFAULTS, secrets: {} };
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      this.data = { ...DEFAULTS, ...raw, secrets: raw.secrets ?? {} };
    } catch {
      // prima volta
    }
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    } catch {
      // non salvato
    }
  }

  setSecret(name, value) {
    const v = String(value ?? "");
    if (!v) {
      delete this.data.secrets[name];
      return;
    }
    if (!this.safe?.isEncryptionAvailable()) throw new Error("cifratura non disponibile");
    this.data.secrets[name] = this.safe.encryptString(v).toString("base64");
  }

  secret(name) {
    const v = this.data.secrets[name];
    if (!v) return "";
    try {
      return this.safe.decryptString(Buffer.from(v, "base64"));
    } catch {
      return "";
    }
  }

  tqsl() {
    if (this.data.tqslPath && fs.existsSync(this.data.tqslPath)) return this.data.tqslPath;
    return TQSL_PATHS.find((p) => fs.existsSync(p)) ?? "";
  }

  /** Impostazioni per la pagina: niente password o chiavi, solo se ci sono. */
  getConfig() {
    const { secrets, ...rest } = this.data;
    return {
      ...rest,
      hasQrzPassword: Boolean(secrets.qrzPassword),
      hasQrzKey: Boolean(secrets.qrzKey),
      tqslFound: this.tqsl(),
    };
  }

  setConfig(patch = {}) {
    const p = patch ?? {};
    if (typeof p.qrzUser === "string") {
      this.data.qrzUser = p.qrzUser.trim().slice(0, 40);
      this.session = "";
    }
    for (const k of ["qrzLookup", "qrzUpload", "lotwAuto"]) if (typeof p[k] === "boolean") this.data[k] = p[k];
    if (typeof p.tqslPath === "string") this.data.tqslPath = p.tqslPath.trim().slice(0, 500);
    if (typeof p.lotwLocation === "string") this.data.lotwLocation = p.lotwLocation.trim().slice(0, 80);
    try {
      if (typeof p.qrzPassword === "string") {
        this.setSecret("qrzPassword", p.qrzPassword);
        this.session = "";
      }
      if (typeof p.qrzKey === "string") this.setSecret("qrzKey", p.qrzKey.trim());
    } catch (error) {
      this.save();
      return { ...this.getConfig(), error: String(error?.message ?? error) };
    }
    this.save();
    return this.getConfig();
  }

  // ------------------------------------------------------------ QRZ XML
  async qrzLogin() {
    const user = this.data.qrzUser;
    const pass = this.secret("qrzPassword");
    if (!user || !pass) throw new Error("nome utente o password QRZ mancanti");
    const body = new URLSearchParams({ username: user, password: pass, agent: AGENT });
    const res = await fetch(QRZ_XML, { method: "POST", body, headers: { "User-Agent": AGENT } });
    const xml = await res.text();
    const key = xmlTag(xml, "Key");
    if (!key) throw new Error(xmlTag(xml, "Error") || `QRZ: risposta ${res.status}`);
    this.session = key;
    return { key, subExp: xmlTag(xml, "SubExp"), message: xmlTag(xml, "Message") };
  }

  async qrzLookup(rawCall) {
    const call = String(rawCall ?? "").toUpperCase().replace(/[^A-Z0-9/]/g, "").slice(0, 20);
    if (!call) return { ok: false, error: "nominativo" };
    if (!this.data.qrzLookup || !this.data.qrzUser) return { ok: false, error: "disabled" };
    const hit = this.cache.get(call);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.result;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!this.session) await this.qrzLogin();
        const url = `${QRZ_XML}?s=${encodeURIComponent(this.session)};callsign=${encodeURIComponent(call)}`;
        const res = await fetch(url, { headers: { "User-Agent": AGENT } });
        const xml = await res.text();
        const err = xmlTag(xml, "Error");
        if (!xmlTag(xml, "Key") || /session/i.test(err)) {
          // sessione scaduta: nuovo accesso e un secondo tentativo
          this.session = "";
          if (attempt === 0) continue;
        }
        if (!/<Callsign>/i.test(xml)) {
          const result = { ok: false, error: err || "non trovato" };
          this.cache.set(call, { at: Date.now(), result });
          return result;
        }
        const block = /<Callsign>([\s\S]*?)<\/Callsign>/i.exec(xml)?.[1] ?? "";
        const f = (t) => xmlTag(block, t);
        const result = {
          ok: true,
          call: f("call").toUpperCase() || call,
          name: [f("fname"), f("name")].filter(Boolean).join(" "),
          nick: f("nickname"),
          city: f("addr2"),
          state: f("state"),
          country: f("country"),
          grid: f("grid"),
          cqZone: f("cqzone"),
          ituZone: f("ituzone"),
          lotw: f("lotw") === "1" ? true : f("lotw") === "0" ? false : null,
          eqsl: f("eqsl") === "1" ? true : f("eqsl") === "0" ? false : null,
          qslMgr: f("qslmgr"),
          email: f("email"),
          image: f("image"),
          // con un account gratuito QRZ dà solo una parte dei dati
          limited: /subscription/i.test(xmlTag(xml, "Message")),
        };
        this.cache.set(call, { at: Date.now(), result });
        return result;
      }
      return { ok: false, error: "sessione QRZ" };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  // ------------------------------------------------------------ QRZ Logbook
  async qrzInsert(adifRecord) {
    const key = this.secret("qrzKey");
    if (!this.data.qrzUpload || !key) return null;
    try {
      const body = new URLSearchParams({ KEY: key, ACTION: "INSERT", ADIF: adifRecord });
      const res = await fetch(QRZ_LOGBOOK, { method: "POST", body, headers: { "User-Agent": AGENT } });
      const text = await res.text();
      const out = Object.fromEntries(new URLSearchParams(text));
      if (out.RESULT === "OK" || out.RESULT === "REPLACE") return { ok: true, logid: out.LOGID ?? "" };
      return { ok: false, error: out.REASON || out.RESULT || `risposta ${res.status}` };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async qrzTestKey() {
    const key = this.secret("qrzKey");
    if (!key) return { ok: false, error: "chiave API del logbook mancante" };
    try {
      const body = new URLSearchParams({ KEY: key, ACTION: "STATUS" });
      const res = await fetch(QRZ_LOGBOOK, { method: "POST", body, headers: { "User-Agent": AGENT } });
      const out = Object.fromEntries(new URLSearchParams(await res.text()));
      if (out.RESULT === "OK") return { ok: true, info: [out.CALLSIGN, out.BOOK_NAME, out.COUNT && `${out.COUNT} QSO`].filter(Boolean).join(" · ") };
      return { ok: false, error: out.REASON || out.RESULT || `risposta ${res.status}` };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  async qrzTestLogin() {
    try {
      this.session = "";
      const r = await this.qrzLogin();
      return { ok: true, info: [r.subExp && `abbonamento fino a ${r.subExp}`, r.message].filter(Boolean).join(" · ") };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  }

  // ------------------------------------------------------------ LoTW
  /** Firma e carica su LoTW un file ADIF con TQSL (riga di comando). */
  lotwUploadFile(file) {
    const tqsl = this.tqsl();
    const loc = this.data.lotwLocation;
    if (!tqsl) return Promise.resolve({ ok: false, error: "TQSL non trovato: installalo da lotw.arrl.org" });
    if (!loc) return Promise.resolve({ ok: false, error: "Station Location di TQSL mancante" });
    // -x: senza finestre; -d: niente richiesta di date; -u: firma e carica;
    // -a compliant: firma i QSO validi e salta quelli già caricati
    const args = ["-x", "-d", "-u", "-a", "compliant", "-l", loc, file];
    return new Promise((resolve) => {
      execFile(tqsl, args, { timeout: 180000 }, (error, stdout, stderr) => {
        const code = error ? (typeof error.code === "number" ? error.code : -1) : 0;
        const text = String(stderr || stdout || "").trim().split(/\r?\n/).slice(-3).join(" ");
        const ok = code === 0 || code === 9;
        resolve({ ok, code, message: TQSL_EXIT[code] ?? `codice ${code}`, detail: text.slice(0, 300) });
      });
    });
  }

  /** Un solo QSO su LoTW (file temporaneo). */
  async lotwUploadRecord(adifRecord, call) {
    if (!this.data.lotwAuto) return null;
    const file = path.join(os.tmpdir(), `cwdecoder-lotw-${Date.now()}.adi`);
    try {
      fs.writeFileSync(file, `CW DECODER CONTEST\n<ADIF_VER:5>3.1.4<PROGRAMID:18>CW DECODER CONTEST<EOH>\n${adifRecord}\n`);
      const r = await this.lotwUploadFile(file);
      this.emit("online:lotw", { call, ...r });
      return r;
    } finally {
      fs.rm(file, { force: true }, () => {});
    }
  }
}

module.exports = { Online };
