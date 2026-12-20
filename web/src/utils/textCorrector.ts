// Correzione del testo decodificato (IU6CWS 1.8.0).
//
// La rete neurale a volte non sente la pausa tra due parole (F5OKBF5OKB,
// CQCQDE) o ne sente una di troppo dentro un nominativo (IU0 OYT). Qui si
// rimettono a posto le parole guardando quanto "ha senso" ogni pezzo:
//   - parole CW e abbreviazioni comuni (CQ, DE, TU, 5NN, 73...)
//   - nominativi noti: Super Check Partial, il mio, quelli già decodificati
//     da soli almeno due volte in questa sessione
//   - forma da nominativo, rapporto RST, numeri
// e scegliendo la divisione col punteggio migliore (programmazione dinamica).
// Il numero di gara dopo il rapporto viene scritto in cifre (5NN T41 → 5NN 041).
//
// Lavora su testo e tempi dei caratteri insieme, così il riascolto delle
// parole e la confidenza dei caratteri continuano a funzionare.
import type { InferenceCharacterSpan } from "./inferenceProtocol";
import { uncut } from "./exchange";

/** Parole e abbreviazioni che si sentono in un QSO o in gara. */
const WORDS = new Set(
  (
    "CQ DE K KN BK R RR TU TNX TKS TNK FB OM YL XYL QSL QRZ QRL QRM QRN QSB QTH " +
    "QRS QRQ QRP QRO QRT QRX QSY QSO QSK RST UR URS NAME OP HR HW HW? WX ES GM GA GE GN GL GD " +
    "73 88 TEST AGN PSE NR NIL CALL CL ANT RIG PWR W TEMP SRI HI MNI CUL CU CFM " +
    "ABT ALL BEST DR FER FOR AND THE IS IN TO MY ON UP DN DWN LID " +
    "OK YES NO HPE HOPE NICE GUD GOOD FINE CONDX SIG SIGS RPT WID WIT ABT TIME " +
    "YAGI DIPOLE VERT LOOP BEAM WIRE KW WATTS ITU CQZ ZONE EU DX POTA SOTA WWFF IOTA " +
    "UFB VY HERE THERE PWR QRU QSP AGE YRS LIC GUD DX DXPEDITION EXPEDITION " +
    // parole intere comuni nei QSO: non vanno mai spezzate
    "ANTENNA ANTENNAS WINDOM INVERTED DIPOLE VERTICAL YAGI BEAM LOOP WIRE TOWER TUNER " +
    "CONTEST OPERATOR ENGINEER RETIRED STATION RADIO TRANSCEIVER RIG KEY PADDLE BUG " +
    "WEATHER SUNNY CLOUDY RAIN RAINY SNOW WINDY COLD HOT WARM TEMP " +
    "PORTABLE MOBILE SUMMIT PARK ISLAND CLUB MEMBER CONDITIONS PROPAGATION SIGNAL " +
    "TODAY TOMORROW TONIGHT MORNING EVENING NIGHT WEEK YEAR YEARS " +
    "THANKS THANK NICE MEET AGAIN SOON BEST REGARDS WISHES FROM WITH VERY MUCH " +
    "NAME QTH LOC LOCATOR GRID POWER WATTS AMP AMPLIFIER YAESU ICOM KENWOOD ELECRAFT " +
    "EE TEE 599 5NN 579 559 589 569 ENN"
  ).split(" "),
);

/** Parole di due lettere comuni anche dentro parole normali (WINDOM → W IN D OM): valgono poco. */
const WEAK_WORDS = new Set("IN TO ON OM OP IS MY ES UP DN HR GA GE GM GN GL GD CU CL FB OK NO AS AN AT BE BY GO HE IF IT ME OR SO US WE".split(" "));

const CALL_RE =
  /^(?:[A-Z0-9]{1,4}\/)?(?:[A-Z]{1,2}|[0-9][A-Z]|[A-Z][0-9])[0-9][A-Z]{1,4}(?:\/[A-Z0-9]{1,4})?$/;
const RST_RE = /^[1-5][1-9N][1-9N]$/;
const NUMBER_RE = /^[0-9]{1,4}$/;

export type CorrectorContext = {
  /** true / false dal Super Check Partial, null se non caricato o spento. */
  scpKnown: (call: string) => boolean | null;
  myCall: string;
  /** Nominativi decodificati da soli in questa sessione, con quante volte. */
  seen: Map<string, number>;
};

/** Quanto un pezzo sembra una parola vera; null = pezzo sconosciuto. */
export function pieceScore(p: string, ctx: CorrectorContext): number | null {
  if (!p) return null;
  if (ctx.myCall && p === ctx.myCall) return 4;
  if (WORDS.has(p)) return p.length === 1 ? 1 : WEAK_WORDS.has(p) ? 1.5 : 3;
  if (RST_RE.test(p)) return 3;
  if (CALL_RE.test(p)) {
    const scp = ctx.scpKnown(p);
    if (scp === true || (ctx.seen.get(p) ?? 0) >= 2) return 4;
    if (scp === false) return 0.5;
    return 2;
  }
  if (NUMBER_RE.test(p)) return p.length === 1 ? 0.3 : 1;
  return null;
}

