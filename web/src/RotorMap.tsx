// Mappa del rotore (IU6CWS 2.0.0): mappa azimutale centrata sul tuo locatore,
// fascio dell'antenna nella direzione letta dal rotore, direzione della
// stazione che stai lavorando e pulsante BEAM per girare l'antenna verso di lei.
// Un clic sulla mappa gira l'antenna in quella direzione.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { STRINGS, type Language } from "./i18n";
import { LAND } from "./data/land110";

const R = 90; // raggio del disco (px nel viewBox)
const C = 100; // centro
const rad = (d: number) => (d * Math.PI) / 180;

/** Proiezione azimutale equidistante centrata su (lat0, lon0): punto nel disco di raggio R. */
function project(lat0: number, lon0: number, lat: number, lon: number): [number, number] {
  const p0 = rad(lat0), p = rad(lat), dl = rad(lon - lon0);
  const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(dl);
  const c = Math.acos(Math.max(-1, Math.min(1, cosc)));
  const k = c < 1e-9 ? 1 : c / Math.sin(c);
  const x = k * Math.cos(p) * Math.sin(dl);
  const y = k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(dl));
  return [C + (x / Math.PI) * R, C - (y / Math.PI) * R];
}

/** Punto sul bordo per una direzione (gradi da nord, in senso orario). */
const rim = (bearing: number, r = R) => [C + Math.sin(rad(bearing)) * r, C - Math.cos(rad(bearing)) * r] as const;

function landPath(lat0: number, lon0: number): string {
  let d = "";
  for (const ring of LAND) {
    let prev: [number, number] | null = null;
    for (const [lon, lat] of ring) {
      const pt = project(lat0, lon0, lat, lon);
      // vicino agli antipodi i punti saltano da una parte all'altra del disco: si spezza la linea
      const jump = prev && Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > R * 0.5;
      d += `${!prev || jump ? "M" : "L"}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`;
      prev = pt;
    }
    d += "Z";
  }
  return d;
}

export type RotorTarget = { call: string; bearing: number; km: number } | null;
export type RotorConfig = { on: boolean; host: string; port: number };

