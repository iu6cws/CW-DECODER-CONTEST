// Contest CW (IU6CWS 2.0.0): i contest più seguiti con il loro scambio, le
// macro F1-F6 adatte, la lettura dello scambio ricevuto dal testo decodificato,
// i doppi e il log Cabrillo.
//
// Scambi presi dai regolamenti ufficiali (dicembre 2026). Prima di un contest
// controlla sempre il regolamento dell'anno: gli organizzatori lo cambiano.
import type { Macro } from "./hooks/useKeyer";
import { lookupDxcc } from "./utils/dx";

/** I miei dati per lo scambio (impostazioni del contest). */
export type MyExchange = {
  cqZone: string; // zona CQ (Italia 15)
  ituZone: string; // zona ITU (Italia 28)
  province: string; // sigla della provincia (ARI DX)
  power: string; // potenza (ARRL DX): 100, KW, 5...
  age: string; // età (All Asian)
  year: string; // anno della prima licenza, 2 cifre (EU HF Championship)
  name: string; // nome (CWops CWT)
  member: string; // numero CWops; vuoto = non socio
  prefix: string; // prefisso DXCC (CQ 160, CWT per i non soci)
  birthDate: string; // data di nascita (AAAA-MM-GG): l'età si calcola da sola
  licenseDate: string; // data della prima licenza (AAAA-MM-GG): l'anno si calcola da solo
};

export const DEFAULT_MY_EXCHANGE: MyExchange = {
  cqZone: "15",
  ituZone: "28",
  province: "",
  power: "100",
  age: "",
  year: "",
  name: "",
  member: "",
  prefix: "I",
  birthDate: "",
  licenseDate: "",
};

/** Età e anno di licenza presi dalle date, se ci sono (l'età il giorno del QSO). */
export function resolveMy(my: MyExchange, at = new Date()): MyExchange {
  const out = { ...my };
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(my.birthDate);
  if (b) {
    let age = at.getUTCFullYear() - Number(b[1]);
    const m = at.getUTCMonth() + 1;
    if (m < Number(b[2]) || (m === Number(b[2]) && at.getUTCDate() < Number(b[3]))) age--;
    if (age > 0 && age < 120) out.age = String(age);
  }
  const l = /^(\d{4})-\d{2}-\d{2}$/.exec(my.licenseDate);
  if (l) out.year = l[1].slice(2);
  return out;
}

/** Che cosa si riceve dall'altra stazione (decide come leggerlo dal testo). */
export type RcvdKind = "serial" | "zone" | "age" | "year" | "power" | "text" | "nameNr";

export type ContestDef = {
  id: string;
  name: string;
  /** Nome per il file Cabrillo (CONTEST:). */
  cabrillo: string;
  /** ADIF CONTEST_ID. */
  adif: string;
  /** Si manda il rapporto (5NN) prima dello scambio. */
  rst: boolean;
  /** Il numero progressivo fa parte dello scambio inviato. */
  serial: (m: MyExchange) => boolean;
  /** Scambio inviato, senza il rapporto. nr = numero progressivo (001...). */
  sent: (m: MyExchange, nr: string) => string;
  rcvd: RcvdKind;
  /** Campi dei miei dati che servono a questo contest. */
  needs: (keyof MyExchange)[];
  cq: string;
  label: { it: string; en: string };
  info: { it: string; en: string };
};

const serialOnly = (): boolean => true;
const never = (): boolean => false;

