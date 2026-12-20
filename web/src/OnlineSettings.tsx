// QRZ.com e LoTW (IU6CWS 2.0.0): impostazioni nella pagina Stazione.
import { useEffect, useState } from "react";
import { STRINGS, type Language, type OnlineConfig } from "./i18n";
import { Toggle } from "./Station";

export const onlineBridge = () => (typeof window !== "undefined" ? window.deepcw?.online : undefined);

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{([A-Z0-9]+)\}/g, (_, k: string) => String(values[k] ?? ""));

export function OnlineSettingsPanel({ language }: { language: Language }) {
  const t = STRINGS[language];
  const bridge = onlineBridge();
  const [cfg, setCfg] = useState<OnlineConfig | null>(null);
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [key, setKey] = useState("");
  const [loc, setLoc] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!bridge) return;
    void bridge.getConfig().then((c) => {
      if (!c) return;
      setCfg(c);
      setUser(c.qrzUser);
      setLoc(c.lotwLocation);
    });
    return bridge.onLotw((r) => setMsg(fill(r.ok ? t.onLotwDone : t.onLotwError, { M: `${r.call ? `${r.call} · ` : ""}${r.message ?? r.error ?? ""}` })));
  }, [bridge, t]);

  if (!bridge || !cfg) return null;
  const update = async (patch: Parameters<typeof bridge.setConfig>[0]) => {
    const c = await bridge.setConfig(patch);
    if (c) {
      setCfg(c);
      if (c.error) setMsg(c.error);
    }
  };

  return (
    <section className="panel-group keyer-panel">
      <h2>{t.onTitle}</h2>
      <p className="panel-hint">{t.onQrzHint}</p>
      <div className="panel-row">
        <label className="keyer-field" style={{ flex: 1 }}>
          <span>{t.onQrzUser}</span>
          <input
            value={user}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setUser(e.currentTarget.value.trim())}
            onBlur={() => user !== cfg.qrzUser && void update({ qrzUser: user })}
          />
        </label>
        <label className="keyer-field" style={{ flex: 1 }}>
          <span>
            {t.onQrzPass} ({cfg.hasQrzPassword ? t.onSaved : t.onNotSaved})
          </span>
          <input
            type="password"
            value={pass}
            autoComplete="new-password"
            placeholder={cfg.hasQrzPassword ? "••••••••" : ""}
            onChange={(e) => setPass(e.currentTarget.value)}
            onBlur={() => {
              if (!pass) return;
              void update({ qrzPassword: pass });
              setPass("");
            }}
          />
        </label>
      </div>
      <Toggle label={t.onQrzLookup} checked={cfg.qrzLookup} onChange={(v) => void update({ qrzLookup: v })} />
      <label className="keyer-field">
        <span>
          {t.onQrzKey} ({cfg.hasQrzKey ? t.onSaved : t.onNotSaved})
        </span>
        <input
          type="password"
          value={key}
          autoComplete="off"
          placeholder={cfg.hasQrzKey ? "••••-••••-••••-••••" : "XXXX-XXXX-XXXX-XXXX"}
          onChange={(e) => setKey(e.currentTarget.value)}
          onBlur={() => {
            if (!key) return;
            void update({ qrzKey: key });
            setKey("");
          }}
        />
      </label>
      <p className="panel-hint">{t.onQrzKeyHint}</p>
      <Toggle label={t.onQrzUpload} checked={cfg.qrzUpload} onChange={(v) => void update({ qrzUpload: v })} />
      <div className="panel-row">
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await bridge.qrzTest();
            setBusy(false);
            if (!r) return;
            setMsg(
              [
                `XML: ${r.login.ok ? `OK${r.login.info ? ` (${r.login.info})` : ""}` : r.login.error}`,
                `Logbook: ${r.logbook.ok ? `OK${r.logbook.info ? ` (${r.logbook.info})` : ""}` : r.logbook.error}`,
              ].join(" · "),
            );
          }}
        >
          {t.onTest}
        </button>
      </div>

      <p className="panel-hint" style={{ marginTop: 10 }}>
        {t.onLotwHint}
      </p>
      <div className="panel-row">
        <span className="panel-hint" style={{ flex: 1, margin: 0 }}>
          {t.onTqsl}: <b>{cfg.tqslFound || t.onTqslMissing}</b>
        </span>
        <button type="button" className="ghost" onClick={async () => setCfg((await bridge.pickTqsl()) ?? cfg)}>
          {t.onTqslPick}
        </button>
      </div>
      <label className="keyer-field">
        <span>{t.onLotwLocation}</span>
        <input
          value={loc}
          spellCheck={false}
          placeholder="IU6CWS Cupello"
          onChange={(e) => setLoc(e.currentTarget.value)}
          onBlur={() => loc !== cfg.lotwLocation && void update({ lotwLocation: loc })}
        />
      </label>
      <Toggle label={t.onLotwAuto} checked={cfg.lotwAuto} onChange={(v) => void update({ lotwAuto: v })} />
      <div className="panel-row">
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setMsg(t.onLotwRunning);
            const r = await bridge.lotwUpload();
            setBusy(false);
            setMsg(fill(r.ok ? t.onLotwDone : t.onLotwError, { M: `${r.message ?? r.error ?? ""}${r.detail ? ` — ${r.detail}` : ""}` }));
          }}
        >
          {t.onLotwUploadFile}
        </button>
      </div>
      {msg && <p className="panel-hint online-msg">{msg}</p>}
    </section>
  );
}
