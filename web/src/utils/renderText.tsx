// Testo decodificato con nominativi evidenziati e caratteri incerti più
// tenui (IU6CWS 1.7.0).
import type { JSX } from "react";

// Soglie misurate sul contest simulato II9P: sotto 0,85 il carattere è quasi
// sempre in una trasmissione decodificata male.
const CONF_LOW = 0.7;
const CONF_MID = 0.85;
const confClass = (c: number | undefined) =>
  c == null || c >= CONF_MID ? "" : c < CONF_LOW ? "conf-low" : "conf-mid";

// Amateur callsigns such as IU6CWS, K6XX, 9A1A, JO2QOT (optionally /P, /QRP).
const CALLSIGN_PATTERN =
  /(?<![A-Z0-9/])(?:[A-Z]{1,2}|[0-9][A-Z]|[A-Z][0-9])[0-9][A-Z]{1,4}(?:\/[A-Z0-9]{1,4})?(?![A-Z0-9])/g;

export type CallsignOptions = {
  highlight: boolean;
  onClick?: (callsign: string) => void;
  info?: (callsign: string) => { className?: string; title?: string };
};

/**
 * Testo con nominativi evidenziati e caratteri incerti più tenui. `conf` ha
 * un valore per carattere (o manca).
 */
export function renderStyledText(
  text: string,
  conf: (number | undefined)[] | undefined,
  options: CallsignOptions,
  keyPrefix: string,
) {
  const calls: { start: number; end: number; call: string }[] = [];
  if (options.highlight) {
    for (const match of text.matchAll(CALLSIGN_PATTERN)) {
      const start = match.index ?? 0;
      calls.push({ start, end: start + match[0].length, call: match[0] });
    }
  }
  const lowConf = conf?.some((c) => confClass(c) !== "");
  if (calls.length === 0 && !lowConf) return text;

  const chars = Array.from(text);
  // pezzi di testo con la stessa classe di confidenza
  const runs = (from: number, to: number, key: string) => {
    if (!lowConf) return chars.slice(from, to).join("");
    const out: Array<string | JSX.Element> = [];
    let i = from;
    while (i < to) {
      const cls = confClass(conf?.[i]);
      let j = i + 1;
      while (j < to && confClass(conf?.[j]) === cls) j += 1;
      const piece = chars.slice(i, j).join("");
      out.push(cls ? <span key={`${key}-${i}`} className={cls}>{piece}</span> : piece);
      i = j;
    }
    return out;
  };

  const nodes: Array<string | JSX.Element | Array<string | JSX.Element>> = [];
  let last = 0;
  for (const { start, end, call } of calls) {
    if (start > last) nodes.push(runs(last, start, `${keyPrefix}-t${last}`));
    const info = options.info?.(call) ?? {};
    const onClick = options.onClick;
    nodes.push(
      <span
        key={`${keyPrefix}-c${start}`}
        className={`callsign${onClick ? " callsign-click" : ""}${info.className ? ` ${info.className}` : ""}`}
        title={info.title}
        onClick={
          onClick
            ? (event) => {
                event.stopPropagation();
                onClick(call);
              }
            : undefined
        }
      >
        {runs(start, end, `${keyPrefix}-c${start}`)}
      </span>,
    );
    last = end;
  }
  if (last < chars.length) nodes.push(runs(last, chars.length, `${keyPrefix}-t${last}`));
  return nodes.flat();
}