const UNKNOWN_PIECE = -1.5;
const PER_PIECE = 0.5;
const MIN_GAIN = 1.5;

/**
 * Divide una parola attaccata nei pezzi col punteggio migliore. Restituisce
 * la parola com'è se non c'è una divisione chiaramente migliore.
 */
export function splitWord(w: string, ctx: CorrectorContext): string[] {
  if (w.length < 4 || !/^[A-Z0-9/]+$/.test(w)) return [w];
  const whole = pieceScore(w, ctx);
  if (whole !== null && whole >= 3) return [w]; // parola o nominativo noto: resta intera
  const wholeScore = whole ?? UNKNOWN_PIECE;
  // lo stesso nominativo due volte senza pausa (F5OKBF5OKB)
  const half = w.length / 2;
  if (Number.isInteger(half) && w.slice(0, half) === w.slice(half) && CALL_RE.test(w.slice(0, half))) {
    return [w.slice(0, half), w.slice(half)];
  }
  // Ha già la forma di un nominativo (DE7DEK, IU0OYTK): si divide solo se
  // dentro c'è un nominativo noto e tutto il resto sono parole conosciute.
  const callShaped = CALL_RE.test(w);
  const pieces = splitBest(w, ctx, callShaped, true);
  if (pieces) return pieces;
  // Pezzo sconosciuto attaccato a un nominativo (5NN DL1M DU): meglio
  // riprovare senza pezzi sconosciuti (5NN DL1MDU).
  return splitBest(w, ctx, callShaped, false, wholeScore) ?? [w];

  function splitBest(
    word: string,
    c: CorrectorContext,
    callLike: boolean,
    allowUnknown: boolean,
    base = wholeScore,
  ): string[] | null {
    const n = word.length;
    type Best = { score: number; cuts: number[]; scores: (number | null)[] };
    const best: (Best | null)[] = new Array(n + 1).fill(null);
    best[0] = { score: 0, cuts: [], scores: [] };
    for (let i = 1; i <= n; i++) {
      for (let j = Math.max(0, i - 12); j < i; j++) {
        const prev = best[j];
        if (!prev) continue;
        const s = pieceScore(word.slice(j, i), c);
        if (s === null && (!allowUnknown || callLike)) continue;
        if (callLike && s !== null && s < 1) continue;
        const score = prev.score + (s ?? UNKNOWN_PIECE) - PER_PIECE;
        if (!best[i] || score > best[i]!.score) {
          best[i] = { score, cuts: [...prev.cuts, i], scores: [...prev.scores, s] };
        }
      }
    }
    const b = best[n];
    if (!b || b.cuts.length < 2) return null;
    const out: string[] = [];
    let start = 0;
    for (const cut of b.cuts) {
      out.push(word.slice(start, cut));
      start = cut;
    }
    // lo stesso nominativo ripetuto (F5OKBF5OKB) è sicuro anche senza SCP
    const repeated = out.filter((p, k) => CALL_RE.test(p) && out.indexOf(p) !== k).length;
    const strong =
      b.scores.reduce<number>(
        (sum, sc, k) => sum + (sc !== null && sc >= 3 ? 1 : WEAK_WORDS.has(out[k]) ? 0.5 : 0),
        0,
      ) + 2 * repeated;
    const hasDigitPiece = out.some((p, k) => b.scores[k] !== null && /[0-9]/.test(p));
    // senza rapporti, numeri o nominativi servono almeno due parole sicure
    // (ANTON resta intero, CQTEST diventa CQ TEST)
    if (strong < (hasDigitPiece ? 1 : 2)) return null;
    const unknown = b.scores.filter((s) => s === null).length;
    if (b.score < base - PER_PIECE + MIN_GAIN) return null;
    // dentro un "nominativo" serve un nominativo noto, oppure solo parole
    // sicure se l'SCP dice che il tutto non esiste (GE5NN → GE 5NN)
    if (
      callLike &&
      !b.scores.some((s) => s === 4) &&
      !(c.scpKnown(word) === false && b.scores.every((s) => s !== null && s >= 3)) &&
      repeated === 0
    )
      return null;
    // pezzi sconosciuti: uno ogni due pezzi sicuri (CMTCQDE → CMT CQ DE,
    // YURRST579H → Y UR RST 579 H); oltre il primo solo di 1-2 lettere, e
    // mai accanto a un nominativo
    const unknownPieces = out.filter((_, k) => b.scores[k] === null);
    const shortOnly = unknownPieces.every((p) => p.length <= 2);
    // più frammenti corti solo in mezzo a rapporti, numeri o nominativi (YURRST579H)
    if (unknown > 0 && strong < (shortOnly && hasDigitPiece ? unknown + 1 : 2 * unknown)) return null;
    if (unknown > 1 && unknownPieces.filter((p) => p.length > 2).length > 1) return null;
    for (let k = 0; k < out.length; k++) {
      if (b.scores[k] !== null) continue;
      if ([out[k - 1], out[k + 1]].some((p) => p && CALL_RE.test(p))) return null;
    }
    return out;
  }
}