export const CONTESTS: ContestDef[] = [
  {
    id: "cqww",
    name: "CQ WW DX CW",
    cabrillo: "CQ-WW-CW",
    adif: "CQ-WW-CW",
    rst: true,
    serial: never,
    sent: (m) => m.cqZone,
    rcvd: "zone",
    needs: ["cqZone"],
    cq: "CQ TEST",
    label: { it: "Zona CQ", en: "CQ zone" },
    info: { it: "Ultimo fine settimana completo di novembre. Scambio: RST + zona CQ (Italia 15).", en: "Last full weekend of November. Exchange: RST + CQ zone." },
  },
  {
    id: "cqwpx",
    name: "CQ WPX CW",
    cabrillo: "CQ-WPX-CW",
    adif: "CQ-WPX-CW",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "serial",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Numero", en: "Serial" },
    info: { it: "Ultimo fine settimana completo di maggio. Scambio: RST + numero progressivo da 001.", en: "Last full weekend of May. Exchange: RST + serial number from 001." },
  },
  {
    id: "arrldx",
    name: "ARRL International DX CW",
    cabrillo: "ARRL-DX-CW",
    adif: "ARRL-DX-CW",
    rst: true,
    serial: never,
    sent: (m) => m.power,
    rcvd: "text",
    needs: ["power"],
    cq: "CQ TEST",
    label: { it: "Stato/Prov.", en: "State/Prov." },
    info: { it: "Terzo fine settimana completo di febbraio. Si collegano solo USA e Canada. Tu mandi RST + potenza; loro RST + stato o provincia.", en: "Third full weekend of February. Work only USA and Canada. You send RST + power; they send RST + state or province." },
  },
  {
    id: "iaru",
    name: "IARU HF World Championship",
    cabrillo: "IARU-HF",
    adif: "IARU-HF",
    rst: true,
    serial: never,
    sent: (m) => m.ituZone,
    rcvd: "text",
    needs: ["ituZone"],
    cq: "CQ TEST",
    label: { it: "Zona ITU/HQ", en: "ITU zone/HQ" },
    info: { it: "Secondo fine settimana completo di luglio. Scambio: RST + zona ITU (Italia 28); le stazioni HQ mandano la sigla dell'associazione (ARI, DARC...).", en: "Second full weekend of July. Exchange: RST + ITU zone; HQ stations send their society (ARRL, DARC...)." },
  },
  {
    id: "waedc",
    name: "WAE DX CW",
    cabrillo: "DARC-WAEDC-CW",
    adif: "WAEDC",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "serial",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Numero", en: "Serial" },
    info: { it: "Secondo fine settimana completo di agosto. Solo Europa con fuori Europa. Scambio: RST + numero. I QTC non sono gestiti.", en: "Second full weekend of August. Europe works the rest of the world only. Exchange: RST + serial. QTCs are not handled." },
  },
  {
    id: "aridx",
    name: "ARI International DX",
    cabrillo: "ARI-DX",
    adif: "ARI-DX",
    rst: true,
    // gli italiani mandano la provincia, gli altri il numero
    serial: (m) => !m.province,
    sent: (m, nr) => m.province || nr,
    rcvd: "text",
    needs: ["province"],
    cq: "CQ TEST",
    label: { it: "Prov./Numero", en: "Prov./Serial" },
    info: { it: "Primo fine settimana completo di maggio. Gli italiani mandano RST + sigla della provincia, gli stranieri RST + numero.", en: "First full weekend of May. Italians send RST + province, others RST + serial." },
  },
  {
    id: "cq160",
    name: "CQ 160 CW",
    cabrillo: "CQ-160-CW",
    adif: "CQ-160-CW",
    rst: true,
    serial: never,
    sent: (m) => m.prefix,
    rcvd: "text",
    needs: ["prefix"],
    cq: "CQ TEST",
    label: { it: "Stato/Pref.", en: "State/Pref." },
    info: { it: "Ultimo fine settimana di gennaio, solo 160 m. Scambio: RST + prefisso del paese (USA e Canada mandano stato o provincia).", en: "Last weekend of January, 160 m only. Exchange: RST + country prefix (USA and Canada send state or province)." },
  },
  {
    id: "aadx",
    name: "All Asian DX CW",
    cabrillo: "AADX-CW",
    adif: "ALL-ASIAN-DX-CW",
    rst: true,
    serial: never,
    sent: (m) => m.age,
    rcvd: "age",
    needs: ["age"],
    cq: "CQ TEST",
    label: { it: "Età", en: "Age" },
    info: { it: "Terzo fine settimana completo di giugno. Da fuori Asia si collegano solo stazioni asiatiche. Scambio: RST + età.", en: "Third full weekend of June. Outside Asia, work Asian stations only. Exchange: RST + age." },
  },
  {
    id: "rdxc",
    name: "Russian DX Contest",
    cabrillo: "RDXC",
    adif: "RDXC",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "text",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Num./Oblast", en: "Serial/Oblast" },
    info: { it: "Terzo fine settimana completo di marzo. Tu mandi RST + numero; le stazioni russe RST + sigla dell'oblast.", en: "Third full weekend of March. You send RST + serial; Russian stations send RST + oblast." },
  },
  {
    id: "euhfc",
    name: "EU HF Championship",
    cabrillo: "EUHFC",
    adif: "EUHFC",
    rst: true,
    serial: never,
    sent: (m) => m.year,
    rcvd: "year",
    needs: ["year"],
    cq: "CQ EU",
    label: { it: "Anno lic.", en: "Year lic." },
    info: { it: "Primo sabato di agosto. Scambio: RST + ultime 2 cifre dell'anno della prima licenza.", en: "First Saturday of August. Exchange: RST + last 2 digits of the year first licensed." },
  },
  {
    id: "cwt",
    name: "CWops CWT",
    cabrillo: "CWOPS-CWT",
    adif: "CWOPS-CWT",
    rst: false,
    serial: never,
    sent: (m) => `${m.name} ${m.member || m.prefix}`.trim(),
    rcvd: "nameNr",
    needs: ["name", "member", "prefix"],
    cq: "CQ CWT",
    label: { it: "Nome Nr", en: "Name Nr" },
    info: { it: "Ogni mercoledì e giovedì, un'ora. Niente rapporto: nome + numero CWops (i non soci: nome + prefisso del paese).", en: "Every Wednesday and Thursday, one hour. No report: name + CWops number (non-members: name + country prefix)." },
  },
  {
    id: "sac",
    name: "Scandinavian Activity CW",
    cabrillo: "SAC-CW",
    adif: "SAC-CW",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "serial",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Numero", en: "Serial" },
    info: { it: "Terzo fine settimana completo di settembre. Da fuori Scandinavia si collegano gli scandinavi. Scambio: RST + numero.", en: "Third full weekend of September. Outside Scandinavia, work Scandinavian stations. Exchange: RST + serial." },
  },
  {
    id: "ubadx",
    name: "UBA DX CW",
    cabrillo: "UBA-DX-CW",
    adif: "UBA-DX-CW",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "text",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Num./Prov.", en: "Serial/Prov." },
    info: { it: "Fine febbraio. Tu mandi RST + numero; i belgi RST + provincia.", en: "Late February. You send RST + serial; Belgian stations send RST + province." },
  },
  {
    id: "okom",
    name: "OK/OM DX CW",
    cabrillo: "OK-OM-DX",
    adif: "OK-OM-DX",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "text",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Num./Distr.", en: "Serial/Distr." },
    info: { it: "Secondo fine settimana di novembre. Tu mandi RST + numero; OK e OM mandano RST + distretto.", en: "Second weekend of November. You send RST + serial; OK and OM stations send RST + district." },
  },
  {
    id: "serial",
    name: "Generico RST + numero",
    cabrillo: "",
    adif: "",
    rst: true,
    serial: serialOnly,
    sent: (_m, nr) => nr,
    rcvd: "text",
    needs: [],
    cq: "CQ TEST",
    label: { it: "Ricevuto", en: "Received" },
    info: { it: "Per qualsiasi contest con RST + numero progressivo.", en: "For any contest with RST + serial number." },
  },
];

