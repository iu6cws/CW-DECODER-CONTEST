// Keyer CW per CW DECODER (IU6CWS).
// Trasforma il testo in punti e linee e manipola la radio alzando e
// abbassando una linea della porta seriale (DTR o RTS). Sull'FTDX101MP si
// usa la porta USB "Standard" con il menu PC KEYING = DTR, così la porta CAT
// ("Enhanced") resta libera per MacLoggerDX.
"use strict";

const MORSE = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
  I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
  Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
  Y: "-.--", Z: "--..",
  0: "-----", 1: ".----", 2: "..---", 3: "...--", 4: "....-", 5: ".....",
  6: "-....", 7: "--...", 8: "---..", 9: "----.",
  "/": "-..-.", "?": "..--..", ".": ".-.-.-", ",": "--..--", "=": "-...-",
  "+": ".-.-.", "-": "-....-", "(": "-.--.", ")": "-.--.-", "'": ".----.",
  ":": "---...", "@": ".--.-.", "!": "-.-.--", '"': ".-..-.",
};
// Prosegni scritti tra parentesi angolari, es. <SK> <KN> <AR> <BT> <AS>.
const PROSIGNS = { SK: "...-.-", KN: "-.--.", AR: ".-.-.", BT: "-...-", AS: ".-...", BK: "-...-.-" };

const MIN_WPM = 5;
const MAX_WPM = 60;
// Nessun elemento dura così tanto: se succede, rilascia il tasto per sicurezza.
const MAX_KEY_DOWN_MS = 3000;
const SPIN_MS = 2;

/** Divide il testo in simboli: un carattere, uno spazio, o un prosegno. */
function tokenize(text) {
  const out = [];
  const s = String(text).toUpperCase();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "<") {
      const end = s.indexOf(">", i);
      const name = end > i ? s.slice(i + 1, end) : "";
      if (PROSIGNS[name]) {
        out.push({ text: s.slice(i, end + 1), code: PROSIGNS[name] });
        i = end;
        continue;
      }
    }
    if (/\s/.test(ch)) out.push({ text: " ", code: " " });
    else if (MORSE[ch]) out.push({ text: ch, code: MORSE[ch] });
    // caratteri sconosciuti: ignorati
  }
  return out;
}

const clampWpm = (wpm) => Math.max(MIN_WPM, Math.min(MAX_WPM, Number(wpm) || 20));

class CwKeyer {
  /**
   * @param {(down: boolean) => Promise<void>|void} setLine alza/abbassa il tasto
   * @param {{ now?: () => number, onProgress?: (s: object) => void }} opts
   */
  constructor(setLine, opts = {}) {
    this.setLine = setLine;
    this.now = opts.now ?? (() => performance.now());
    this.onProgress = opts.onProgress ?? (() => {});
    this.queue = [];
    this.wpm = 25;
    this.running = false;
    this.generation = 0;
    this.keyDown = false;
    this.sent = 0;
  }

  setWpm(wpm) {
    this.wpm = clampWpm(wpm);
  }

  /** Aggiunge testo in coda; parte subito se il keyer è fermo. */
  send(text) {
    const tokens = tokenize(text);
    if (tokens.length === 0) return;
    this.queue.push(...tokens);
    this.emit();
    if (!this.running) void this.run(this.generation);
  }

  /** Ferma subito la trasmissione e svuota la coda. */
  async stop() {
    this.generation += 1;
    this.queue = [];
    this.running = false;
    await this.key(false);
    this.emit();
  }

  status() {
    return {
      busy: this.running || this.queue.length > 0,
      pending: this.queue.map((t) => t.text).join(""),
      sent: this.sent,
      wpm: this.wpm,
    };
  }

  emit() {
    this.onProgress(this.status());
  }

  async key(down) {
    if (this.keyDown === down) return;
    this.keyDown = down;
    await this.setLine(down);
  }

  /** Attende fino all'istante t (ms) con un timer e poi un breve ciclo attivo. */
  async waitUntil(t, generation) {
    for (;;) {
      if (generation !== this.generation) return false;
      const left = t - this.now();
      if (left <= 0) return true;
      if (left > SPIN_MS + 1) {
        await new Promise((r) => setTimeout(r, left - SPIN_MS));
      } else {
        while (this.now() < t) {
          /* attesa attiva per la precisione dell'ultimo millisecondo */
        }
        return generation === this.generation;
      }
    }
  }

  async run(generation) {
    this.running = true;
    let t = this.now();
    let prevWasChar = false;
    while (generation === this.generation && this.queue.length > 0) {
      const dit = 1200 / this.wpm; // standard PARIS
      const token = this.queue.shift();
      if (token.code === " ") {
        // tra le parole 7 punti in tutto: 1 è già contato dopo l'ultimo elemento
        t += 6 * dit;
        if (!(await this.waitUntil(t, generation))) return;
        prevWasChar = false;
      } else {
        if (prevWasChar) t += 2 * dit; // completa i 3 punti tra i caratteri
        const elements = token.code;
        for (let i = 0; i < elements.length; i++) {
          if (!(await this.waitUntil(t, generation))) return;
          await this.key(true);
          const len = elements[i] === "." ? dit : 3 * dit;
          t += Math.min(len, MAX_KEY_DOWN_MS);
          if (!(await this.waitUntil(t, generation))) {
            await this.key(false);
            return;
          }
          await this.key(false);
          t += dit; // pausa tra gli elementi
        }
        prevWasChar = true;
      }
      this.sent += token.text.length;
      this.emit();
      // se il keyer è rimasto indietro (es. Mac occupato) non recuperare di corsa
      if (this.now() > t + dit) t = this.now();
    }
    if (generation === this.generation) {
      this.running = false;
      await this.key(false);
      this.emit();
    }
  }
}

module.exports = { CwKeyer, tokenize, MORSE, PROSIGNS, clampWpm };
