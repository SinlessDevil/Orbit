// Controller of Settings, "Agents (MCP)": whether agents may connect, and the
// local port while they can. The checkbox shows the chosen value at once and
// follows the app's answer when it comes; errors become notifications.
import { useEffect, useRef, useState } from "react";
import type { AgentAccessStatus } from "../../platform/agents/contracts";

export function useAgentAccess(notify: (message: string) => void) {
  const [status, setStatus] = useState<AgentAccessStatus | null>(null),
    [pending, setPending] = useState<boolean | null>(null);
  const report = useRef(notify);
  report.current = notify;
  useEffect(() => {
    let live = true;
    window.shell
      .agents()
      .then((s) => live && setStatus(s))
      .catch((e) => report.current(String(e)));
    return () => {
      live = false;
    };
  }, []);
  return {
    status,
    enabled: pending ?? status?.enabled ?? false,
    busy: pending !== null,
    setEnabled: async (value: boolean) => {
      setPending(value);
      try {
        setStatus(await window.shell.setAgents(value));
      } catch (e) {
        report.current(String(e));
      } finally {
        setPending(null);
      }
    },
  };
}