export const findContest = (id: string | null | undefined) => CONTESTS.find((c) => c.id === id) ?? null;

/** Zeri iniziali tagliati come si fa in gara: 001 → TT1, 05 → T5. */
export function cutLeading(value: string): string {
  const m = /^(0+)(\d.*)$/.exec(value);
  return m ? "T".repeat(m[1].length) + m[2] : value;
}

/** Scambio completo inviato (con 5NN se il contest lo vuole). */
export function sentExchange(def: ContestDef, myRaw: MyExchange, nr: number, cut: boolean): string {
  const my = resolveMy(myRaw);
  const serial = String(nr).padStart(3, "0");
  const body = def.sent(my, cut ? cutLeading(serial) : serial).toUpperCase();
  const zoneCut = cut && /^\d+$/.test(body) ? cutLeading(body) : body;
  return `${def.rst ? "5NN " : ""}${zoneCut}`.trim();
}

/** Scambio inviato per il log (senza tagli e senza rapporto). */
export function sentForLog(def: ContestDef, my: MyExchange, nr: number): string {
  return def.sent(resolveMy(my), String(nr).padStart(3, "0")).toUpperCase();
}

/**
 * Macro F1-F6 in gara.
 * RUN (chiami CQ): CQ, mio nominativo, scambio, TU, suo nominativo, AGN.
 * S&P (cerchi e rispondi): mio nominativo, scambio, TU + scambio, AGN, suo nominativo?, QRL?
 */
