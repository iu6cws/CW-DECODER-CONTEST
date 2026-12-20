// Impostazioni del CAT della radio (IU6CWS 1.9.0).
import { useCallback, useEffect, useState } from "react";
import { Checkbox, NativeSelect, TextInput } from "@mantine/core";
import { STRINGS, type CatConfig, type CatState, type KeyerPortInfo, type Language, type QsoLogConfig } from "./i18n";
import { catBridge, sLabel, useCatConfig, useCatState } from "./hooks/useCat";
import { formatMhz } from "./hooks/useKeyer";
import { findModel, OTHER_MODELS, RADIO_MODELS } from "./radioModels";

const OTHER_PORT = "__other__";
const BAUDS = [4800, 9600, 19200, 38400, 57600, 115200];
const withLog = (text: string, name: string) => text.replace(/\{LOG\}/g, name);

export function CatSettingsPanel({
  language,
  state: stateSlow,
  logName,
}: {
  language: Language;
  state: CatState | null;
  logName: string;
}) {
  const t = STRINGS[language];
  // letture dello strumento in tempo reale (la pagina principale le riceve più di rado)
  const state = useCatState(true) ?? stateSlow;
  const { config, setConfig } = useCatConfig();
  const [draft, setDraft] = useState<CatConfig | null>(null);
  const [ports, setPorts] = useState<KeyerPortInfo[]>([]);
  const [customPath, setCustomPath] = useState(false);
  useEffect(() => setDraft(config), [config]);

  const refresh = useCallback(async () => {
    try {
      setPorts((await window.deepcw?.keyer?.listPorts()) ?? []);
    } catch {
      setPorts([]);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!catBridge() || !draft) return null;
  const apply = (patch: Partial<CatConfig>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    void setConfig(patch);
  };

  return (
    <section className="panel-group">
      <h2>{t.catTitle}</h2>
      <NativeSelect
        label={t.catMode}
        data={[
          { value: "off", label: t.catOff },
          { value: "serial", label: t.catSerial },
          { value: "rigctld", label: t.catRigctld },
        ]}
        value={draft.mode}
        onChange={(e) => apply({ mode: e.currentTarget.value as CatConfig["mode"] })}
      />
      {draft.mode !== "off" && (
        // il modello decide protocollo, velocità, CI-V, potenza massima e lo
        // stile del pannello radio (2.0.0)
        <>
          <NativeSelect
            label={t.catModel}
            data={[
              ...(["yaesu", "icom", "kenwood"] as const).map((p) => ({
                group: p === "yaesu" ? "Yaesu" : p === "icom" ? "Icom" : "Kenwood / Elecraft",
                items: [
                  ...RADIO_MODELS.filter((m) => m.protocol === p).map((m) => ({ value: m.id, label: m.name })),
                  { value: OTHER_MODELS[p].id, label: t.catModelOther.replace("{B}", OTHER_MODELS[p].name) },
                ],
              })),
            ]}
            value={findModel(draft.model)?.id ?? OTHER_MODELS[draft.protocol].id}
            onChange={(e) => {
              const m = findModel(e.currentTarget.value);
              if (!m) return;
              apply({
                model: m.id,
                protocol: m.protocol,
                baud: m.baud,
                maxPower: m.maxPower,
                faDigits: m.faDigits ?? 9,
                ...(m.civ ? { civAddr: m.civ } : {}),
              });
            }}
          />
          <p className="panel-hint">
            {t.catModelHint.replace("{N}", String(RADIO_MODELS.length))}
          </p>
        </>
      )}
      {draft.mode === "serial" && (
        <>
          <div className="panel-row">
            <NativeSelect
              label={t.catPort}
              style={{ flex: 1 }}
              data={[
                { value: "", label: t.catNoPort },
                ...ports.map((p) => ({
                  value: p.path,
                  label: `${p.path.replace(/^\/dev\//, "")}${p.manufacturer ? ` · ${p.manufacturer}` : ""}`,
                })),
                ...(draft.path && !ports.some((p) => p.path === draft.path) ? [{ value: draft.path, label: draft.path }] : []),
                { value: OTHER_PORT, label: t.catPortOther },
              ]}
              value={customPath ? OTHER_PORT : draft.path}
              onChange={(e) => {
                const v = e.currentTarget.value;
                if (v === OTHER_PORT) {
                  setCustomPath(true);
                } else {
                  setCustomPath(false);
                  apply({ path: v });
                }
              }}
            />
            <button type="button" className="ghost panel-row-btn" onClick={() => void refresh()}>
              {t.keyerRefresh}
            </button>
          </div>
          {customPath && (
            <TextInput
              label={t.catPortPath}
              description={t.catPortPathHint}
              placeholder="/tmp/…"
              value={draft.path}
              onChange={(e) => setDraft({ ...draft, path: e.currentTarget.value })}
              onBlur={() => apply({ path: draft.path.trim() })}
              onKeyDown={(e) => {
                if (e.key === "Enter") apply({ path: draft.path.trim() });
              }}
            />
          )}
          <div className="panel-row">
            <NativeSelect
              label={t.catBaud}
              style={{ flex: 1 }}
              data={BAUDS.map((b) => ({ value: String(b), label: String(b) }))}
              value={String(draft.baud)}
              onChange={(e) => apply({ baud: Number(e.currentTarget.value) })}
            />
            {draft.protocol === "icom" && (
              <TextInput
                label={t.catCiv}
                w={120}
                value={draft.civAddr}
                onChange={(e) => setDraft({ ...draft, civAddr: e.currentTarget.value.toUpperCase().slice(0, 2) })}
                onBlur={() => apply({ civAddr: draft.civAddr })}
              />
            )}
          </div>
          <NativeSelect
            label={t.catRts}
            data={[
              { value: "low", label: t.catRtsLow },
              { value: "high", label: t.catRtsHigh },
            ]}
            value={draft.rts ?? "low"}
            onChange={(e) => apply({ rts: e.currentTarget.value as "low" | "high" })}
          />
          <p className="panel-hint">{withLog(t.catHintSerial, logName)}</p>
        </>
      )}
      {draft.mode === "rigctld" && (
        <>
          <div className="panel-row">
            <TextInput
              label={t.catHost}
              style={{ flex: 1 }}
              value={draft.host}
              onChange={(e) => setDraft({ ...draft, host: e.currentTarget.value })}
              onBlur={() => apply({ host: draft.host })}
            />
            <TextInput
              label={t.catTcpPort}
              w={110}
              value={String(draft.port)}
              onChange={(e) => setDraft({ ...draft, port: Number(e.currentTarget.value.replace(/\D/g, "")) || 0 })}
              onBlur={() => apply({ port: draft.port })}
            />
          </div>
          <p className="panel-hint">{t.catHintRigctld}</p>
        </>
      )}
      {draft.mode !== "off" && (
        <div className={`cat-status${state?.connected ? " cat-status-ok" : ""}`}>
          <span className="status-dot" aria-hidden="true" />
          {state?.connected ? (
            <span>
              {t.catConnected}
              {state.mhz ? ` · ${formatMhz(state.mhz)}` : ""}
              {state.mode ? ` · ${state.mode}` : ""}
              {state.sDb != null ? ` · ${sLabel(state.sDb)}` : ""}
              {state.sRaw != null ? ` (S raw ${state.sRaw})` : ""}
              {state.tx ? ` · TX${state.poRaw != null ? ` (PO raw ${state.poRaw})` : " (PO —)"}` : ""}
            </span>
          ) : (
            <span>
              {t.catNotConnected}
              {state?.error ? ` · ${state.error}` : ""}
            </span>
          )}
        </div>
      )}
      <p className="panel-hint">{t.catHintUse}</p>
    </section>
  );
}

/** Registro QSO (2.0.0): file ADIF locale e seconda destinazione UDP. */
export function QsoLogSettingsPanel({ language, logName }: { language: Language; logName: string }) {
  const t = STRINGS[language];
  const bridge = typeof window !== "undefined" ? window.deepcw?.qsolog : undefined;
  const [config, setConfig] = useState<QsoLogConfig | null>(null);
  const [draft, setDraft] = useState<QsoLogConfig | null>(null);
  useEffect(() => {
    void bridge?.getConfig().then((c) => {
      setConfig(c);
      setDraft(c);
    });
  }, [bridge]);
  if (!bridge || !config || !draft) return null;
  const apply = async (patch: Partial<QsoLogConfig>) => {
    setDraft({ ...draft, ...patch });
    const next = await bridge.setConfig(patch);
    if (next) {
      setConfig(next);
      setDraft(next);
    }
  };
  return (
    <section className="panel-group">
      <h2>{t.qlTitle}</h2>
      <Checkbox
        label={t.qlFile}
        checked={draft.fileEnabled}
        onChange={(e) => void apply({ fileEnabled: e.currentTarget.checked })}
      />
      {draft.fileEnabled && (
        <>
          <div className="panel-row">
            <code className="ql-path" title={config.file}>
              {config.file}
            </code>
            <button type="button" className="ghost panel-row-btn" onClick={() => void bridge.openFolder()}>
              {t.qlOpen}
            </button>
          </div>
          <p className="panel-hint">
            {t.qlCount.replace("{N}", String(config.count))} · {t.qlFileHint}
          </p>
        </>
      )}
      <Checkbox
        label={t.qlUdp}
        checked={draft.udpEnabled}
        onChange={(e) => void apply({ udpEnabled: e.currentTarget.checked })}
      />
      {draft.udpEnabled && (
        <>
          <div className="panel-row">
            <TextInput
              label={t.qlHost}
              style={{ flex: 1 }}
              value={draft.udpHost}
              onChange={(e) => setDraft({ ...draft, udpHost: e.currentTarget.value })}
              onBlur={() => void apply({ udpHost: draft.udpHost.trim() })}
            />
            <TextInput
              label={t.qlPort}
              w={110}
              value={String(draft.udpPort)}
              onChange={(e) => setDraft({ ...draft, udpPort: Number(e.currentTarget.value.replace(/\D/g, "")) || 0 })}
              onBlur={() => void apply({ udpPort: draft.udpPort })}
            />
          </div>
          <NativeSelect
            label={t.qlFormat}
            data={[
              { value: "wsjtx", label: t.qlFormatWsjtx },
              { value: "adif", label: t.qlFormatAdif },
            ]}
            value={draft.udpFormat}
            onChange={(e) => void apply({ udpFormat: e.currentTarget.value as QsoLogConfig["udpFormat"] })}
          />
        </>
      )}
      <p className="panel-hint">{withLog(t.qlUdpHint, logName)}</p>
    </section>
  );
}
