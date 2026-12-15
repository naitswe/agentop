#!/usr/bin/env node
import { runTui } from "@json-render/tui";
import { monitorComponents } from "./catalog.js";
import { createDemoSnapshot, LocalAgentCollector } from "./collector.js";
import { applySnapshotToSession, createMonitorActions, handleMonitorKey, } from "./controller.js";
import { getValidatedMonitorSpec } from "./spec.js";
const isDemo = process.argv.includes("--demo");
const collector = new LocalAgentCollector();
const rawAgentsStore = { current: [] };
const initialSnapshot = isDemo ? createDemoSnapshot() : await collector.collect();
rawAgentsStore.current = initialSnapshot.agents;
const spec = getValidatedMonitorSpec();
let stopApp = () => { };
const app = runTui({
    spec,
    components: monitorComponents,
    actions: createMonitorActions(rawAgentsStore),
    mouse: true,
    keys: (key) => handleMonitorKey(app.session, key, rawAgentsStore, stopApp),
});
stopApp = () => app.stop({ ok: true }, 0);
applySnapshotToSession(app.session, initialSnapshot, rawAgentsStore);
const timer = setInterval(async () => {
    try {
        const snap = isDemo ? createDemoSnapshot() : await collector.collect();
        applySnapshotToSession(app.session, snap, rawAgentsStore);
    }
    catch {
        // Ignore transient /proc read errors during polling
    }
}, 1000);
try {
    await app.done();
}
finally {
    clearInterval(timer);
}