/** Messaggi di serie del contest (si possono cambiare nella pagina Keyer). {CQ} = "CQ TEST", "CQ CWT"... */
export function defaultContestMacros(sp: boolean): Macro[] {
  if (sp)
    return [
      { label: "MY", text: "{MYCALL}" },
      { label: "EXCH", text: "{EXCH}" },
      { label: "TU+EX", text: "TU {EXCH}" },
      { label: "AGN", text: "AGN?" },
      { label: "CALL?", text: "{CALL}?" },
      { label: "QRL?", text: "QRL?" },
    ];
  return [
    { label: "CQ", text: "{CQ} {MYCALL} {MYCALL}" },
    { label: "MY", text: "{MYCALL}" },
    { label: "EXCH", text: "{CALL} {EXCH}" },
    { label: "TU", text: `TU {MYCALL}` },
    { label: "CALL", text: "{CALL}" },
    { label: "AGN", text: "AGN?" },
  ];
}

/** Messaggi F1-F6 in gara: quelli cambiati dall'utente, altrimenti quelli di serie. */
export function contestMacros(_def: ContestDef, sp = false, custom?: Macro[] | null): Macro[] {
  return custom && custom.length === 6 ? custom : defaultContestMacros(sp);
}

/** Segnaposto del contest: {CQ} e {EXCH}. */
export function expandContestText(text: string, def: ContestDef, exch: string): string {
  return text.replace(/\{CQ\}/gi, def.cq).replace(/\{EXCH\}/gi, exch);
}

// ---------------------------------------------------------------- lettura
const CUT: Record<string, string> = { T: "0", O: "0", N: "9", A: "1", E: "5" };
const uncut = (s: string) => s.replace(/[TONAE]/g, (c) => CUT[c] ?? c);
const NOISE = new Set(["TU", "R", "RR", "QSL", "DE", "K", "KN", "BK", "CQ", "TEST", "EE", "E", "T", "TNX", "73", "GL", "AGN", "NR", "UR", "5NN", "599"]);

/**
 * Scambio ricevuto, letto dal testo decodificato dopo il nominativo della
 * stazione. Restituisce "" se non c'è.
 */
