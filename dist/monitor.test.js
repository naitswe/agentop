import assert from "node:assert/strict";
import test from "node:test";
import { createTestTui } from "@json-render/tui";
import { monitorComponents } from "./catalog.js";
import { createDemoSnapshot, detectAgentName, LocalAgentCollector, } from "./collector.js";
import { applySnapshotToSession, createMonitorActions, handleMonitorKey, } from "./controller.js";
import { getValidatedMonitorSpec } from "./spec.js";
function setupTestMonitor(columns = 90, rows = 44) {
    const rawAgentsStore = { current: [] };
    let quitCalled = false;
    const tui = createTestTui({
        spec: getValidatedMonitorSpec(),
        components: monitorComponents,
        actions: createMonitorActions(rawAgentsStore),
        columns,
        rows,
        keys: (key) => handleMonitorKey(tui.session, key, rawAgentsStore, () => {
            quitCalled = true;
        }),
    });
    applySnapshotToSession(tui.session, createDemoSnapshot(), rawAgentsStore);
    tui.settle();
    return { tui, rawAgentsStore, wasQuitCalled: () => quitCalled };
}
test("renders exact dashboard sections at 90x44", () => {
    const { tui } = setupTestMonitor(90, 44);
    const screenText = tui.screen().join("\n");
    assert.match(screenText, /AGENTS \/ 21 agents · 135 processes/);
    assert.match(screenText, /2 WAITING/);
    assert.match(screenText, /CPU/);
    assert.match(screenText, /MEMORY/);
    assert.match(screenText, /POWER/);
    assert.match(screenText, /NETWORK/);
    assert.match(screenText, /DISK/);
    assert.match(screenText, /CPU · BY AGENT/);
    assert.match(screenText, /MEMORY · BY AGENT/);
    assert.match(screenText, /AGENTS BY POWER/);
    assert.match(screenText, /claude pricing-site/);
    assert.match(screenText, /python blender-mcp/);
    assert.match(screenText, /claude · pricing-site · sparkling-forest/);
    assert.match(screenText, /THREADS 70/);
    assert.match(screenText, /ports :8765 :53527/);
    assert.match(screenText, /EVENTS/);
    assert.match(screenText, /watching 21 agents/);
    assert.match(screenText, /stop its processes/);
});
test("renders cleanly at 80x24 without crashing", () => {
    const { tui } = setupTestMonitor(80, 24);
    const lines = tui.screen();
    assert.equal(lines.length, 24);
    assert.match(lines[0] ?? "", /AGENTS/);
});
test("keyboard navigation, sort cycling, filter and stop dialogs work", () => {
    const { tui } = setupTestMonitor(90, 44);
    // Cycle sort with 's'
    tui.press("s");
    tui.settle();
    assert.match(tui.screen().join("\n"), /AGENTS BY CPU/);
    // Navigate down to codex
    tui.press("down");
    tui.settle();
    assert.equal(tui.session.getValue("/selectedId"), "codex-2001");
    assert.match(tui.screen().join("\n"), /codex · api-gateway · cobalt-ridge/);
    // Open filter dialog with '/'
    tui.press("/");
    tui.settle();
    assert.equal(tui.session.getValue("/filterOpen"), true);
    assert.match(tui.screen().join("\n"), /Filter Agents/);
    tui.press("escape");
    tui.settle();
    // Open stop confirmation dialog with 'x'
    tui.press("x");
    tui.settle();
    assert.equal(tui.session.getValue("/stopConfirmOpen"), true);
    assert.match(tui.screen().join("\n"), /Stop Agent Processes/);
});
test("LocalAgentCollector collects real Linux system metrics", async () => {
    const collector = new LocalAgentCollector();
    const snap = await collector.collect();
    assert.ok(snap.system.cpuCores >= 1);
    assert.ok(snap.system.memTotalBytes > 0);
    assert.ok(Array.isArray(snap.agents));
    assert.ok(Array.isArray(snap.events));
});
test("detectAgentName detects omp, pi, devin, fx, codex, claude, agy without false positives", () => {
    assert.equal(detectAgentName({ comm: "omp", args: "omp" }), "omp");
    assert.equal(detectAgentName({ comm: "bun", args: "bun /home/nait/.bun/bin/omp" }), "omp");
    assert.equal(detectAgentName({ comm: "node", args: "node /usr/lib/node_modules/@mariozechner/pi-coding-agent/dist/cli.js" }), "pi");
    assert.equal(detectAgentName({ comm: "pi", args: "/usr/local/bin/pi" }), "pi");
    assert.equal(detectAgentName({ comm: "devin", args: "devin run" }), "devin");
    assert.equal(detectAgentName({ comm: "fx", args: "fx --agent" }), "fx");
    assert.equal(detectAgentName({ comm: "codex", args: "/home/nait/.codex/bin/codex app-server" }), "codex");
    assert.equal(detectAgentName({ comm: "agy", args: "/home/nait/.local/share/mise/installs/antigravity-cli/latest/agy" }), "antigravity");
    assert.equal(detectAgentName({ comm: "pipewire", args: "/usr/bin/pipewire" }), null);
    assert.equal(detectAgentName({ comm: "MainThread", args: "node /app/server.js" }), null);
});
