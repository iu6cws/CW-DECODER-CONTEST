// Procedura guidata al primo avvio (IU6CWS 1.9.0): lingua e tema, stazione,
// radio (CAT), audio, scorciatoie.
import { useState, type ReactNode } from "react";
import { Modal, NativeSelect, TextInput } from "@mantine/core";
import { STRINGS, type CatState, type Language } from "./i18n";
import { CatSettingsPanel } from "./RadioSettings";
import { catBridge } from "./hooks/useCat";
import { APP_THEMES, themeLabel, type AppTheme } from "./utils/theme";


type WizardProps = {
  open: boolean;
  onClose: () => void;
  language: Language;
  setLanguage: (l: Language) => void;
  theme: AppTheme;
  setTheme: (t: AppTheme) => void;
  myCall: string;
  setMyCall: (c: string) => void;
  locator: string;
  setLocator: (l: string) => void;
  catState: CatState | null;
  logName: string;
  hasLogger: boolean;
  running: boolean;
  onStart: () => void;
  audioInput: ReactNode;
  isMac: boolean;
};


export function Wizard(p: WizardProps) {
  const t = STRINGS[p.language];
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(new Set([0]));
  const steps = [t.wizardStepLook, t.wizardStepStation, t.wizardStepRadio, t.wizardStepAudio, t.wizardStepReady];
  const go = (n: number) => {
    setStep(n);
    setSeen((s) => new Set(s).add(n));
  };
  const mod = p.isMac ? "⌘" : "Ctrl+";
  const last = step === steps.length - 1;

  return (
    <Modal
      opened={p.open}
      onClose={p.onClose}
      title={t.wizardTitle}
      size="lg"
      centered
      classNames={{ content: "wizard" }}
      closeOnClickOutside={false}
    >
      <ol className="wizard-steps">
        {steps.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              className={`wizard-chip${i === step ? " wizard-chip-on" : ""}${seen.has(i) && i !== step ? " wizard-chip-done" : ""}`}
              onClick={() => go(i)}
            >
              <span className="wizard-num">{seen.has(i) && i !== step ? "✓" : i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="wizard-body">
        {step === 0 && (
          <>
            <p>{t.wizardLookText}</p>
            <NativeSelect
              label={t.language}
              data={[
                { value: "it", label: "Italiano" },
                { value: "en", label: "English" },
              ]}
              value={p.language}
              onChange={(e) => p.setLanguage(e.currentTarget.value as Language)}
            />
            <div className="theme-cards">
              {APP_THEMES.map((th) => (
                <button
                  key={th}
                  type="button"
                  className={`theme-card theme-card-${th}${p.theme === th ? " theme-card-on" : ""}`}
                  onClick={() => p.setTheme(th)}
                >
                  <span className="theme-swatch" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  {themeLabel(t, th)}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <p>{t.wizardStationText}</p>
            <div className="panel-row">
              <TextInput
                label={t.keyerMyCall}
                style={{ flex: 1 }}
                value={p.myCall}
                onChange={(e) => p.setMyCall(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9/]/g, ""))}
              />
              <TextInput
                label={t.locator}
                w={140}
                value={p.locator}
                onChange={(e) => p.setLocator(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
              />
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <p>{t.wizardRadioText}</p>
            {catBridge() ? (
              <CatSettingsPanel language={p.language} state={p.catState} logName={p.logName} />
            ) : null}
            {p.hasLogger && (
              <p className="panel-hint">{t.wizardRadioLog.replace("{LOG}", p.logName)}</p>
            )}
          </>
        )}
        {step === 3 && (
          <>
            <p>{t.wizardAudioText}</p>
            {!p.running && (
              <button type="button" className="run" onClick={p.onStart}>
                {t.wizardAudioStart}
              </button>
            )}
            {p.audioInput}
          </>
        )}
        {step === 4 && (
          <>
            <p>{t.wizardReadyText}</p>
            <ul className="wizard-tips">
              <li>
                <kbd>{mod}K</kbd> {t.wizardTipPalette}
              </li>
              <li>
                <kbd>{mod},</kbd> {t.wizardTipSettings}
              </li>
              <li>{t.wizardTipClick}</li>
            </ul>
          </>
        )}
      </div>

      <div className="wizard-actions">
        <button type="button" className="ghost" onClick={p.onClose}>
          {t.wizardSkip}
        </button>
        <span className="copy-spacer" />
        {step > 0 && (
          <button type="button" className="ghost" onClick={() => go(step - 1)}>
            {t.wizardBack}
          </button>
        )}
        <button type="button" className="run" onClick={() => (last ? p.onClose() : go(step + 1))}>
          {last ? t.wizardFinish : t.wizardNext}
        </button>
      </div>
    </Modal>
  );
}
