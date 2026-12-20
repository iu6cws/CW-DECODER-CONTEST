// Impostazioni del contest CW (IU6CWS 2.0.0): scelta del contest, miei dati
// per lo scambio, log del contest, nuovo contest, file Cabrillo.
import { NativeSelect } from "@mantine/core";
import { useEffect, useState } from "react";
import { STRINGS, type Language } from "./i18n";
import { Toggle } from "./Station";
import {
  CABRILLO_CHOICES,
  CONTESTS,
  contestFileBase,
  resolveMy,
  sentExchange,
  toAdif,
  toCabrillo,
  type CabrilloInfo,
  type MyExchange,
} from "./contests";
import type { ContestState } from "./hooks/useContest";
import type { KeyerSettings } from "./hooks/useKeyer";
import { workedStore } from "./hooks/useStation";
import type { ClusterHook, ClusterNode } from "./hooks/useCluster";

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{([A-Z0-9]+)\}/g, (_, k: string) => String(values[k] ?? ""));

const FIELDS: { key: keyof MyExchange; label: "contestCqZone" | "contestItuZone" | "contestProvince" | "contestPower" | "contestAge" | "contestYear" | "contestName" | "contestMember" | "contestPrefix"; max: number; re: RegExp }[] = [
  { key: "cqZone", label: "contestCqZone", max: 2, re: /[^0-9]/g },
  { key: "ituZone", label: "contestItuZone", max: 2, re: /[^0-9]/g },
  { key: "province", label: "contestProvince", max: 3, re: /[^A-Z]/g },
  { key: "power", label: "contestPower", max: 4, re: /[^A-Z0-9]/g },
  { key: "age", label: "contestAge", max: 3, re: /[^0-9]/g },
  { key: "year", label: "contestYear", max: 2, re: /[^0-9]/g },
  { key: "name", label: "contestName", max: 10, re: /[^A-Z]/g },
  { key: "member", label: "contestMember", max: 6, re: /[^0-9]/g },
  { key: "prefix", label: "contestPrefix", max: 5, re: /[^A-Z0-9]/g },
];

