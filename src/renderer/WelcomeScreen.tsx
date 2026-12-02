import { CheckSquare, ChevronRight, Orbit } from "lucide-react";
import { useTranslator } from "../platform/localization/presentation/LanguageProvider";
import { BrandMark } from "./BrandMark";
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
      <WelcomeOrbits />
      <div className="welcome-language">
        <LanguageSelect />
      </div>
      <div className="welcome-content welcome-card">
        <div className="welcome-mark">
          <BrandMark size={44} />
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

/** Decorative orbits with the two sections; not interactive. */
function WelcomeOrbits() {
  const translateText = useTranslator();
  return (
    <div className="welcome-orbits" aria-hidden="true">
      <span className="orbit-ring ring-1" />
      <span className="orbit-ring ring-2" />
      <span className="orbit-ring ring-3" />
      <span className="orbit-star star-1" />
      <span className="orbit-star star-2 violet" />
      <span className="orbit-star star-3" />
      <span className="orbit-star star-4 violet" />
      <span className="orbit-star star-5 violet" />
      <span className="orbit-chip chip-tasks">
        <i className="orbit-node" />
        <CheckSquare size={14} />
        {translateText("Задачи")}
      </span>
      <span className="orbit-chip chip-space">
        <i className="orbit-node" />
        <Orbit size={14} />
        {translateText("Созвездия")}
      </span>
    </div>
  );
}
