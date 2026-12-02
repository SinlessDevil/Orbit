import { ChevronRight } from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";
import { BrandMark } from "./BrandMark";
import { LanguageSelect } from "./i18n";
import { WelcomeOrbits } from "./WelcomeOrbits";

export function WelcomeScreen({
  showWelcome,
  onShowWelcomeChange,
  onStart,
}: {
  showWelcome: boolean;
  onShowWelcomeChange: (show: boolean) => void;
  onStart: () => void;
}) {
  const translateText = useTranslator();
  return (
    <main className="welcome-screen">
      <WelcomeOrbits />
      <div className="welcome-language">
        <LanguageSelect />
      </div>
      <div className="welcome-content welcome-card">
        <div className="welcome-mark">
          <BrandMark size={80} />
        </div>
        <div className="eyebrow">
          {translateText("ПРОСТРАНСТВО ДЛЯ ВАШИХ ИДЕЙ")}
        </div>
        <h1>{translateText("Моё рабочее место")}</h1>
        <p>
          {translateText("Собрать мысли. Навести порядок. Довести до конца.")}
        </p>
        <button type="button" className="welcome-start" onClick={onStart}>
          {translateText("Начать")}
          <ChevronRight size={20} />
        </button>
        <label className="welcome-skip">
          <input
            type="checkbox"
            checked={!showWelcome}
            onChange={(e) => onShowWelcomeChange(!e.target.checked)}
          />
          {translateText("В следующий раз сразу открывать доски")}
        </label>
      </div>
      <footer className="welcome-footer">
        <span className="local-dot" />
        {translateText("Всё хранится на вашем компьютере")}
      </footer>
    </main>
  );
}
