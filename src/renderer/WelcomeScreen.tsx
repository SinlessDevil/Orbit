import { ChevronRight, PanelsTopLeft } from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";
import { LanguageSelect } from "./i18n";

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
      <div className="welcome-grid" aria-hidden="true" />
      <div className="welcome-language">
        <LanguageSelect />
      </div>
      <div className="welcome-content">
        <div className="welcome-mark">
          <PanelsTopLeft size={30} strokeWidth={1.4} />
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
          <ChevronRight size={17} />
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
      <footer>
        <span className="local-dot" />
        {translateText("Всё хранится на вашем компьютере")}
      </footer>
    </main>
  );
}