export function ContestSettingsPanel({
  language,
  contest: c,
  keyer,
  cluster,
  grid = "",
}: {
  language: Language;
  contest: ContestState;
  keyer: KeyerSettings;
  cluster?: ClusterHook;
  /** Locatore della stazione (pagina Stazione), per GRID-LOCATOR nel Cabrillo. */
  grid?: string;
}) {
  const t = STRINGS[language];
  const [sure, setSure] = useState(false);
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!sure) return;
    const id = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(id);
  }, [sure]);
  const def = c.def;

  const bridge = typeof window !== "undefined" ? window.deepcw?.contest : undefined;
  const [folder, setFolder] = useState<string | null>(null);
  useEffect(() => {
    void bridge?.getFolder().then(setFolder);
  }, [bridge]);

  const online = typeof window !== "undefined" ? window.deepcw?.online : undefined;
  const save = async (kind: "adif" | "cabrillo" | "lotw") => {
    if (!def) return;
    const call = keyer.myCall || "NOCALL";
    const base = contestFileBase(def, c.log, call);
    const name = kind !== "cabrillo" ? `${base}.adi` : `${base}.log`;
    const text = kind !== "cabrillo" ? toAdif(def, c.log, call, "2.0.1") : toCabrillo(def, c.log, call, c.cabrillo, grid, "2.0.1");
    if (bridge) {
      const r = await bridge.saveText(name, text, kind !== "lotw");
      setSaved(r.ok ? fill(t.contestExported, { F: r.file ?? name }) : `${r.error ?? "?"}`);
      // LoTW: il file ADIF appena scritto si firma e si carica con TQSL
      if (kind === "lotw" && r.ok && r.file && online) {
        setSaved(t.onLotwRunning);
        const l = await online.lotwUpload(r.file);
        setSaved(fill(l.ok ? t.onLotwDone : t.onLotwError, { M: `${l.message ?? l.error ?? ""}${l.detail ? ` — ${l.detail}` : ""}` }));
      }
      return;
    }
    // senza app (browser): scarica il file
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    setSaved(fill(t.contestExported, { F: name }));
  };
  const base = def ? contestFileBase(def, c.log, keyer.myCall) : "";

  return (
    <section className="panel-group keyer-panel">
      <h2>{t.contestTitle}</h2>
      <NativeSelect
        label={t.contestPick}
        value={c.contestId}
        onChange={(e) => c.setContestId(e.currentTarget.value)}
        data={[{ value: "", label: t.contestNone }, ...CONTESTS.map((x) => ({ value: x.id, label: x.name }))]}
      />
      {def && (
        <>
          <p className="panel-hint">{def.info[language]}</p>
          <MyDataFields language={language} c={c} used={def.needs} />
          <Toggle label={t.contestCut} checked={c.cut} onChange={c.setCut} />
          <NativeSelect
            label={t.autoSend}
            value={String(c.autoSend)}
            onChange={(e) => c.setAutoSend(Number(e.currentTarget.value))}
            data={[
              { value: "0", label: t.autoSendOff },
              { value: "-1", label: t.autoSendSuffix },
              ...[2, 3, 4].map((n) => ({ value: String(n), label: fill(t.autoSendN, { N: n }) })),
            ]}
          />
          <p className="panel-hint">{t.autoSendHint}</p>
          <p className="panel-hint">{t.prefillHint}</p>
          <p className="panel-hint">
            {t.contestSent}: <b className="contest-sent">{sentExchange(def, c.my, keyer.nr, c.cut)}</b>
          </p>
          <p className="panel-hint">
            {fill(t.contestStats, { N: c.stats.qsos, R10: c.stats.rate10, R60: c.stats.rate60 })}
          </p>
          {bridge && (
            <>
              <div className="keyer-field">
                <span>{t.contestFolder}</span>
                <div className="contest-folder" title={folder ?? ""}>
                  {folder ?? "…"}
                </div>
              </div>
              <div className="panel-row">
                <button type="button" className="ghost" onClick={async () => setFolder((await bridge.pickFolder()) ?? folder)}>
                  {t.contestFolderPick}
                </button>
                <button type="button" className="ghost" onClick={() => void bridge.openFolder()}>
                  {t.contestFolderOpen}
                </button>
                <button type="button" className="ghost" onClick={async () => setFolder(await bridge.resetFolder())}>
                  {t.contestFolderDefault}
                </button>
              </div>
              <p className="panel-hint">{fill(t.contestFiles, { A: `${base}.adi`, C: `${base}.log` })}</p>
              <Toggle label={t.contestAutoAdif} checked={c.autoAdif} onChange={c.setAutoAdif} />
            </>
          )}
          <div className="panel-row">
            <button type="button" className="ghost" onClick={() => void save("adif")} disabled={c.log.length === 0}>
              {t.contestExportAdif}
            </button>
            <button type="button" className="ghost" onClick={() => void save("cabrillo")} disabled={c.log.length === 0}>
              {t.contestExport}
            </button>
            {online && (
              <button type="button" className="ghost" onClick={() => void save("lotw")} disabled={c.log.length === 0}>
                {t.onLotwUploadContest}
              </button>
            )}
            <button
              type="button"
              className={`ghost${sure ? " ghost-warn" : ""}`}
              onClick={() => {
                if (!sure) {
                  setSure(true);
                  return;
                }
                c.reset();
                workedStore.reset();
                keyer.setNr(1);
                setSure(false);
                setSaved("");
              }}
            >
              {sure ? t.contestNewSure : t.contestNew}
            </button>
          </div>
          {saved && <p className="panel-hint">{saved}</p>}
          <p className="panel-hint">{t.contestHint}</p>
          <p className="panel-hint">{t.contestRules}</p>
        </>
      )}
      {!def && <p className="panel-hint">{t.contestHint}</p>}
      {def && <CabrilloSettings language={language} c={c} />}
      {cluster?.available && <ClusterSettings language={language} cluster={cluster} />}
    </section>
  );
}

