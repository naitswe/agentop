import type { TuiActionHandler, TuiSession } from "@json-render/tui";
import type { Key } from "tui";
import type { AgentInfo, MonitorSnapshot, SortMode } from "./collector.ts";

const SORT_ORDER: SortMode[] = ["power", "cpu", "memory", "name"];

export function sortAgents(agents: AgentInfo[], mode: SortMode): AgentInfo[] {
  const copy = [...agents];
  copy.sort((a, b) => {
    switch (mode) {
      case "power":
        return b.powerW - a.powerW || b.cpuPct - a.cpuPct;
      case "cpu":
        return b.cpuPct - a.cpuPct || b.powerW - a.powerW;
      case "memory":
        return b.memBytes - a.memBytes || b.powerW - a.powerW;
      case "name":
        return a.name.localeCompare(b.name) || a.project.localeCompare(b.project);
    }
  });
  return copy;
}

export function filterAgents(agents: AgentInfo[], query: string): AgentInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return agents;
  return agents.filter(
    (a) =>
      a.name.toLowerCase().includes(q) ||
      a.project.toLowerCase().includes(q) ||
      a.workspace.toLowerCase().includes(q),
  );
}

export function syncSessionView(session: TuiSession, allAgents: AgentInfo[]): void {
  const sortMode = (session.getValue("/sortMode") as SortMode | undefined) ?? "power";
  const filterQuery = String(session.getValue("/filterQuery") ?? "");
  const filtered = sortAgents(filterAgents(allAgents, filterQuery), sortMode);

  const prevSelected = String(session.getValue("/selectedId") ?? "");
  const selected =
    filtered.find((a) => a.id === prevSelected) ?? filtered[0] ?? null;

  session.setValue("/agents", filtered);
  session.setValue("/selectedId", selected ? selected.id : "");
  session.setValue("/selectedAgent", selected);
}

export function applySnapshotToSession(
  session: TuiSession,
  snapshot: MonitorSnapshot,
  rawAgentsStore: { current: AgentInfo[] },
): void {
  rawAgentsStore.current = snapshot.agents;
  session.setValue("/agentCount", snapshot.agentCount);
  session.setValue("/processCount", snapshot.processCount);
  session.setValue("/waitingCount", snapshot.waitingCount);
  session.setValue("/timestamp", snapshot.timestamp);
  session.setValue("/system", snapshot.system);
  session.setValue("/events", snapshot.events);
  syncSessionView(session, snapshot.agents);
}

export function createMonitorActions(rawAgentsStore: {
  current: AgentInfo[];
}): Record<string, TuiActionHandler> {
  return {
    applyFilter: (params, ctx) => {
      const q = String(params.query ?? "");
      ctx.setState("/filterQuery", q);
      ctx.setState("/filterDraft", q);
      ctx.setState("/filterOpen", false);
      // Re-filter current agents
      const sortMode = (ctx.state.sortMode as SortMode | undefined) ?? "power";
      const filtered = sortAgents(filterAgents(rawAgentsStore.current, q), sortMode);
      const prevSelected = String(ctx.state.selectedId ?? "");
      const selected = filtered.find((a) => a.id === prevSelected) ?? filtered[0] ?? null;
      ctx.setState("/agents", filtered);
      ctx.setState("/selectedId", selected ? selected.id : "");
      ctx.setState("/selectedAgent", selected);
    },
    closeFilter: (_params, ctx) => {
      ctx.setState("/filterOpen", false);
    },
    confirmStopAgent: (params, ctx) => {
      const targetId = String(params.agentId ?? ctx.state.selectedId ?? "");
      const agents = (ctx.state.agents as AgentInfo[] | undefined) ?? [];
      const target = agents.find((a) => a.id === targetId);
      ctx.setState("/stopConfirmOpen", false);
      if (!target) return;

      for (const pid of [...target.pids].reverse()) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
          // Process may have already exited or lack permission
        }
      }
    },
  };
}

export function handleMonitorKey(
  session: TuiSession,
  key: Key,
  rawAgentsStore: { current: AgentInfo[] },
  onQuit: () => void,
): boolean {
  const filterOpen = Boolean(session.getValue("/filterOpen"));
  const stopOpen = Boolean(session.getValue("/stopConfirmOpen"));
  if (filterOpen || stopOpen) return false;

  const agents = (session.getValue("/agents") as AgentInfo[] | undefined) ?? [];
  const selectedId = String(session.getValue("/selectedId") ?? "");
  const currentIdx = agents.findIndex((a) => a.id === selectedId);

  const selectIndex = (idx: number) => {
    if (agents.length === 0) return;
    const clamped = Math.max(0, Math.min(agents.length - 1, idx));
    const next = agents[clamped];
    if (!next) return;
    session.setValue("/selectedId", next.id);
    session.setValue("/selectedAgent", next);
  };

  if (key.name === "up" || (key.name === "char" && key.text === "k")) {
    selectIndex((currentIdx >= 0 ? currentIdx : 0) - 1);
    return true;
  }
  if (key.name === "down" || (key.name === "char" && key.text === "j")) {
    selectIndex((currentIdx >= 0 ? currentIdx : -1) + 1);
    return true;
  }
  if (key.name === "mouse" && key.mouse) {
    if (key.mouse.action === "scroll-up") {
      selectIndex((currentIdx >= 0 ? currentIdx : 0) - 1);
      return true;
    }
    if (key.mouse.action === "scroll-down") {
      selectIndex((currentIdx >= 0 ? currentIdx : -1) + 1);
      return true;
    }
  }
  if (key.name === "enter" && selectedId) {
    const expanded = (session.getValue("/expandedIds") as string[] | undefined) ?? [];
    const next = expanded.includes(selectedId)
      ? expanded.filter((id) => id !== selectedId)
      : [...expanded, selectedId];
    session.setValue("/expandedIds", next);
    return true;
  }
  if (key.name === "char" && key.text === "s") {
    const cur = (session.getValue("/sortMode") as SortMode | undefined) ?? "power";
    const nextSort = SORT_ORDER[(SORT_ORDER.indexOf(cur) + 1) % SORT_ORDER.length]!;
    session.setValue("/sortMode", nextSort);
    syncSessionView(session, rawAgentsStore.current);
    return true;
  }
  if (key.name === "char" && key.text === "/") {
    session.setValue("/filterDraft", String(session.getValue("/filterQuery") ?? ""));
    session.setValue("/filterOpen", true);
    return true;
  }
  if (key.name === "char" && key.text === "x") {
    const target = agents[currentIdx];
    if (!target) return true;
    session.setValue(
      "/stopTargetLabel",
      `${target.name} · ${target.project} (${target.processCount} processes)`,
    );
    session.setValue("/stopConfirmOpen", true);
    return true;
  }
  if (key.name === "escape" || (key.name === "char" && key.text === "q")) {
    onQuit();
    return true;
  }

  return false;
}
