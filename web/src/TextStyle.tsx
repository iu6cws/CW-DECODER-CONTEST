// Pulsanti per dimensione e colore del testo decodificato (IU6CWS).
import { TEXT_COLORS, type TextColorId } from "./const";
import { STRINGS, type Language } from "./i18n";

type TextStyleControlsProps = {
  language: Language;
  onSmaller: () => void;
  onLarger: () => void;
  canSmaller: boolean;
  canLarger: boolean;
  color: TextColorId;
  setColor: (color: TextColorId) => void;
};

export function TextStyleControls({
  language,
  onSmaller,
  onLarger,
  canSmaller,
  canLarger,
  color,
  setColor,
}: TextStyleControlsProps) {
  const t = STRINGS[language];
  return (
    <div className="text-style">
      <div className="copy-size" role="group" aria-label={t.textSize}>
        <button type="button" className="ghost ghost-square" onClick={onSmaller} disabled={!canSmaller} aria-label={t.smallerText}>
          A−
        </button>
        <button type="button" className="ghost ghost-square" onClick={onLarger} disabled={!canLarger} aria-label={t.largerText}>
          A+
        </button>
      </div>
      <div className="color-dots" role="radiogroup" aria-label={t.textColor}>
        {TEXT_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={color === c.id}
            aria-label={t.colorNames[c.id]}
            title={t.colorNames[c.id]}
            className={`color-dot${color === c.id ? " color-dot-on" : ""}`}
            style={{ background: c.value }}
            onClick={() => setColor(c.id)}
          />
        ))}
      </div>
    </div>
  );
}
