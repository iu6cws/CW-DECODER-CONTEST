// Radio che CW DECODER sa comandare via CAT (IU6CWS 2.0.0).
// Scegliendo il modello si impostano da soli protocollo, velocità, indirizzo
// CI-V (Icom), potenza massima dei pulsanti PWR e cifre della frequenza (Yaesu).
// Con rigctld (Hamlib) si può usare anche qualsiasi altra radio che Hamlib conosce.
import type { CatProtocol } from "./i18n";

export type RadioModel = {
  id: string;
  name: string;
  protocol: CatProtocol;
  /** Velocità di serie della porta CAT/USB. */
  baud: number;
  /** Indirizzo CI-V di serie (solo Icom). */
  civ?: string;
  /** Potenza massima in W (tetto dei pulsanti PWR). */
  maxPower: number;
  /** Yaesu: cifre del comando FA (9 sulle radio dal 2015, 8 sulle precedenti). */
  faDigits?: 8 | 9;
};

export const RADIO_MODELS: RadioModel[] = [
  // ---- Yaesu
  { id: "ftdx101mp", name: "Yaesu FTDX101MP", protocol: "yaesu", baud: 38400, maxPower: 200, faDigits: 9 },
  { id: "ftdx101d", name: "Yaesu FTDX101D", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 9 },
  { id: "ftdx10", name: "Yaesu FTDX10", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 9 },
  { id: "ft710", name: "Yaesu FT-710", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 9 },
  { id: "ft991a", name: "Yaesu FT-991A / FT-991", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 9 },
  { id: "ft891", name: "Yaesu FT-891", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 9 },
  { id: "ftdx5000", name: "Yaesu FTDX5000", protocol: "yaesu", baud: 38400, maxPower: 200, faDigits: 8 },
  { id: "ftdx3000", name: "Yaesu FTDX3000", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 8 },
  { id: "ftdx1200", name: "Yaesu FTDX1200", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 8 },
  { id: "ft2000", name: "Yaesu FT-2000", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 8 },
  { id: "ft950", name: "Yaesu FT-950", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 8 },
  { id: "ft450d", name: "Yaesu FT-450D", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 8 },
  // ---- Icom (CI-V)
  { id: "ic7300", name: "Icom IC-7300", protocol: "icom", baud: 19200, civ: "94", maxPower: 100 },
  { id: "ic705", name: "Icom IC-705", protocol: "icom", baud: 19200, civ: "A4", maxPower: 10 },
  { id: "ic7610", name: "Icom IC-7610", protocol: "icom", baud: 19200, civ: "98", maxPower: 100 },
  { id: "ic7760", name: "Icom IC-7760", protocol: "icom", baud: 19200, civ: "B2", maxPower: 200 },
  { id: "ic7851", name: "Icom IC-7851", protocol: "icom", baud: 19200, civ: "8E", maxPower: 200 },
  { id: "ic9700", name: "Icom IC-9700", protocol: "icom", baud: 19200, civ: "A2", maxPower: 100 },
  { id: "ic905", name: "Icom IC-905", protocol: "icom", baud: 19200, civ: "AC", maxPower: 10 },
  { id: "ic7100", name: "Icom IC-7100", protocol: "icom", baud: 19200, civ: "88", maxPower: 100 },
  { id: "ic7600", name: "Icom IC-7600", protocol: "icom", baud: 19200, civ: "7A", maxPower: 100 },
  { id: "ic7700", name: "Icom IC-7700", protocol: "icom", baud: 19200, civ: "74", maxPower: 200 },
  { id: "ic7410", name: "Icom IC-7410", protocol: "icom", baud: 19200, civ: "80", maxPower: 100 },
  { id: "ic9100", name: "Icom IC-9100", protocol: "icom", baud: 19200, civ: "7C", maxPower: 100 },
  { id: "ic7000", name: "Icom IC-7000", protocol: "icom", baud: 19200, civ: "70", maxPower: 100 },
  { id: "ic746pro", name: "Icom IC-746PRO", protocol: "icom", baud: 19200, civ: "66", maxPower: 100 },
  { id: "ic718", name: "Icom IC-718", protocol: "icom", baud: 19200, civ: "5E", maxPower: 100 },
  // ---- Kenwood e Elecraft (stesso linguaggio di comandi)
  { id: "ts890", name: "Kenwood TS-890S", protocol: "kenwood", baud: 115200, maxPower: 100 },
  { id: "ts990", name: "Kenwood TS-990S", protocol: "kenwood", baud: 115200, maxPower: 200 },
  { id: "ts590sg", name: "Kenwood TS-590SG", protocol: "kenwood", baud: 115200, maxPower: 100 },
  { id: "ts590s", name: "Kenwood TS-590S", protocol: "kenwood", baud: 115200, maxPower: 100 },
  { id: "ts480", name: "Kenwood TS-480SAT / HX", protocol: "kenwood", baud: 9600, maxPower: 100 },
  { id: "ts2000", name: "Kenwood TS-2000", protocol: "kenwood", baud: 9600, maxPower: 100 },
  { id: "k4", name: "Elecraft K4", protocol: "kenwood", baud: 38400, maxPower: 100 },
  { id: "k3s", name: "Elecraft K3S / K3", protocol: "kenwood", baud: 38400, maxPower: 100 },
  { id: "kx3", name: "Elecraft KX3", protocol: "kenwood", baud: 38400, maxPower: 15 },
  { id: "kx2", name: "Elecraft KX2", protocol: "kenwood", baud: 38400, maxPower: 12 },
];

/** Voci "altra radio" per chi ha un modello che non è in lista. */
export const OTHER_MODELS: Record<CatProtocol, RadioModel> = {
  yaesu: { id: "other-yaesu", name: "Yaesu", protocol: "yaesu", baud: 38400, maxPower: 100, faDigits: 9 },
  icom: { id: "other-icom", name: "Icom", protocol: "icom", baud: 19200, civ: "94", maxPower: 100 },
  kenwood: { id: "other-kenwood", name: "Kenwood / Elecraft", protocol: "kenwood", baud: 38400, maxPower: 100 },
};

export const findModel = (id: string | undefined) =>
  RADIO_MODELS.find((m) => m.id === id) ?? Object.values(OTHER_MODELS).find((m) => m.id === id);