export function parseReceived(def: ContestDef, text: string, call: string, myCall: string): string {
  let t = text.toUpperCase();
  const c = call.toUpperCase();
  if (c) {
    const at = t.lastIndexOf(c);
    if (at < 0) return "";
    t = t.slice(at + c.length);
  }
  const mine = myCall.toUpperCase();
  const tokens = t.split(/\s+/).filter(Boolean).filter((w) => w !== mine && w !== c);
  // dopo il rapporto (5NN, 599, 579...) viene lo scambio
  // (i contest senza rapporto, come il CWT, partono subito dopo il nominativo)
  let i = 0;
  if (def.rst) {
    i = tokens.findIndex((w) => /^[1-5][1-9NE][1-9N]$/.test(w));
    if (i < 0) return "";
    i += 1;
  }
  const rest = tokens.slice(i);
  for (let k = 0; k < rest.length; k++) {
    const w = rest[k];
    if (NOISE.has(w)) continue;
    const digits = uncut(w);
    switch (def.rcvd) {
      case "serial":
        if (/^\d{1,5}$/.test(digits) && /\d/.test(w)) return String(Number(digits));
        break;
      case "zone":
        if (/^\d{1,2}$/.test(digits) && /\d/.test(w) && Number(digits) >= 1 && Number(digits) <= 40) return String(Number(digits));
        break;
      case "age":
        if (/^\d{1,3}$/.test(digits) && /\d/.test(w) && Number(digits) >= 1 && Number(digits) <= 120) return String(Number(digits));
        break;
      case "year":
        if (/^\d{2}$/.test(digits) && /\d/.test(w)) return digits;
        break;
      case "power":
        if (/^(KW|K|QRP|\d{1,4})$/.test(w) || /^\d{1,4}$/.test(digits)) return /^\d+$/.test(digits) ? String(Number(digits)) : w;
        break;
      case "nameNr": {
        const next = rest[k + 1];
        if (/^[A-Z]{2,10}$/.test(w) && next && /^[A-Z0-9]{1,6}$/.test(next)) return `${w} ${/\d/.test(next) ? uncut(next) : next}`;
        break;
      }
      case "text":
      default:
        if (/^[A-Z0-9]{1,5}$/.test(w)) return /^[0-9TONAE]+$/.test(w) && /\d/.test(w) ? String(Number(uncut(w))) : w;
    }
  }
  return "";
}

// ---------------------------------------------------------------- Cabrillo
export type ContestQso = {
  at: string; // ISO UTC
  call: string;
  mhz: number | null;
  band: string;
  rstSent: string;
  exSent: string;
  rstRcvd: string;
  exRcvd: string;
};

const BAND_KHZ: Record<string, number> = {
  "160M": 1800, "80M": 3500, "40M": 7000, "20M": 14000, "15M": 21000, "10M": 28000, "6M": 50000,
};

/** Dati dell'intestazione Cabrillo (come in SkookumLogger: indirizzo e categorie). */
export type CabrilloInfo = {
  name: string;
  email: string;
  location: string;
  address: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  club: string;
  operators: string;
  transmitter: string;
  power: string;
  operator: string;
  assisted: string;
  station: string;
  time: string;
  overlay: string;
  band: string;
  soapbox: string;
};

export const DEFAULT_CABRILLO: CabrilloInfo = {
  name: "",
  email: "",
  location: "",
  address: "",
  city: "",
  state: "",
  postcode: "",
  country: "",
  club: "",
  operators: "",
  transmitter: "ONE",
  power: "HIGH",
  operator: "SINGLE-OP",
  assisted: "NON-ASSISTED",
  station: "FIXED",
  time: "",
  overlay: "",
  band: "ALL",
  soapbox: "",
};

/** Valori ammessi dal formato Cabrillo 3.0 (vuoto = riga non scritta). */
export const CABRILLO_CHOICES = {
  transmitter: ["ONE", "TWO", "LIMITED", "UNLIMITED", "SWL"],
  power: ["HIGH", "LOW", "QRP"],
  operator: ["SINGLE-OP", "MULTI-OP", "CHECKLOG"],
  assisted: ["NON-ASSISTED", "ASSISTED"],
  station: ["FIXED", "MOBILE", "PORTABLE", "ROVER", "EXPEDITION", "HQ", "SCHOOL", "DISTRIBUTED"],
  time: ["", "6-HOURS", "8-HOURS", "12-HOURS", "24-HOURS"],
  overlay: ["", "CLASSIC", "ROOKIE", "TB-WIRES", "YOUTH", "NOVICE-TECH", "OVER-50"],
  band: ["ALL", "160M", "80M", "40M", "20M", "15M", "10M"],
} as const;

