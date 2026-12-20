// Velocità del CW ricevuto (IU6CWS 1.7.0).
// Il decoder emette ogni carattere in un fotogramma preciso (30 ms): dalla
// distanza tra i caratteri e dalla loro lunghezza in punti Morse si ricava il
// WPM (parola PARIS = 50 punti). Provato sul contest simulato II9P: errore
// mediano 0,4 WPM.
import { OUTPUT_HOP_LENGTH, SAMPLE_RATE } from "../const";

export const MORSE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
  I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
  Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
  Y: "-.--", Z: "--..", "0": "-----", "1": ".----", "2": "..---", "3": "...--",
  "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  "/": "-..-.", "?": "..--..", ".": ".-.-.-", ",": "--..--",
};

export const FRAME_SECONDS = OUTPUT_HOP_LENGTH / SAMPLE_RATE;

/** Punti Morse di un carattere, spazi interni compresi (A = 5). */
export function morseUnits(char: string): number {
  const code = MORSE[char];
  if (!code) return 0;
  let units = code.length - 1;
  for (const symbol of code) units += symbol === "." ? 1 : 3;
  return units;
}

export type TimedChar = { char: string; startFrame: number };

const MIN_CHARS = 5;
const MIN_WPM = 5;
const MAX_WPM = 70;

/**
 * WPM da una sequenza di caratteri con spazi tra le parole (modalità normale).
 * Conta i punti dal primo all'ultimo carattere: ogni carattere vale i suoi punti
 * più 3 di pausa, ogni spazio 4 in più (pausa tra parole = 7).
 */
export function estimateWpm(chars: TimedChar[]): number | null {
  const letters = chars.filter((c) => c.char !== " ");
  if (letters.length < MIN_CHARS) return null;
  const first = chars.findIndex((c) => c.char !== " ");
  let last = chars.length - 1;
  while (last > first && chars[last].char === " ") last -= 1;
  let units = 0;
  for (let k = first + 1; k <= last; k++) {
    const c = chars[k].char;
    units += c === " " ? 4 : morseUnits(c) + 3;
  }
  const seconds = (chars[last].startFrame - chars[first].startFrame) * FRAME_SECONDS;
  if (seconds <= 0 || units <= 0) return null;
  const wpm = (1.2 * units) / seconds;
  return wpm >= MIN_WPM && wpm <= MAX_WPM ? wpm : null;
}

/**
 * WPM dal testo del Pile-up, dove ogni posizione è un fotogramma e gli spazi
 * tra parole non si distinguono dai vuoti: mediana delle velocità tra coppie di
 * caratteri vicini, così le pause tra parole (troppo lente) non contano.
 */
export function estimateWpmFromFrames(displayText: string): number | null {
  const marks: TimedChar[] = [];
  Array.from(displayText).forEach((char, frame) => {
    if (char !== " ") marks.push({ char, startFrame: frame });
  });
  if (marks.length < MIN_CHARS) return null;
  const rates: number[] = [];
  for (let k = 1; k < marks.length; k++) {
    const seconds = (marks[k].startFrame - marks[k - 1].startFrame) * FRAME_SECONDS;
    const units = morseUnits(marks[k].char) + 3;
    if (seconds > 0 && units > 3) rates.push((1.2 * units) / seconds);
  }
  if (rates.length < MIN_CHARS - 1) return null;
  rates.sort((a, b) => a - b);
  const median = rates[Math.floor(rates.length / 2)];
  return median >= MIN_WPM && median <= MAX_WPM ? median : null;
}

/** Media mobile semplice degli ultimi valori validi. */
export function smoothWpm(values: (number | null)[], count = 3): number | null {
  const valid = values.filter((v): v is number => v != null).slice(-count);
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

/**
 * WPM da caratteri con il fotogramma contato dall'avvio (IU6CWS 1.9.1), che
 * possono venire da più segmenti confermati anche corti ("CQ", "DE").
 * Per ogni coppia di lettere vicine: punti Morse della prima + 3 di pausa,
 * + 4 se c'è uno spazio tra parole in mezzo, diviso il tempo tra le due.
 * Si tiene la media della metà centrale: le pause tra un passaggio e l'altro
 * (troppo lente) e gli errori di un fotogramma restano fuori.
 */
export function estimateWpmFromPairs(chars: TimedChar[]): number | null {
  const rates: number[] = [];
  let prev: TimedChar | null = null;
  let spaceBetween = false;
  for (const c of chars) {
    if (c.char === " ") {
      spaceBetween = true;
      continue;
    }
    const units = morseUnits(c.char);
    if (prev && units > 0) {
      // dall'inizio della prima all'inizio della seconda: la prima lettera,
      // la pausa tra lettere (3) e, se c'è, il resto della pausa tra parole (4)
      const seconds = (c.startFrame - prev.startFrame) * FRAME_SECONDS;
      const total = morseUnits(prev.char) + 3 + (spaceBetween ? 4 : 0);
      if (seconds > 0) rates.push((1.2 * total) / seconds);
    }
    if (units > 0) prev = c;
    spaceBetween = false;
  }
  if (rates.length < MIN_CHARS - 1) return null;
  rates.sort((a, b) => a - b);
  const from = Math.floor(rates.length / 4);
  const to = Math.max(from + 1, Math.ceil((rates.length * 3) / 4));
  const middle = rates.slice(from, to);
  const value = middle.reduce((a, b) => a + b, 0) / middle.length;
  return value >= MIN_WPM && value <= MAX_WPM ? value : null;
}
