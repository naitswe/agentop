import { monitorCatalog } from "./catalog.js";
export const rawMonitorSpec = {
    root: "root",
    state: {
        agentCount: 0,
        processCount: 0,
        waitingCount: 0,
        timestamp: "00:00:00",
        system: {
            cpuPct: 0,
            cpuCores: 1,
            cpuAgentsPct: 0,
            cpuRestPct: 0,
            cpuHistory: [],
            memUsedBytes: 0,
            memTotalBytes: 1,
            memCachedBytes: 0,
            memSwapUsedBytes: 0,
            memAgentsBytes: 0,
            memRestBytes: 0,
            memHistory: [],
            powerW: 0,
            powerHistory: [],
            netKBps: 0,
            netHistory: [],
            diskMBps: 0,
            diskHistory: [],
        },
        agents: [],
        selectedAgent: null,
        selectedId: "",
        expandedIds: [],
        sortMode: "power",
        filterQuery: "",
        filterDraft: "",
        filterOpen: false,
        stopConfirmOpen: false,
        stopTargetLabel: "",
        events: [],
    },
    elements: {
        root: {
            type: "Stack",
            props: {
                direction: "vertical",
                gap: 0,
                padding: 0,
            },
            children: [
                "header",
                "statsStrip",
                "cpuBar",
                "memBar",
                "agentsTree",
                "agentDetail",
                "eventsPanel",
                "footer",
                "filterDialog",
                "stopDialog",
            ],
        },
        header: {
            type: "MonitorHeader",
            props: {
                agentCount: { $state: "/agentCount" },
                processCount: { $state: "/processCount" },
                waitingCount: { $state: "/waitingCount" },
                filterQuery: { $state: "/filterQuery" },
                size: 1,
            },
            children: [],
        },
        statsStrip: {
            type: "StatsStrip",
            props: {
                system: { $state: "/system" },
                size: 3,
            },
            children: [],
        },
        cpuBar: {
            type: "AgentResourceBar",
            props: {
                kind: "cpu",
                system: { $state: "/system" },
                agents: { $state: "/agents" },
                size: 3,
            },
            children: [],
        },
        memBar: {
            type: "AgentResourceBar",
            props: {
                kind: "memory",
                system: { $state: "/system" },
                agents: { $state: "/agents" },
                size: 3,
            },
            children: [],
        },
        agentsTree: {
            type: "AgentsTreePanel",
            props: {
                agents: { $state: "/agents" },
                selectedId: { $state: "/selectedId" },
                expandedIds: { $state: "/expandedIds" },
                sortMode: { $state: "/sortMode" },
                size: -3,
            },
            children: [],
        },
        agentDetail: {
            type: "AgentDetailPanel",
            props: {
                agent: { $state: "/selectedAgent" },
                size: -2,
            },
            children: [],
        },
        eventsPanel: {
            type: "EventsPanel",
            props: {
                events: { $state: "/events" },
                size: 8,
            },
            children: [],
        },
        footer: {
            type: "KeyHintsFooter",
            props: {
                timestamp: { $state: "/timestamp" },
                size: 1,
            },
            children: [],
        },
        filterDialog: {
            type: "Dialog",
            props: {
                open: { $state: "/filterOpen" },
                title: "Filter Agents",
                dismissible: true,
                width: 46,
                height: 9,
            },
            on: {
                close: { action: "closeFilter", params: {} },
            },
            children: ["filterStack"],
        },
        filterStack: {
            type: "Stack",
            props: { direction: "vertical", gap: 1, padding: 1 },
            children: ["filterInput", "filterActions"],
        },
        filterInput: {
            type: "Input",
            props: {
                value: { $bindState: "/filterDraft" },
                placeholder: "Type agent or project name...",
                label: "Filter",
            },
            on: {
                submit: { action: "applyFilter", params: { query: { $state: "/filterDraft" } } },
            },
            children: [],
        },
        filterActions: {
            type: "Stack",
            props: { direction: "horizontal", gap: 2 },
            children: ["filterApplyBtn", "filterClearBtn"],
        },
        filterApplyBtn: {
            type: "Button",
            props: { label: "Apply", tone: "primary" },
            on: {
                press: { action: "applyFilter", params: { query: { $state: "/filterDraft" } } },
            },
            children: [],
        },
        filterClearBtn: {
            type: "Button",
            props: { label: "Clear", tone: "muted" },
            on: {
                press: { action: "applyFilter", params: { query: "" } },
            },
            children: [],
        },
        stopDialog: {
            type: "Dialog",
            props: {
                open: { $state: "/stopConfirmOpen" },
                title: "Stop Agent Processes",
                dismissible: true,
                width: 50,
                height: 8,
            },
            on: {
                close: {
                    action: "setState",
                    params: { statePath: "/stopConfirmOpen", value: false },
                },
            },
            children: ["stopStack"],
        },
        stopStack: {
            type: "Stack",
            props: { direction: "vertical", gap: 1, padding: 1 },
            children: ["stopMessage", "stopButtons"],
        },
        stopMessage: {
            type: "Text",
            props: {
                content: { $template: "Send SIGTERM to ${/stopTargetLabel}?" },
                tone: "destructive",
            },
            children: [],
        },
        stopButtons: {
            type: "Stack",
            props: { direction: "horizontal", gap: 2 },
            children: ["stopConfirmBtn", "stopCancelBtn"],
        },
        stopConfirmBtn: {
            type: "Button",
            props: { label: "Stop Processes", tone: "destructive" },
            on: {
                press: { action: "confirmStopAgent", params: { agentId: { $state: "/selectedId" } } },
            },
            children: [],
        },
        stopCancelBtn: {
            type: "Button",
            props: { label: "Cancel", tone: "muted" },
            on: {
                press: {
                    action: "setState",
                    params: { statePath: "/stopConfirmOpen", value: false },
                },
            },
            children: [],
        },
    },
};
export function getValidatedMonitorSpec() {
    const validation = monitorCatalog.validate(rawMonitorSpec);
    if (!validation.success || !validation.data) {
        throw new Error(`Invalid monitor spec: ${validation.error?.message}`);
    }
    return validation.data;
}