function ClusterSettings({ language, cluster }: { language: Language; cluster: ClusterHook }) {
  const t = STRINGS[language];
  const { config, setConfig, state } = cluster;
  const [cmds, setCmds] = useState(config.commands);
  const [add, setAdd] = useState({ name: "", address: "" });
  const lamp = state.connected ? "on" : state.connecting ? "wait" : "off";
  const nodes = config.nodes;
  const setNodes = (next: ClusterNode[]) => setConfig({ nodes: next });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= nodes.length) return;
    const next = [...nodes];
    [next[i], next[j]] = [next[j], next[i]];
    setNodes(next);
  };
  const addNode = () => {
    const m = /^([A-Za-z0-9.-]{3,253}):(\d{1,5})$/.exec(add.address.trim());
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 65535) return;
    setNodes([...nodes, { name: (add.name.trim() || m[1].split(".")[0]).toUpperCase().slice(0, 12), host: m[1], port: Number(m[2]), on: true }]);
    setAdd({ name: "", address: "" });
  };
  return (
    <>
      <h2 className="contest-sub">{t.clusterTitle}</h2>
      <p className="panel-hint">{t.clusterNodesHint}</p>
      <table className="cluster-nodes">
        <thead>
          <tr>
            <th />
            <th>{t.clusterName}</th>
            <th>{t.clusterAddress}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {nodes.map((n, i) => (
            <tr key={`${n.host}:${n.port}`} className={state.connected && state.host === n.host && state.port === n.port ? "cluster-node-live" : ""}>
              <td>
                <input type="checkbox" checked={n.on} title={t.clusterUse} onChange={(e) => setNodes(nodes.map((x, k) => (k === i ? { ...x, on: e.currentTarget.checked } : x)))} />
              </td>
              <td>{n.name}</td>
              <td className="cluster-addr">
                {n.host}:{n.port}
              </td>
              <td className="cluster-actions">
                <button type="button" className="cd-del" title={t.clusterUp} onClick={() => move(i, -1)}>
                  ▲
                </button>
                <button type="button" className="cd-del" title={t.clusterDown} onClick={() => move(i, 1)}>
                  ▼
                </button>
                <button type="button" className="cd-del" title={t.clusterRemove} onClick={() => setNodes(nodes.filter((_, k) => k !== i))}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="panel-row">
        <label className="keyer-field" style={{ flex: 1 }}>
          <span>{t.clusterName}</span>
          <input value={add.name} maxLength={12} spellCheck={false} onChange={(e) => setAdd({ ...add, name: e.currentTarget.value })} />
        </label>
        <label className="keyer-field" style={{ flex: 2 }}>
          <span>{t.clusterAddress}</span>
          <input
            value={add.address}
            spellCheck={false}
            placeholder="cluster.iz3mez.it:8000"
            onChange={(e) => setAdd({ ...add, address: e.currentTarget.value })}
            onKeyDown={(e) => e.key === "Enter" && addNode()}
          />
        </label>
        <button type="button" className="ghost panel-row-btn" onClick={addNode}>
          +
        </button>
      </div>
      <label className="keyer-field">
        <span>{t.clusterCommands}</span>
        <input value={cmds} spellCheck={false} placeholder="sh/dx 30" onChange={(e) => setCmds(e.currentTarget.value)} onBlur={() => setConfig({ commands: cmds })} />
      </label>
      <Toggle label={t.clusterAuto} checked={config.auto} onChange={(v) => setConfig({ auto: v })} />
      <div className="panel-row">
        <span className={`cd-lamp cd-lamp-${lamp}`} />
        <span className="panel-hint" style={{ flex: 1, margin: 0 }}>
          {state.connected ? `${state.name ? `${state.name} · ` : ""}${state.host}:${state.port}` : state.connecting ? `${state.name ?? ""} ${state.host}…` : state.error || t.cdClusterOff}
        </span>
        {state.connected || state.connecting ? (
          <button type="button" className="ghost" onClick={cluster.disconnect}>
            {t.cdDisconnect}
          </button>
        ) : (
          <button type="button" className="ghost" onClick={() => void cluster.connect()}>
            {t.cdConnect}
          </button>
        )}
      </div>
      <p className="panel-hint">{t.clusterHint}</p>
    </>
  );
}

// ------------------------------------------------- i miei dati per lo scambio
function MyDataFields({ language, c, used }: { language: Language; c: ContestState; used: (keyof MyExchange)[] }) {
  const t = STRINGS[language];
  const r = resolveMy(c.my);
  const isUsed = (k: keyof MyExchange) =>
    used.includes(k) || (k === "birthDate" && used.includes("age")) || (k === "licenseDate" && used.includes("year"));
  return (
    <>
      <h2 className="contest-sub">{t.myDataTitle}</h2>
      <p className="panel-hint">{t.myDataHint}</p>
      <div className="contest-fields">
        {FIELDS.filter((f) => f.key !== "age" && f.key !== "year").map((f) => (
          <label key={f.key} className={`keyer-field${isUsed(f.key) ? " contest-field-used" : ""}`}>
            <span>{t[f.label]}</span>
            <input
              value={c.my[f.key]}
              maxLength={f.max}
              spellCheck={false}
              onChange={(e) => c.setMy({ [f.key]: e.currentTarget.value.toUpperCase().replace(f.re, "") })}
            />
          </label>
        ))}
        <label className={`keyer-field${isUsed("birthDate") ? " contest-field-used" : ""}`}>
          <span>{fill(t.myBirthDate, { A: r.age || "—" })}</span>
          <input type="date" value={c.my.birthDate} onChange={(e) => c.setMy({ birthDate: e.currentTarget.value })} />
        </label>
        <label className={`keyer-field${isUsed("licenseDate") ? " contest-field-used" : ""}`}>
          <span>{fill(t.myLicenseDate, { Y: r.year || "—" })}</span>
          <input type="date" value={c.my.licenseDate} onChange={(e) => c.setMy({ licenseDate: e.currentTarget.value })} />
        </label>
      </div>
    </>
  );
}

// ------------------------------------------------- intestazione Cabrillo
const CAB_TEXT: { key: keyof CabrilloInfo; label: string }[] = [
  { key: "name", label: "cabName" },
  { key: "email", label: "cabEmail" },
  { key: "location", label: "cabLocation" },
  { key: "address", label: "cabAddress" },
  { key: "city", label: "cabCity" },
  { key: "state", label: "cabState" },
  { key: "postcode", label: "cabPostcode" },
  { key: "country", label: "cabCountry" },
  { key: "club", label: "cabClub" },
  { key: "operators", label: "cabOperators" },
];
const CAB_SELECT: { key: keyof typeof CABRILLO_CHOICES; label: string }[] = [
  { key: "transmitter", label: "cabTransmitter" },
  { key: "power", label: "cabPower" },
  { key: "operator", label: "cabOperator" },
  { key: "assisted", label: "cabAssisted" },
  { key: "station", label: "cabStation" },
  { key: "time", label: "cabTime" },
  { key: "overlay", label: "cabOverlay" },
  { key: "band", label: "cabBand" },
];

function CabrilloSettings({ language, c }: { language: Language; c: ContestState }) {
  const t = STRINGS[language] as unknown as Record<string, string>;
  const [draft, setDraft] = useState(c.cabrillo);
  useEffect(() => setDraft(c.cabrillo), [c.cabrillo]);
  const commit = (key: keyof CabrilloInfo) => draft[key] !== c.cabrillo[key] && c.setCabrillo({ [key]: draft[key] });
  return (
    <>
      <h2 className="contest-sub">{t.cabTitle}</h2>
      <p className="panel-hint">{t.cabHint}</p>
      <div className="contest-fields contest-fields-wide">
        {CAB_TEXT.map((f) => (
          <label key={f.key} className="keyer-field">
            <span>{t[f.label]}</span>
            <input
              value={draft[f.key]}
              maxLength={f.key === "address" ? 120 : 60}
              spellCheck={false}
              onChange={(e) => setDraft({ ...draft, [f.key]: e.currentTarget.value })}
              onBlur={() => commit(f.key)}
            />
          </label>
        ))}
      </div>
      <div className="contest-fields">
        {CAB_SELECT.map((f) => (
          <NativeSelect
            key={f.key}
            label={t[f.label]}
            value={c.cabrillo[f.key]}
            onChange={(e) => c.setCabrillo({ [f.key]: e.currentTarget.value })}
            data={CABRILLO_CHOICES[f.key].map((v) => ({ value: v, label: v || "—" }))}
          />
        ))}
      </div>
      <label className="keyer-field">
        <span>{t.cabSoapbox}</span>
        <textarea
          className="contest-soapbox"
          rows={4}
          value={draft.soapbox}
          onChange={(e) => setDraft({ ...draft, soapbox: e.currentTarget.value })}
          onBlur={() => commit("soapbox")}
        />
      </label>
    </>
  );
}
