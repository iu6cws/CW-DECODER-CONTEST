// Ricerca dei comandi con ⌘K / Ctrl+K (IU6CWS 1.9.0).
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@mantine/core";

export type Command = {
  id: string;
  label: string;
  /** scorciatoia mostrata a destra */
  keys?: string;
  /** gruppo, per ordinare */
  group?: string;
  run: () => void;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

export function CommandPalette({
  open,
  onClose,
  commands,
  title,
  placeholder,
  empty,
}: {
  open: boolean;
  onClose: () => void;
  commands: Command[];
  title: string;
  placeholder: string;
  empty: string;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  const shown = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean);
    return commands.filter((c) => words.every((w) => norm(`${c.label} ${c.group ?? ""}`).includes(w)));
  }, [commands, query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (c: Command | undefined) => {
    if (!c) return;
    onClose();
    // dopo la chiusura, così il comando può aprire altre finestre
    window.setTimeout(() => c.run(), 0);
  };

  return (
    <Modal
      opened={open}
      onClose={onClose}
      withCloseButton={false}
      size="lg"
      yOffset="12vh"
      padding={0}
      radius="md"
      title={undefined}
      aria-label={title}
      classNames={{ content: "palette" }}
    >
      <input
        className="palette-input"
        autoFocus
        value={query}
        placeholder={placeholder}
        spellCheck={false}
        onChange={(e) => {
          setQuery(e.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(shown.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            run(shown[active]);
          }
        }}
      />
      <div className="palette-list" ref={listRef} role="listbox" aria-label={title}>
        {shown.length === 0 && <div className="palette-empty">{empty}</div>}
        {shown.map((c, i) => (
          <button
            key={c.id}
            type="button"
            role="option"
            aria-selected={i === active}
            data-index={i}
            className={`palette-item${i === active ? " palette-item-on" : ""}`}
            onMouseEnter={() => setActive(i)}
            onClick={() => run(c)}
          >
            {c.group && <span className="palette-group">{c.group}</span>}
            <span className="palette-label">{c.label}</span>
            {c.keys && <kbd className="palette-keys">{c.keys}</kbd>}
          </button>
        ))}
      </div>
    </Modal>
  );
}