export function RotorMap({
  language,
  home,
  target,
  rotor,
}: {
  language: Language;
  home: { lat: number; lon: number } | null;
  target: RotorTarget;
  rotor: RotorConfig;
}) {
  const t = STRINGS[language];
  const bridge = typeof window !== "undefined" ? window.deepcw?.rotor : undefined;
  const [az, setAz] = useState<number | null>(null);
  const [goal, setGoal] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const svgRef = useRef<SVGSVGElement>(null);

  const land = useMemo(() => (home ? landPath(home.lat, home.lon) : ""), [home]);

  // posizione del rotore: ogni 2 s (1 s mentre gira)
  useEffect(() => {
    if (!bridge || !rotor.on) {
      setAz(null);
      return;
    }
    let alive = true;
    const read = async () => {
      const r = await bridge.position(rotor.host, rotor.port);
      if (!alive) return;
      if (r.ok && typeof r.azimuth === "number") {
        setAz(((Math.round(r.azimuth) % 360) + 360) % 360);
        setMsg("");
      } else setMsg(t.rotorError);
    };
    void read();
    const id = window.setInterval(read, goal != null ? 1000 : 2000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [bridge, rotor.on, rotor.host, rotor.port, goal, t]);

  // arrivato (entro 5°): si smette di seguire
  useEffect(() => {
    if (goal == null || az == null) return;
    const diff = Math.abs(((az - goal + 540) % 360) - 180);
    if (diff <= 5) setGoal(null);
  }, [az, goal]);

  const turn = async (bearing: number) => {
    if (!bridge || !rotor.on) return;
    const b = ((Math.round(bearing) % 360) + 360) % 360;
    setGoal(b);
    setMsg(t.rotorTurning.replace("{A}", String(b)));
    const r = await bridge.turn(rotor.host, rotor.port, b);
    if (!r.ok) {
      setGoal(null);
      setMsg(t.rotorError);
    }
  };

  const onMapClick = (e: MouseEvent<SVGSVGElement>) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((e.clientX - box.left) / box.width) * 200 - C;
    const y = ((e.clientY - box.top) / box.height) * 200 - C;
    if (Math.hypot(x, y) < 8) return;
    const bearing = (Math.atan2(x, -y) * 180) / Math.PI;
    void turn((bearing + 360) % 360);
  };

  const beam = (b: number, half: number) => {
    const [x1, y1] = rim(b - half);
    const [x2, y2] = rim(b + half);
    return `M${C} ${C} L${x1.toFixed(1)} ${y1.toFixed(1)} A${R} ${R} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
  };
  const canTurn = Boolean(bridge && rotor.on);

  return (
    <div className="rp-rotor">
      <svg
        ref={svgRef}
        viewBox="0 0 200 200"
        className={`rp-rotor-map${canTurn ? " rp-rotor-click" : ""}`}
        onClick={canTurn ? onMapClick : undefined}
        role="img"
        aria-label={t.rotorMap}
      >
        <title>{canTurn ? t.rotorMapHint : t.rotorMap}</title>
        <defs>
          <clipPath id="rp-rotor-clip">
            <circle cx={C} cy={C} r={R} />
          </clipPath>
        </defs>
        <circle cx={C} cy={C} r={R} className="rp-rotor-sea" />
        <g clipPath="url(#rp-rotor-clip)">
          {land && <path d={land} className="rp-rotor-land" />}
          {[1, 2, 3].map((k) => (
            <circle key={k} cx={C} cy={C} r={(R * k) / 4} className="rp-rotor-ring" />
          ))}
          {az != null && <path d={beam(az, 18)} className="rp-rotor-beam" />}
          {target && (
            <line x1={C} y1={C} x2={rim(target.bearing)[0]} y2={rim(target.bearing)[1]} className="rp-rotor-target" />
          )}
          {goal != null && (
            <line x1={C} y1={C} x2={rim(goal)[0]} y2={rim(goal)[1]} className="rp-rotor-goal" />
          )}
        </g>
        <circle cx={C} cy={C} r={R} className="rp-rotor-edge" />
        {Array.from({ length: 36 }, (_, i) => i * 10).map((b) => {
          const [x1, y1] = rim(b, R);
          const [x2, y2] = rim(b, R + (b % 30 === 0 ? 6 : 3));
          return <line key={b} x1={x1} y1={y1} x2={x2} y2={y2} className="rp-rotor-tick" />;
        })}
        {(["N", "E", "S", "W"] as const).map((l, i) => {
          const [x, y] = rim(i * 90, R - 9);
          return (
            <text key={l} x={x} y={y + 3.5} textAnchor="middle" className="rp-rotor-card">
              {l}
            </text>
          );
        })}
        {az != null && (
          <line x1={C} y1={C} x2={rim(az)[0]} y2={rim(az)[1]} className="rp-rotor-needle" />
        )}
        <circle cx={C} cy={C} r={3} className="rp-rotor-home" />
        {!home && (
          <text x={C} y={C + 18} textAnchor="middle" className="rp-rotor-note">
            {t.rotorNoLocator}
          </text>
        )}
      </svg>
      <div className="rp-rotor-info">
        <div className="rp-rotor-az">
          <span className="rp-rotor-label">ANT</span>
          <b>{az != null ? `${az}°` : "—"}</b>
        </div>
        {target ? (
          <div className="rp-rotor-tgt" title={`${target.km.toLocaleString(language)} km`}>
            <span className="rp-rotor-label">{target.call}</span>
            <b>{target.bearing}°</b>
            <span className="rp-rotor-km">{target.km.toLocaleString(language)} km</span>
          </div>
        ) : (
          <div className="rp-rotor-tgt rp-rotor-dim">{t.rotorNoTarget}</div>
        )}
        <div className="rp-rotor-btns">
          <button
            type="button"
            className="rp-btn rp-btn-beam"
            disabled={!canTurn || !target}
            onClick={() => target && void turn(target.bearing)}
            title={target ? t.rotorTurning.replace("{A}", String(target.bearing)) : t.rotorNoTarget}
          >
            <span className="rp-led" aria-hidden="true" />
            <span className="rp-btn-label">BEAM</span>
          </button>
          <button
            type="button"
            className="rp-btn rp-btn-beam"
            disabled={!canTurn || !target}
            onClick={() => target && void turn((target.bearing + 180) % 360)}
            title={t.rotorLong}
          >
            <span className="rp-led" aria-hidden="true" />
            <span className="rp-btn-label">LP</span>
          </button>
        </div>
        {(msg || !canTurn) && <div className="rp-rotor-msg">{!canTurn ? t.rotorOffShort : msg}</div>}
      </div>
    </div>
  );
}