/** Due pezzi vicini che insieme fanno un nominativo noto (IU0 OYT → IU0OYT). */
export function shouldJoin(a: string, b: string, ctx: CorrectorContext): boolean {
  const joined = a + b;
  if (!CALL_RE.test(joined)) return false;
  const known =
    ctx.scpKnown(joined) === true || (ctx.seen.get(joined) ?? 0) >= 2 || joined === ctx.myCall;
  if (!known) return false;
  // se uno dei due è già una parola sicura non si tocca (es. "DE K")
  const sa = pieceScore(a, ctx) ?? 0;
  const sb = pieceScore(b, ctx) ?? 0;
  return sa < 3 && sb < 3;
}

/** Numero di gara dopo il rapporto con le cifre abbreviate (T41 → 041). */
export function uncutAfterRst(prev: string | undefined, w: string): string {
  if (!prev || !RST_RE.test(prev) || RST_RE.test(w)) return w;
  if (!/^[0-9TONAE]{2,4}$/.test(w) || !/[0-9]/.test(w) || /^[0-9]+$/.test(w)) return w;
  return uncut(w);
}

// ------------------------------------------------------------ testo + tempi
type Lane = { text: string; characterSpans: InferenceCharacterSpan[] };
type Word = { chars: InferenceCharacterSpan[] };

function laneWords(lane: Lane): { words: Word[]; spaces: InferenceCharacterSpan[] } | null {
  const chars = Array.from(lane.text);
  if (chars.length !== lane.characterSpans.length) return null;
  const words: Word[] = [];
  const spaces: InferenceCharacterSpan[] = [];
  let cur: InferenceCharacterSpan[] = [];
  chars.forEach((c, i) => {
    const span = { ...lane.characterSpans[i], char: c };
    if (c === " ") {
      if (cur.length) {
        words.push({ chars: cur });
        cur = [];
      }
      spaces.push(span);
    } else cur.push(span);
  });
  if (cur.length) words.push({ chars: cur });
  return { words, spaces };
}

const wordText = (w: Word) => w.chars.map((c) => c.char).join("");

/** Nominativi decodificati come parola a sé, per riconoscere quelli che tornano. */
export function countSeenCalls(lanes: (Lane | null | undefined)[]): Map<string, number> {
  const seen = new Map<string, number>();
  for (const lane of lanes) {
    if (!lane?.text) continue;
    for (const w of lane.text.split(" ")) {
      if (w.length >= 4 && CALL_RE.test(w)) seen.set(w, (seen.get(w) ?? 0) + 1);
    }
  }
  return seen;
}

/** Testo corretto di un segmento; restituisce lo stesso oggetto se non cambia nulla. */
export function correctLane<T extends Lane>(lane: T, ctx: CorrectorContext): T {
  const parsed = laneWords(lane);
  if (!parsed || parsed.words.length === 0) return lane;
  const { words } = parsed;
  let changed = false;

  // 1. pezzi da riunire
  const joined: Word[] = [];
  for (const w of words) {
    const last = joined[joined.length - 1];
    if (last && shouldJoin(wordText(last), wordText(w), ctx)) {
      joined[joined.length - 1] = { chars: [...last.chars, ...w.chars] };
      changed = true;
    } else joined.push(w);
  }

  // 2. parole attaccate da dividere, 3. numeri dopo il rapporto
  const out: Word[] = [];
  for (const w of joined) {
    const text = wordText(w);
    const pieces = splitWord(text, ctx);
    let pos = 0;
    for (const piece of pieces) {
      const prev = out.length ? wordText(out[out.length - 1]) : undefined;
      const fixed = uncutAfterRst(prev, piece);
      const chars = w.chars.slice(pos, pos + piece.length).map((c, k) =>
        fixed[k] === c.char ? c : { ...c, char: fixed[k] },
      );
      if (fixed !== piece) changed = true;
      out.push({ chars });
      pos += piece.length;
    }
    if (pieces.length > 1) changed = true;
  }
  if (!changed) return lane;

  // ricostruzione: uno spazio tra le parole, con i tempi a metà tra le due
  const spans: InferenceCharacterSpan[] = [];
  out.forEach((w, i) => {
    if (i > 0) {
      const a = spans[spans.length - 1];
      const b = w.chars[0];
      const mid = Math.round((a.endFrame + b.startFrame) / 2);
      spans.push({ char: " ", startFrame: Math.min(mid, b.startFrame), endFrame: Math.max(mid, a.endFrame), confidence: 1 });
    }
    spans.push(...w.chars);
  });
  return { ...lane, text: spans.map((s) => s.char).join(""), characterSpans: spans };
}
