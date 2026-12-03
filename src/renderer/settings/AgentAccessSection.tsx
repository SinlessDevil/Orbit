// Settings, "Agents (MCP)": lets agents such as Claude Code and Codex work
// with the app's sections through the MCP bridge (scripts/mcp.cjs), only on
// this computer. State and the command come from useAgentAccess.
import { useTranslator } from "../../platform/localization/presentation/LanguageProvider";
import { useAgentAccess } from "../../app/presentation/useAgentAccess";

export function AgentAccessSection({
  notify,
}: {
  notify: (message: string) => void;
}) {
  const t = useTranslator();
  const agents = useAgentAccess(notify);
  if (!agents.status) return null;
  const port = agents.status.port;
  return (
    <div className="settings-section">
      <h3>{t("Агенты (MCP)")}</h3>
      <label className="setting-check">
        <input
          type="checkbox"
          checked={agents.enabled}
          disabled={agents.busy}
          onChange={(e) => void agents.setEnabled(e.target.checked)}
        />
        {t("Разрешить агентам работать с приложением")}
      </label>
      <p className="muted" role="status">
        {agents.enabled && port
          ? t(
              "Подключение открыто только на этом компьютере (порт {0}). Claude Code в папке проекта подключается сам; настройка для других агентов — в README.",
              { "0": String(port) },
            )
          : t("Агенты не могут подключиться.")}
      </p>
    </div>
  );
}