export function toCabrillo(
  def: ContestDef,
  log: ContestQso[],
  myCall: string,
  info: CabrilloInfo,
  grid: string,
  version: string,
): string {
  const clean = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
  const opt = (tag: string, v: string) => (clean(v) ? [`${tag}: ${clean(v)}`] : []);
  const lines = [
    "START-OF-LOG: 3.0",
    `CONTEST: ${def.cabrillo || "GENERIC"}`,
    `CALLSIGN: ${myCall}`,
    ...opt("LOCATION", info.location),
    ...opt("CATEGORY-OPERATOR", info.operator),
    ...opt("CATEGORY-ASSISTED", info.assisted),
    "CATEGORY-MODE: CW",
    ...opt("CATEGORY-BAND", info.band || "ALL"),
    ...opt("CATEGORY-POWER", info.power),
    ...opt("CATEGORY-STATION", info.station),
    ...opt("CATEGORY-TRANSMITTER", info.transmitter),
    ...opt("CATEGORY-TIME", info.time),
    ...opt("CATEGORY-OVERLAY", info.overlay),
    ...opt("GRID-LOCATOR", grid),
    ...opt("CLUB", info.club),
    ...opt("NAME", info.name),
    ...opt("EMAIL", info.email),
    ...opt("ADDRESS", info.address),
    ...opt("ADDRESS-CITY", info.city),
    ...opt("ADDRESS-STATE-PROVINCE", info.state),
    ...opt("ADDRESS-POSTALCODE", info.postcode),
    ...opt("ADDRESS-COUNTRY", info.country),
    `OPERATORS: ${clean(info.operators) || myCall}`,
    ...info.soapbox.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 20).map((l) => `SOAPBOX: ${l}`),
    `CREATED-BY: CW DECODER CONTEST ${version}`,
  ];
  for (const q of log) {
    const khz = q.mhz ? Math.round(q.mhz * 1000) : BAND_KHZ[q.band.toUpperCase()] ?? 0;
    const date = q.at.slice(0, 10);
    const time = q.at.slice(11, 13) + q.at.slice(14, 16);
    const sent = [def.rst ? q.rstSent || "599" : "", q.exSent].filter(Boolean).join(" ");
    const rcvd = [def.rst ? q.rstRcvd || "599" : "", q.exRcvd].filter(Boolean).join(" ");
    lines.push(
      `QSO: ${String(khz).padStart(5)} CW ${date} ${time} ${myCall.padEnd(13)} ${sent.padEnd(10)} ${q.call.padEnd(13)} ${rcvd.padEnd(10)}`.trimEnd(),
    );
  }
  lines.push("END-OF-LOG:");
  return lines.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- ADIF
const adifField = (name: string, value: string) => (value ? `<${name}:${new TextEncoder().encode(value).length}>${value}` : "");

const bandOfMhz = (mhz: number): string => {
  const bands: [number, number, string][] = [
    [1.8, 2, "160m"], [3.5, 4, "80m"], [5.3, 5.45, "60m"], [7, 7.3, "40m"], [10.1, 10.15, "30m"],
    [14, 14.35, "20m"], [18.068, 18.168, "17m"], [21, 21.45, "15m"], [24.89, 24.99, "12m"], [28, 29.7, "10m"], [50, 54, "6m"],
  ];
  return bands.find(([lo, hi]) => mhz >= lo && mhz <= hi)?.[2] ?? "";
};

/** Log del contest in formato ADIF (un record per QSO, con CONTEST_ID e scambi). */
export function toAdif(def: ContestDef, log: ContestQso[], myCall: string, version: string): string {
  const head = `CW DECODER CONTEST ${version} - ${def.name}\n${adifField("ADIF_VER", "3.1.4")}${adifField("PROGRAMID", "CW DECODER CONTEST")}${adifField("PROGRAMVERSION", version)}<EOH>\n`;
  const rows = log.map((q) => {
    const date = q.at.slice(0, 10).replace(/-/g, "");
    const time = q.at.slice(11, 19).replace(/:/g, "");
    const band = q.band ? q.band.toLowerCase() : q.mhz ? bandOfMhz(q.mhz) : "";
    const numeric = (v: string) => (/^\d+$/.test(v) ? String(Number(v)) : "");
    return [
      adifField("CALL", q.call),
      adifField("QSO_DATE", date),
      adifField("TIME_ON", time),
      adifField("BAND", band),
      q.mhz ? adifField("FREQ", q.mhz.toFixed(6)) : "",
      adifField("MODE", "CW"),
      adifField("RST_SENT", q.rstSent || "599"),
      adifField("RST_RCVD", q.rstRcvd || "599"),
      adifField("STX", numeric(q.exSent)),
      adifField("SRX", numeric(q.exRcvd)),
      adifField("STX_STRING", q.exSent),
      adifField("SRX_STRING", q.exRcvd),
      def.adif ? adifField("CONTEST_ID", def.adif) : "",
      adifField("STATION_CALLSIGN", myCall),
      adifField("OPERATOR", myCall),
      "<EOR>",
    ].join("");
  });
  return head + rows.join("\n") + "\n";
}

