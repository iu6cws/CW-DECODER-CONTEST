// Paese DXCC, distanza e direzione di un nominativo; Super Check Partial
// (IU6CWS 1.7.0). I dati sono nell'app (public/data) e funzionano senza rete.
//   cty.json     da cty.dat di AD1C (country-files.com), vedi tools/gen_cty.py
//   MASTER.SCP   da supercheckpartial.com, aggiornabile dalle impostazioni

// ------------------------------------------------------------------ paesi
type CtyData = {
  v: string;
  e: [string, string, number, number, number, number, string][];
  p: Record<string, number>;
  x: Record<string, number>;
};

export type DxccInfo = {
  name: string;
  continent: string;
  cqZone: number;
  ituZone: number;
  lat: number;
  lon: number;
  prefix: string;
};

let cty: CtyData | null = null;
let ctyPromise: Promise<CtyData | null> | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Avvisa quando i dati (paesi o SCP) sono pronti o cambiano. */
export function onDxDataChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function loadCty(): Promise<CtyData | null> {
  if (!ctyPromise) {
    ctyPromise = fetch("/data/cty.json")
      .then((r) => (r.ok ? (r.json() as Promise<CtyData>) : null))
      .then((data) => {
        cty = data;
        notify();
        return data;
      })
      .catch(() => null);
  }
  return ctyPromise;
}

// suffissi che non cambiano il paese
const IGNORED_SUFFIX = /^(P|M|MM|AM|QRP|QRPP|A|B|LH|J|E|T|R)$/;

/** Parte del nominativo da cui si ricava il paese (EA8/IU6CWS → EA8, IU6CWS/8 → IU8CWS). */
export function dxccCall(raw: string): string {
  const call = raw.toUpperCase().replace(/[^A-Z0-9/]/g, "");
  const parts = call.split("/").filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  const kept = parts.filter((p) => !IGNORED_SUFFIX.test(p));
  if (kept.length === 1) return kept[0];
  const [a, b] = kept;
  // IU6CWS/8 → IU8CWS (stesso paese, altra area)
  if (/^[0-9]$/.test(b)) return a.replace(/[0-9](?=[A-Z]*$)/, b);
  if (/^[0-9]$/.test(a)) return b.replace(/[0-9](?=[A-Z]*$)/, a);
  // EA8/IU6CWS oppure IU6CWS/EA8: conta la parte più corta (il prefisso)
  return a.length <= b.length ? a : b;
}

export function lookupDxcc(rawCall: string): DxccInfo | null {
  if (!cty) {
    void loadCty();
    return null;
  }
  const full = rawCall.toUpperCase();
  let index = cty.x[full];
  if (index === undefined) {
    const call = dxccCall(full);
    for (let len = Math.min(call.length, 8); len > 0 && index === undefined; len--) {
      index = cty.p[call.slice(0, len)];
    }
  }
  if (index === undefined) return null;
  const [name, continent, cqZone, ituZone, lat, lon, prefix] = cty.e[index];
  return { name, continent, cqZone, ituZone, lat, lon, prefix };
}

// ------------------------------------------------------------- geografia
/** Locatore Maidenhead (4 o 6 caratteri) → centro del quadrato. */
export function locatorToLatLon(locator: string): { lat: number; lon: number } | null {
  const l = locator.trim().toUpperCase();
  if (!/^[A-R]{2}[0-9]{2}([A-X]{2})?$/.test(l)) return null;
  let lon = (l.charCodeAt(0) - 65) * 20 - 180 + Number(l[2]) * 2;
  let lat = (l.charCodeAt(1) - 65) * 10 - 90 + Number(l[3]);
  if (l.length === 6) {
    lon += ((l.charCodeAt(4) - 65) * 5) / 60 + 2.5 / 60;
    lat += ((l.charCodeAt(5) - 65) * 2.5) / 60 + 1.25 / 60;
  } else {
    lon += 1;
    lat += 0.5;
  }
  return { lat, lon };
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const EARTH_KM = 6371;

/** Direzione (gradi da nord) e distanza (km) per il percorso breve. */
export function bearingDistance(
  from: { lat: number; lon: number },
  to: { lat: number; lon: number },
): { bearing: number; km: number } {
  const p1 = rad(from.lat), p2 = rad(to.lat), dl = rad(to.lon - from.lon);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const bearing = (deg(Math.atan2(y, x)) + 360) % 360;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const km = 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
  return { bearing: Math.round(bearing), km: Math.round(km) };
}

// --------------------------------------------------------- Super Check Partial
let scpCalls: string[] = [];
let scpSet = new Set<string>();
let scpVersion = "";
const nearestCache = new Map<string, string[]>();

export function setScpText(text: string) {
  const calls: string[] = [];
  let version = "";
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim().toUpperCase();
    if (!l) continue;
    if (l.startsWith("#")) {
      const m = /RELEASE\s+([0-9.-]+)/.exec(l);
      if (m) version = m[1];
      continue;
    }
    if (l.startsWith("!!")) continue;
    if (/^[A-Z0-9/]{3,15}$/.test(l)) calls.push(l);
  }
  if (calls.length < 1000) return false; // file sbagliato: tieni quello di prima
  scpCalls = calls.sort();
  scpSet = new Set(calls);
  scpVersion = version;
  nearestCache.clear();
  notify();
  return true;
}

export const scpInfo = () => ({ count: scpCalls.length, version: scpVersion });
export const scpReady = () => scpCalls.length > 0;

/** null se l'SCP non è caricato. */
export function scpKnown(call: string): boolean | null {
  if (!scpReady()) return null;
  return scpSet.has(call.toUpperCase());
}

/** Nominativi che contengono il pezzo scritto (come il Check Partial dei programmi da contest). */
export function scpPartial(fragment: string, limit = 12): string[] {
  const f = fragment.toUpperCase();
  if (f.length < 2 || !scpReady()) return [];
  const out: string[] = [];
  for (const c of scpCalls) {
    if (c.includes(f)) {
      out.push(c);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** Distanza di modifica al massimo 1 (una lettera sbagliata, in più o in meno). */
function withinOneEdit(a: string, b: string): boolean {
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (la > lb) i++;
    else if (lb > la) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

/** Nominativi noti a una lettera di distanza: probabili correzioni di una decodifica sbagliata. */
export function scpNearest(call: string, limit = 5): string[] {
  const c = call.toUpperCase();
  if (!scpReady() || c.length < 3) return [];
  const cached = nearestCache.get(c);
  if (cached) return cached;
  const out: string[] = [];
  for (const known of scpCalls) {
    if (known !== c && withinOneEdit(c, known)) {
      out.push(known);
      if (out.length >= limit) break;
    }
  }
  if (nearestCache.size > 500) nearestCache.clear();
  nearestCache.set(c, out);
  return out;
}

/** Carica l'SCP: prima quello aggiornato dall'utente (app Electron), poi quello incluso. */
let scpPromise: Promise<void> | null = null;
export function loadScp(): Promise<void> {
  if (!scpPromise) {
    scpPromise = (async () => {
      try {
        const saved = await window.deepcw?.dx?.scpText();
        if (saved && setScpText(saved)) return;
      } catch {
        /* uso quello incluso */
      }
      try {
        const r = await fetch("/data/MASTER.SCP");
        if (r.ok) setScpText(await r.text());
      } catch {
        /* senza SCP le funzioni restano spente */
      }
    })();
  }
  return scpPromise;
}
