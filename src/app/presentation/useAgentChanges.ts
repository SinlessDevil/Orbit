// Runs `reload` when an agent (MCP) changed this section's data in main, so
// the screen shows the new state without a restart.
import { useEffect, useRef } from "react";
import type { AgentSection } from "../../platform/agents/contracts";

export function useAgentChanges(section: AgentSection, reload: () => void) {
  const latest = useRef(reload);
  latest.current = reload;
  useEffect(
    () =>
      window.shell.onDataChanged((changed) => {
        if (changed === section) latest.current();
      }),
    [section],
  );
}