/** Nomi dei file del contest: NOMINATIVO-CONTEST-DATA (data del primo QSO). */
export function contestFileBase(def: ContestDef, log: ContestQso[], myCall: string): string {
  const day = (log[0]?.at ?? new Date().toISOString()).slice(0, 10);
  return `${(myCall || "NOCALL").replace(/\//g, "-")}-${def.cabrillo || def.id}-${day}`;
}

// ---------------------------------------------------------------- scambio previsto
/**
 * Scambio che ci si aspetta da questo nominativo (come i "call history" di
 * N1MM e DXLog): quello già ricevuto in un QSO precedente, altrimenti la zona
 * dal paese (CQ WW: zona CQ; IARU: zona ITU). Vuoto se non si sa.
 */
export function expectedExchange(def: ContestDef, log: ContestQso[], call: string): string {
  const c = call.toUpperCase();
  if (!c) return "";
  // i numeri progressivi cambiano a ogni QSO: non si prevedono
  if (def.rcvd !== "serial") {
    for (let i = log.length - 1; i >= 0; i--) if (log[i].call.toUpperCase() === c && log[i].exRcvd) return log[i].exRcvd;
  }
  const info = lookupDxcc(c);
  if (!info) return "";
  if (def.id === "cqww") return String(info.cqZone);
  if (def.id === "iaru") return String(info.ituZone);
  return "";
}

// ---------------------------------------------------------------- moltiplicatori
// Indicativi: servono a vedere a colpo d'occhio cosa è nuovo. Il punteggio
// ufficiale lo calcola l'organizzatore dal Cabrillo.

export type MultKind = "dxcc" | "wpx" | "exch" | "exchLetters" | "call";
export type MultDef = { kind: MultKind; perBand: boolean; label: { it: string; en: string } };

const M = {
  dxcc: (perBand = true): MultDef => ({ kind: "dxcc", perBand, label: { it: "Paesi", en: "Countries" } }),
  wpx: (perBand = false): MultDef => ({ kind: "wpx", perBand, label: { it: "Prefissi", en: "Prefixes" } }),
  zone: (): MultDef => ({ kind: "exch", perBand: true, label: { it: "Zone", en: "Zones" } }),
  exch: (it: string, en: string, perBand = true): MultDef => ({ kind: "exch", perBand, label: { it, en } }),
  letters: (it: string, en: string, perBand = true): MultDef => ({ kind: "exchLetters", perBand, label: { it, en } }),
};

export const CONTEST_MULTS: Record<string, MultDef[]> = {
  cqww: [M.zone(), M.dxcc()],
  cqwpx: [M.wpx()],
  arrldx: [M.exch("Stati/Prov.", "States/Prov.")],
  iaru: [M.exch("Zone/HQ", "Zones/HQ")],
  waedc: [M.dxcc()],
  aridx: [M.dxcc(), M.letters("Province", "Provinces")],
  cq160: [M.dxcc(false), M.letters("Stati/Prov.", "States/Prov.", false)],
  aadx: [M.wpx()],
  rdxc: [M.dxcc(), M.letters("Oblast", "Oblasts")],
  euhfc: [M.exch("Anni", "Years")],
  cwt: [{ kind: "call", perBand: false, label: { it: "Nominativi", en: "Calls" } }],
  sac: [M.wpx(true)],
  ubadx: [M.dxcc(), M.letters("Province", "Provinces")],
  okom: [M.letters("Distretti", "Districts")],
  serial: [],
};

