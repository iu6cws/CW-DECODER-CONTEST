// Registro delle sessioni (IU6CWS 1.9.0): il testo decodificato viene salvato
// in un file per giorno, con ora UTC e frequenza di ogni riga.
import { useEffect, useState } from "react";
import { Modal } from "@mantine/core";
import { STRINGS, type Language } from "./i18n";

import { sessionBridge } from "./hooks/useSessionLog";

export function SessionViewer({ open, onClose, language }: { open: boolean; onClose: () => void; language: Language }) {
  const t = STRINGS[language];
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [current, setCurrent] = useState("");
  const [text, setText] = useState("");
  const bridge = sessionBridge();

  useEffect(() => {
    if (!open || !bridge) return;
    void bridge.list().then((list) => {
      setFiles(list);
      setCurrent((c) => c || list[0]?.name || "");
    });
  }, [open, bridge]);

  useEffect(() => {
    if (!open || !bridge || !current) {
      setText("");
      return;
    }
    void bridge.read(current).then(setText);
  }, [open, bridge, current]);

  return (
    <Modal opened={open} onClose={onClose} title={t.sessions} size="xl" classNames={{ content: "sessions" }}>
      {!bridge || files.length === 0 ? (
        <p className="panel-hint">{t.sessionsEmpty}</p>
      ) : (
        <div className="sessions-body">
          <div className="sessions-list">
            {files.map((f) => (
              <button
                key={f.name}
                type="button"
                className={`sessions-day${f.name === current ? " sessions-day-on" : ""}`}
                onClick={() => setCurrent(f.name)}
              >
                {f.name.replace(".txt", "")}
                <span>{Math.max(1, Math.round(f.size / 1024))} kB</span>
              </button>
            ))}
          </div>
          <pre className="sessions-text">{text}</pre>
        </div>
      )}
      <div className="sessions-actions">
        {bridge && (
          <button type="button" className="ghost" onClick={() => void bridge.openFolder()}>
            {t.sessionsFolder}
          </button>
        )}
        <button type="button" className="ghost" onClick={onClose}>
          {t.close}
        </button>
      </div>
    </Modal>
  );
}
