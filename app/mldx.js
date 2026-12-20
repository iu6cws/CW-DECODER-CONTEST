// Collegamento con MacLoggerDX (IU6CWS).
// - Legge frequenza, banda e modo dal "UDP Broadcast" di MacLoggerDX
//   (Preferenze > Station > UDP Broadcast, porta 9932).
// - Se il broadcast non arriva, legge frequenza e modo via AppleScript.
// - Con AppleScript apre la scheda del nominativo (lookup) e registra il QSO
//   con i rapporti inviato/ricevuto (setRSTS, setRSTR, setNOTE, log).
// AppleScript viene inviato solo se MacLoggerDX è già aperto: non lo avvia mai.
"use strict";

const dgram = require("node:dgram");
const { execFile } = require("node:child_process");

const UDP_PORT = 9932;

/** "[Radio Report:RxMHz:18.15400, TxMHz:18.15400, Band:17M, Mode:USB, Power:5]" */
function parseReport(text) {
  const s = String(text).trim().replace(/^\[/, "").replace(/\]\s*$/, "");
  const colon = s.indexOf(":");
  if (colon < 0) return null;
  const type = s.slice(0, colon).trim();
  const fields = {};
  for (const part of s.slice(colon + 1).split(/,\s*(?=[A-Za-z_][A-Za-z0-9_ ]*:)/)) {
    const i = part.indexOf(":");
    if (i > 0) fields[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return { type, fields };
}

const cleanCall = (call) => String(call ?? "").toUpperCase().replace(/[^A-Z0-9/]/g, "").slice(0, 20);
// "5NN" → "599", "ENN" → "599"... MacLoggerDX vuole cifre.
const cleanRst = (rst) => {
  const digits = String(rst ?? "").toUpperCase().replace(/N/g, "9").replace(/T/g, "0").replace(/E/g, "5").replace(/[^0-9]/g, "");
  return digits.slice(0, 3);
};
const asString = (text) => `"${String(text ?? "").replace(/[\\"]/g, "\\$&").replace(/[\r\n]+/g, " ").slice(0, 200)}"`;

function osascript(lines) {
  return new Promise((resolve) => {
    execFile("osascript", lines.flatMap((l) => ["-e", l]), { timeout: 15000 }, (error, stdout, stderr) => {
      resolve({ ok: !error, out: String(stdout ?? "").trim(), error: error ? String(stderr || error.message).trim() : "" });
    });
  });
}

// Esegue i comandi solo se MacLoggerDX è aperto. Un elemento { delay: s }
// mette una pausa fuori dal blocco "tell" (alcuni macOS non la accettano dentro).
function tellMldx(commands) {
  const lines = ['if application "MacLoggerDX" is running then'];
  let open = false;
  for (const c of commands) {
    if (typeof c === "object" && c.delay) {
      if (open) lines.push("end tell");
      open = false;
      lines.push(`delay ${Number(c.delay)}`);
      continue;
    }
    if (!open) lines.push('tell application "MacLoggerDX"');
    open = true;
    lines.push(c);
  }
  if (open) lines.push("end tell");
  lines.push("else", 'return "NOT_RUNNING"', "end if");
  return osascript(lines);
}

class MacLoggerDX {
  constructor(emit) {
    this.emit = emit; // (channel, payload) => void
    this.socket = null;
    this.lastUdpAt = 0;
    this.lastLookup = "";
    this.pollTimer = null;
    this.radio = null;
  }

  start() {
    if (process.platform !== "darwin") return;
    try {
      const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
      sock.on("message", (msg) => this.onUdp(msg.toString("utf8")));
      sock.on("error", () => {
        try { sock.close(); } catch { /* già chiuso */ }
        this.socket = null;
      });
      sock.bind(UDP_PORT, () => {
        try { sock.setBroadcast(true); } catch { /* non indispensabile */ }
      });
      this.socket = sock;
    } catch {
      this.socket = null;
    }
    // Se il broadcast UDP tace, leggi la frequenza via AppleScript ogni 3 s.
    this.pollTimer = setInterval(() => {
      if (Date.now() - this.lastUdpAt > 10000) void this.pollRadio();
    }, 3000);
  }

  stop() {
    clearInterval(this.pollTimer);
    try { this.socket?.close(); } catch { /* già chiuso */ }
  }

  onUdp(text) {
    const report = parseReport(text);
    if (!report) return;
    if (report.type === "Radio Report") {
      this.lastUdpAt = Date.now();
      const f = report.fields;
      this.setRadio({
        mhz: Number.parseFloat(f.RxMHz ?? f.TxMHz ?? ""),
        band: f.Band ?? "",
        mode: f.Mode ?? "",
        source: "udp",
      });
    } else if (report.type === "Lookup Report") {
      this.emit("mldx:lookup", report.fields);
    } else if (report.type === "Log Report") {
      this.emit("mldx:logged", report.fields);
    }
  }

  setRadio(radio) {
    if (!Number.isFinite(radio.mhz) || radio.mhz <= 0) return;
    this.radio = { ...radio, at: Date.now() };
    this.emit("mldx:radio", this.radio);
  }

  async pollRadio() {
    const r = await tellMldx(['set f to (get frequency) as text', 'set m to (get mode) as text', 'return f & "|" & m']);
    if (!r.ok || r.out === "NOT_RUNNING" || !r.out.includes("|")) {
      if (this.radio && Date.now() - this.radio.at > 15000) {
        this.radio = null;
        this.emit("mldx:radio", null);
      }
      return;
    }
    const [f, mode] = r.out.split("|");
    let value = Number.parseFloat(f.replace(",", "."));
    // la frequenza può arrivare in MHz, kHz o Hz
    if (value > 1e6) value /= 1e6;
    else if (value > 1000) value /= 1000;
    this.setRadio({ mhz: value, band: bandOf(value), mode: mode.trim(), source: "applescript" });
  }

  /** Apre il nominativo nel pannello DX di MacLoggerDX. */
  async lookup(call) {
    const c = cleanCall(call);
    if (c.length < 3) return { ok: false, error: "call" };
    const r = await tellMldx([`lookup ${asString(c)}`]);
    if (r.out === "NOT_RUNNING") return { ok: false, error: "not_running" };
    if (r.ok) this.lastLookup = c;
    return { ok: r.ok, error: r.error };
  }

  /**
   * Sposta la radio (IU6CWS 1.7.0): AppleScript setVFOandMode "14.02550 CW".
   * MacLoggerDX passa il comando alla radio collegata.
   */
  async qsy(hz, mode) {
    const value = Number(hz);
    if (!Number.isFinite(value) || value < 100000 || value > 1.5e9) return { ok: false, error: "frequency" };
    const m = String(mode || this.radio?.mode || "CW").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 8) || "CW";
    const r = await tellMldx([`setVFOandMode ${asString(`${(value / 1e6).toFixed(5)} ${m}`)}`]);
    if (r.out === "NOT_RUNNING") return { ok: false, error: "not_running" };
    if (r.ok) {
      // la frequenza nuova arriva col prossimo broadcast; intanto aggiorna la barra
      this.setRadio({ ...(this.radio ?? { band: "", mode: m, source: "applescript" }), mhz: value / 1e6, band: bandOf(value / 1e6) });
    }
    return { ok: r.ok, error: r.error };
  }

  /** Registra il QSO: lookup (se non già fatto), rapporti, numeri, note, log. */
  async log({ call, rstSent, rstRcvd, note, nrSent, nrRcvd }) {
    const c = cleanCall(call);
    if (c.length < 3) return { ok: false, error: "call" };
    const cmds = [];
    if (this.lastLookup !== c) {
      // il lookup è asincrono: attendi che MacLoggerDX abbia compilato i campi
      cmds.push(`lookup ${asString(c)}`, { delay: 2 });
    }
    const s = cleanRst(rstSent);
    const rcv = cleanRst(rstRcvd);
    if (s) cmds.push(`setRSTS ${s}`);
    if (rcv) cmds.push(`setRSTR ${rcv}`);
    // numero ricevuto nel campo RCVD; quello inviato nelle note (MacLoggerDX non ha un campo apposta)
    const rcvdNr = String(nrRcvd ?? "").replace(/[^0-9A-Z]/gi, "").slice(0, 10);
    const sentNr = String(nrSent ?? "").replace(/[^0-9A-Z]/gi, "").slice(0, 10);
    if (rcvdNr) cmds.push(`setRCVD ${asString(rcvdNr)}`);
    const fullNote = [String(note ?? "").trim(), sentNr ? `TX ${sentNr}` : "", rcvdNr ? `RX ${rcvdNr}` : ""].filter(Boolean).join(" ");
    if (fullNote) cmds.push(`setNOTE ${asString(fullNote)}`);
    cmds.push("log");
    const r = await tellMldx(cmds);
    if (r.out === "NOT_RUNNING") return { ok: false, error: "not_running" };
    if (r.ok) this.lastLookup = "";
    return { ok: r.ok, error: r.error };
  }
}

function bandOf(mhz) {
  const bands = [
    [1.8, 2, "160M"], [3.5, 4, "80M"], [5.3, 5.45, "60M"], [7, 7.3, "40M"], [10.1, 10.15, "30M"],
    [14, 14.35, "20M"], [18.068, 18.168, "17M"], [21, 21.45, "15M"], [24.89, 24.99, "12M"],
    [28, 29.7, "10M"], [50, 54, "6M"], [144, 148, "2M"], [430, 440, "70CM"],
  ];
  return bands.find(([lo, hi]) => mhz >= lo && mhz <= hi)?.[2] ?? "";
}

module.exports = { MacLoggerDX, parseReport, cleanCall, cleanRst, asString, bandOf };
