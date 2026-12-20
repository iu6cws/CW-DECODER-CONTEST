// Riempimento automatico dei campi del QSO dal testo decodificato (IU6CWS 1.7.0).
// - Nominativo: l'ultimo nominativo decodificato che non è il mio.
// - Rapporto e numero: "5NN 15", "599 015", "5NN TT5"... dopo il nominativo
//   della stazione, se c'è. Le cifre abbreviate (T=0, N=9, A=1, E=5, O=0)
//   vengono convertite.

const CALLSIGN_RE =
  /(?<![A-Z0-9/])(?:[A-Z0-9]{1,4}\/)?(?:[A-Z]{1,2}|[0-9][A-Z]|[A-Z][0-9])[0-9][A-Z]{1,4}(?:\/[A-Z0-9]{1,4})?(?![A-Z0-9])/g;
// RST: 5NN, 599, 579, 55N... seguito facoltativamente dal numero
const EXCHANGE_RE = /(?<![A-Z0-9])([1-5][1-9NE][1-9N])(?:\s+([0-9TNAEO]{1,5}))?(?![A-Z0-9])/g;

const CUT: Record<string, string> = { T: "0", O: "0", N: "9", A: "1", E: "5" };
export const uncut = (s: string) => s.replace(/[TONAE]/g, (c) => CUT[c] ?? c);

export function lastCallsign(text: string, myCall: string): string | null {
  const mine = myCall.toUpperCase();
  let found: string | null = null;
  for (const m of text.toUpperCase().matchAll(CALLSIGN_RE)) {
    const call = m[0];
    // niente prefissi soli e niente il mio nominativo (anche /P ecc.)
    if (call === mine || call.split("/").includes(mine)) continue;
    found = call;
  }
  return found;
}

export type Exchange = { rst: string; nr: string };

/**
 * Ultimo rapporto (e numero) nel testo. Se c'è il nominativo della stazione
 * conta solo il testo che lo segue. `mine` esclude il rapporto che ho mandato io
 * (se l'audio del mio TX finisce nel decoder).
 */
export function lastExchange(text: string, call: string, mine?: Exchange): Exchange | null {
  let t = text.toUpperCase();
  const c = call.toUpperCase();
  if (c) {
    const at = t.lastIndexOf(c);
    if (at >= 0) t = t.slice(at + c.length);
  }
  let found: Exchange | null = null;
  for (const m of t.matchAll(EXCHANGE_RE)) {
    const rst = uncut(m[1]);
    if (!/^[1-5][1-9][1-9]$/.test(rst)) continue;
    const rawNr = m[2] ?? "";
    // il numero deve contenere almeno una cifra vera, altrimenti "5NN TU" darebbe TU
    const nr = /[0-9]/.test(rawNr) ? uncut(rawNr) : "";
    if (nr && !/^[0-9]+$/.test(nr)) continue;
    if (mine && rst === uncut(mine.rst) && nr && Number(nr) === Number(uncut(mine.nr))) continue;
    found = { rst, nr };
  }
  return found;
}