/** Prefisso WPX: IU6CWS → IU6, 9A1A → 9A1, EA8/IU6CWS → EA8, IU6CWS/8 → IU8, OH2BH/P → OH2. */
export function wpxPrefix(raw: string): string {
  let call = raw.toUpperCase().replace(/\/(P|M|MM|AM|QRP|A|B|LH)$/, "");
  const parts = call.split("/");
  if (parts.length > 1) {
    const [a, b] = parts;
    if (/^\d$/.test(b)) call = a.replace(/\d+(?=[A-Z]*$)/, b);
    else {
      const p = a.length <= b.length ? a : b;
      return /\d/.test(p) ? p : `${p}0`;
    }
  }
  const m = /^(\d?[A-Z]+\d+)/.exec(call);
  return m ? m[1] : call;
}

function multValue(m: MultDef, call: string, exRcvd: string): string {
  switch (m.kind) {
    case "dxcc":
      return lookupDxcc(call)?.prefix ?? "";
    case "wpx":
      return wpxPrefix(call);
    case "exch":
      return exRcvd.trim();
    case "exchLetters":
      return /^[A-Z]{1,4}$/.test(exRcvd.trim()) ? exRcvd.trim() : "";
    case "call":
      return call.toUpperCase();
  }
}

const multKey = (m: MultDef, i: number, band: string, value: string) => `${i}|${m.perBand ? band.toUpperCase() : "*"}|${value}`;

/** Insieme dei moltiplicatori già presi. */
export function multSet(def: ContestDef, log: ContestQso[]): Set<string> {
  const mults = CONTEST_MULTS[def.id] ?? [];
  const set = new Set<string>();
  for (const q of log)
    mults.forEach((m, i) => {
      const v = multValue(m, q.call, q.exRcvd);
      if (v) set.add(multKey(m, i, q.band, v));
    });
  return set;
}

/** Quali moltiplicatori sarebbero nuovi con questo QSO (exRcvd vuoto = solo quelli dal nominativo). */
export function newMults(def: ContestDef, taken: Set<string>, call: string, band: string, exRcvd = ""): string[] {
  if (!call) return [];
  const mults = CONTEST_MULTS[def.id] ?? [];
  const out: string[] = [];
  mults.forEach((m, i) => {
    const v = multValue(m, call, exRcvd);
    if (v && !taken.has(multKey(m, i, band, v))) out.push(v);
  });
  return out;
}

export type BandSummary = { band: string; qsos: number; mults: number[] };

/** QSO e moltiplicatori per banda (più la riga del totale). */
export function bandSummary(def: ContestDef, log: ContestQso[]): { rows: BandSummary[]; total: BandSummary; labels: MultDef[] } {
  const mults = CONTEST_MULTS[def.id] ?? [];
  const order = ["160M", "80M", "40M", "20M", "15M", "10M"];
  const rows = new Map<string, { qsos: number; sets: Set<string>[] }>();
  const all = mults.map(() => new Set<string>());
  for (const q of log) {
    const b = q.band.toUpperCase() || "?";
    if (!rows.has(b)) rows.set(b, { qsos: 0, sets: mults.map(() => new Set<string>()) });
    const r = rows.get(b)!;
    r.qsos++;
    mults.forEach((m, i) => {
      const v = multValue(m, q.call, q.exRcvd);
      if (!v) return;
      r.sets[i].add(v);
      all[i].add(m.perBand ? `${b}|${v}` : v);
    });
  }
  const bands = [...new Set([...order.filter((b) => rows.has(b)), ...rows.keys()])];
  return {
    rows: bands.map((band) => ({ band, qsos: rows.get(band)!.qsos, mults: rows.get(band)!.sets.map((s) => s.size) })),
    total: { band: "TOT", qsos: log.length, mults: all.map((s) => s.size) },
    labels: mults,
  };
}

/** Banda da kHz (spot del cluster). */
export function bandOfKhz(khz: number): string {
  const mhz = khz / 1000;
  const b = bandOfMhz(mhz);
  return b ? b.toUpperCase() : "";
}
