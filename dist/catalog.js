import { defineCatalog } from "@json-render/core";
import { standardComponents, } from "@json-render/tui";
import { standardComponentDefinitions } from "@json-render/tui/catalog";
import { schema } from "@json-render/tui/schema";
import { drawBox, inset, split, text } from "tui";
import { z } from "zod";
const BG = "default";
const BG_SELECTED = "default";
const BG_BADGE_WARN = "default";
const BG_BADGE_OK = "default";
const BORDER_COLOR = "#343b48";
const DIVIDER_COLOR = "#282e38";
const TEXT_WHITE = "#f0f4f8";
const TEXT_CYAN = "#5ccfe6";
const TEXT_MUTED = "#8b949e";
const TEXT_DIM = "#6b7280";
const TEXT_AMBER = "#f0a04b";
const TEXT_PINK = "#d16d9e";
const TEXT_INDIGO = "#7c8cf8";
const TEXT_GREEN = "#00e676";
const TEXT_RED = "#f87171";
const HATCH_COLOR = "#5c2d31";
const TRACK_COLOR = "#374151";
const BRAILLE_BASE = 0x2800;
const LEFT_DOTS = [0x40, 0x04, 0x02, 0x01];
const RIGHT_DOTS = [0x80, 0x20, 0x10, 0x08];
function renderBrailleSparkline(values, width) {
    if (width <= 0)
        return "";
    if (values.length === 0)
        return "·".repeat(width);
    const max = Math.max(1e-6, ...values);
    const min = Math.min(0, ...values);
    const span = Math.max(1e-6, max - min);
    // Sample 2*width points
    const samples = [];
    for (let i = 0; i < width * 2; i++) {
        const idx = Math.floor((i / (width * 2)) * values.length);
        const v = values[Math.min(values.length - 1, idx)] ?? 0;
        const norm = Math.max(0, Math.min(1, (v - min) / span));
        samples.push(Math.round(norm * 3));
    }
    let out = "";
    for (let i = 0; i < width; i++) {
        const l = samples[i * 2] ?? 0;
        const r = samples[i * 2 + 1] ?? 0;
        if (l === 0 && r === 0) {
            out += "⡀";
        }
        else {
            out += String.fromCharCode(BRAILLE_BASE | LEFT_DOTS[l] | RIGHT_DOTS[r]);
        }
    }
    return out;
}
function formatBytesGiB(bytes) {
    const gib = bytes / 1024 ** 3;
    if (gib >= 10)
        return `${Math.round(gib)}G`;
    if (gib >= 0.1)
        return `${gib.toFixed(1)}G`;
    const mib = bytes / 1024 ** 2;
    return `${Math.round(mib)}M`;
}
function formatNumber(n, decimals = 0) {
    return n.toFixed(decimals);
}
function s(frame, fg, bg = BG, bold = false, dim = false) {
    return frame.styles.style({ fg, bg, bold, dim });
}
function writeClipped(frame, x, y, str, style, clip) {
    if (y < clip.y || y >= clip.y + clip.rows || x >= clip.x + clip.columns)
        return x;
    return text(frame, x, y, str, style, clip);
}
function writeRightAligned(frame, y, clip, segments) {
    const totalLen = segments.reduce((acc, seg) => acc + seg.text.length, 0);
    let x = Math.max(clip.x, clip.x + clip.columns - totalLen);
    for (const seg of segments) {
        x = writeClipped(frame, x, y, seg.text, seg.style, clip);
    }
}
function renderMonitorHeader(ctx) {
    const { frame, rect, node } = ctx;
    const agentCount = Number(node.props.agentCount ?? 0);
    const processCount = Number(node.props.processCount ?? 0);
    const waitingCount = Number(node.props.waitingCount ?? 0);
    const filterQuery = String(node.props.filterQuery ?? "");
    let x = rect.x + 1;
    const y = rect.y;
    x = writeClipped(frame, x, y, "AGENTS", s(frame, TEXT_WHITE, BG, true), rect);
    x = writeClipped(frame, x, y, " / ", s(frame, TEXT_DIM, BG), rect);
    x = writeClipped(frame, x, y, `${agentCount} agents · ${processCount} processes`, s(frame, TEXT_CYAN, BG), rect);
    if (filterQuery) {
        writeClipped(frame, x + 2, y, `filter: "${filterQuery}"`, s(frame, TEXT_AMBER, BG), rect);
    }
    const badgeBg = waitingCount > 0 ? BG_BADGE_WARN : BG_BADGE_OK;
    const badgeFg = waitingCount > 0 ? TEXT_AMBER : TEXT_GREEN;
    const badgeLabel = waitingCount > 0 ? ` ▲ ${waitingCount} WAITING ` : " ● ALL ACTIVE ";
    const badgeX = Math.max(rect.x, rect.x + rect.columns - badgeLabel.length - 1);
    writeClipped(frame, badgeX, y, badgeLabel, s(frame, badgeFg, badgeBg, true), rect);
}
function renderStatsStrip(ctx) {
    const { frame, rect, node } = ctx;
    const sys = node.props.system;
    if (!sys || rect.rows < 3 || rect.columns < 25)
        return;
    const cols = split(rect, "columns", [-1, -1, -1, -1, -1], 0);
    const memGB = sys.memAgentsBytes / 1024 ** 3;
    const cards = [
        {
            label: "CPU",
            labelColor: TEXT_CYAN,
            value: `${Math.round(sys.cpuPct)}`,
            unit: "%",
            unitColor: TEXT_CYAN,
            history: sys.cpuHistory,
            sparkColor: TEXT_CYAN,
        },
        {
            label: "MEMORY",
            labelColor: "#7aa2c4",
            value: memGB >= 10 ? `${Math.round(memGB)}` : memGB.toFixed(1),
            unit: " GB",
            unitColor: TEXT_CYAN,
            history: sys.memHistory,
            sparkColor: TEXT_INDIGO,
        },
        {
            label: "POWER",
            labelColor: TEXT_AMBER,
            value: formatNumber(sys.powerW, 2),
            unit: " W",
            unitColor: TEXT_AMBER,
            history: sys.powerHistory,
            sparkColor: TEXT_AMBER,
        },
        {
            label: "NETWORK",
            labelColor: TEXT_CYAN,
            value: `${Math.round(sys.netKBps)}`,
            unit: " KB/s",
            unitColor: TEXT_CYAN,
            history: sys.netHistory,
            sparkColor: TEXT_CYAN,
        },
        {
            label: "DISK",
            labelColor: TEXT_PINK,
            value: sys.diskMBps >= 10 ? `${Math.round(sys.diskMBps)}` : sys.diskMBps.toFixed(1),
            unit: " MB/s",
            unitColor: TEXT_PINK,
            history: sys.diskHistory,
            sparkColor: TEXT_PINK,
        },
    ];
    cards.forEach((card, i) => {
        const r = cols[i];
        if (!r)
            return;
        if (i > 0) {
            for (let row = 0; row < 3; row++) {
                writeClipped(frame, r.x, r.y + row, "│", s(frame, DIVIDER_COLOR, BG), r);
            }
        }
        const padX = r.x + (i > 0 ? 2 : 1);
        writeClipped(frame, padX, r.y, card.label, s(frame, card.labelColor, BG), r);
        const vx = writeClipped(frame, padX, r.y + 1, card.value, s(frame, TEXT_WHITE, BG, true), r);
        writeClipped(frame, vx, r.y + 1, card.unit, s(frame, card.unitColor, BG), r);
        const sparkW = Math.max(6, Math.min(16, r.columns - (padX - r.x) - 1));
        const spark = renderBrailleSparkline(card.history, sparkW);
        writeClipped(frame, padX, r.y + 2, spark, s(frame, card.sparkColor, BG), r);
    });
}
function renderAgentResourceBar(ctx) {
    const { frame, rect, node } = ctx;
    const kind = String(node.props.kind ?? "cpu");
    const sys = node.props.system;
    const agents = node.props.agents ?? [];
    if (!sys || rect.rows < 3 || rect.columns < 20)
        return;
    const innerX = rect.x + 1;
    const barW = Math.max(10, rect.columns - 2);
    const clip = { x: innerX, y: rect.y, columns: barW, rows: rect.rows };
    if (kind === "cpu") {
        writeClipped(frame, innerX, rect.y, "CPU · BY AGENT", s(frame, TEXT_MUTED, BG), clip);
        writeRightAligned(frame, rect.y, clip, [
            { text: `${Math.round(sys.cpuPct)}%`, style: s(frame, TEXT_WHITE, BG, true) },
            { text: ` of ${sys.cpuCores} cores`, style: s(frame, TEXT_CYAN, BG) },
        ]);
        const highThreshold = 0.85;
        const highStart = Math.floor(barW * highThreshold);
        let cursor = 0;
        for (const ag of agents.slice(0, 6)) {
            const share = Math.max(0, ag.cpuPct / Math.max(1, sys.cpuCores) / 100);
            const cells = Math.round(share * barW);
            if (cells <= 0)
                continue;
            const seg = "█".repeat(Math.min(cells, barW - cursor));
            writeClipped(frame, innerX + cursor, rect.y + 1, seg, s(frame, ag.color, BG), clip);
            cursor += seg.length;
        }
        const restCells = Math.min(barW - cursor, Math.max(0, Math.round((sys.cpuRestPct / 100) * barW)));
        if (restCells > 0) {
            writeClipped(frame, innerX + cursor, rect.y + 1, "█".repeat(restCells), s(frame, "#4b5563", BG), clip);
            cursor += restCells;
        }
        while (cursor < barW) {
            const ch = cursor >= highStart ? "/" : "·";
            const col = cursor >= highStart ? HATCH_COLOR : TRACK_COLOR;
            writeClipped(frame, innerX + cursor, rect.y + 1, ch, s(frame, col, BG), clip);
            cursor++;
        }
        let lx = innerX;
        lx = writeClipped(frame, lx, rect.y + 2, "■", s(frame, TEXT_GREEN, BG), clip);
        lx = writeClipped(frame, lx, rect.y + 2, ` agents ${Math.round(sys.cpuAgentsPct)}%  `, s(frame, TEXT_MUTED, BG), clip);
        lx = writeClipped(frame, lx, rect.y + 2, "■", s(frame, "#4b5563", BG), clip);
        writeClipped(frame, lx, rect.y + 2, ` rest ${Math.round(sys.cpuRestPct)}%`, s(frame, TEXT_MUTED, BG), clip);
        writeRightAligned(frame, rect.y + 2, clip, [
            { text: "high 85% ▲", style: s(frame, TEXT_DIM, BG) },
        ]);
    }
    else {
        writeClipped(frame, innerX, rect.y, "MEMORY · BY AGENT", s(frame, TEXT_MUTED, BG), clip);
        writeRightAligned(frame, rect.y, clip, [
            { text: formatBytesGiB(sys.memUsedBytes), style: s(frame, TEXT_WHITE, BG, true) },
            {
                text: ` of ${formatBytesGiB(sys.memTotalBytes)} · swap ${formatBytesGiB(sys.memSwapUsedBytes)}`,
                style: s(frame, TEXT_CYAN, BG),
            },
        ]);
        const total = Math.max(1, sys.memTotalBytes);
        const highStart = Math.floor(barW * 0.9);
        let cursor = 0;
        for (const ag of agents.slice(0, 7)) {
            const cells = Math.round((ag.memBytes / total) * barW);
            if (cells <= 0)
                continue;
            const seg = "█".repeat(Math.min(cells, barW - cursor));
            writeClipped(frame, innerX + cursor, rect.y + 1, seg, s(frame, ag.color, BG), clip);
            cursor += seg.length;
        }
        const restCells = Math.min(barW - cursor, Math.max(0, Math.round((sys.memRestBytes / total) * barW)));
        if (restCells > 0) {
            writeClipped(frame, innerX + cursor, rect.y + 1, "█".repeat(restCells), s(frame, "#4b5563", BG), clip);
            cursor += restCells;
        }
        const cachedCells = Math.min(barW - cursor, Math.max(0, Math.round((sys.memCachedBytes / total) * barW)));
        if (cachedCells > 0) {
            writeClipped(frame, innerX + cursor, rect.y + 1, "█".repeat(cachedCells), s(frame, "#2d333f", BG), clip);
            cursor += cachedCells;
        }
        while (cursor < barW) {
            const ch = cursor >= highStart ? "/" : "·";
            const col = cursor >= highStart ? HATCH_COLOR : TRACK_COLOR;
            writeClipped(frame, innerX + cursor, rect.y + 1, ch, s(frame, col, BG), clip);
            cursor++;
        }
        let lx = innerX;
        lx = writeClipped(frame, lx, rect.y + 2, "■", s(frame, TEXT_GREEN, BG), clip);
        lx = writeClipped(frame, lx, rect.y + 2, ` agents ${formatBytesGiB(sys.memAgentsBytes)}  `, s(frame, TEXT_MUTED, BG), clip);
        lx = writeClipped(frame, lx, rect.y + 2, "■", s(frame, "#4b5563", BG), clip);
        lx = writeClipped(frame, lx, rect.y + 2, ` rest ${formatBytesGiB(sys.memRestBytes)}  `, s(frame, TEXT_MUTED, BG), clip);
        lx = writeClipped(frame, lx, rect.y + 2, "■", s(frame, "#2d333f", BG), clip);
        writeClipped(frame, lx, rect.y + 2, ` cached ${formatBytesGiB(sys.memCachedBytes)}`, s(frame, TEXT_MUTED, BG), clip);
        writeRightAligned(frame, rect.y + 2, clip, [
            { text: "high 90% ▲", style: s(frame, TEXT_DIM, BG) },
        ]);
    }
}
function renderAgentsTreePanel(ctx) {
    const { frame, rect, node } = ctx;
    const inner = drawBox(frame.cells, rect, {
        border: "rounded",
        style: s(frame, BORDER_COLOR, BG),
    });
    if (inner.rows < 2 || inner.columns < 20)
        return;
    const agents = node.props.agents ?? [];
    const selectedId = String(node.props.selectedId ?? "");
    const expandedIds = node.props.expandedIds ?? [];
    const sortMode = node.props.sortMode ?? "power";
    const sortTitle = `AGENTS BY ${sortMode.toUpperCase()}`;
    writeClipped(frame, inner.x + 1, inner.y, sortTitle, s(frame, TEXT_AMBER, BG, true), inner);
    writeRightAligned(frame, inner.y, inset(inner, [0, 1]), [
        { text: `${agents.length} agents`, style: s(frame, TEXT_MUTED, BG) },
    ]);
    const listArea = {
        x: inner.x,
        y: inner.y + 1,
        columns: inner.columns,
        rows: Math.max(0, inner.rows - 1),
    };
    if (agents.length === 0) {
        writeClipped(frame, listArea.x + 2, listArea.y + 1, "No matching local agents running.", s(frame, TEXT_DIM, BG), listArea);
        return;
    }
    const maxPower = Math.max(0.5, ...agents.map((a) => a.powerW));
    let rowY = listArea.y;
    // Layout columns on right side of each row
    const deltaColW = 9;
    const sparkColW = 10;
    const valColW = 7;
    const meterColW = Math.max(6, Math.min(14, Math.floor(listArea.columns * 0.18)));
    const rightBlockW = meterColW + 1 + valColW + 1 + sparkColW + 1 + deltaColW + 1;
    const nameColW = Math.max(12, listArea.columns - rightBlockW - 2);
    for (const ag of agents) {
        if (rowY >= listArea.y + listArea.rows)
            break;
        const isSelected = ag.id === selectedId;
        const rowBg = isSelected ? BG_SELECTED : BG;
        const rowRect = { x: listArea.x, y: rowY, columns: listArea.columns, rows: 1 };
        let x = listArea.x;
        if (isSelected) {
            x = writeClipped(frame, x, rowY, "▎ ", s(frame, TEXT_CYAN, rowBg, true), rowRect);
        }
        else {
            x = writeClipped(frame, x, rowY, "  ", s(frame, TEXT_DIM, rowBg), rowRect);
        }
        x = writeClipped(frame, x, rowY, "■ ", s(frame, ag.color, rowBg), rowRect);
        const nameClip = { x, y: rowY, columns: Math.max(4, nameColW - 4), rows: 1 };
        x = writeClipped(frame, x, rowY, `${ag.name} `, s(frame, TEXT_WHITE, rowBg, true), nameClip);
        writeClipped(frame, x, rowY, ag.project, s(frame, TEXT_CYAN, rowBg), nameClip);
        const rightX = listArea.x + listArea.columns - rightBlockW;
        const ratio = Math.max(0.05, Math.min(1, ag.powerW / maxPower));
        const filled = Math.max(1, Math.round(ratio * meterColW));
        const meterStr = "─".repeat(filled) + " ".repeat(meterColW - filled);
        writeClipped(frame, rightX, rowY, meterStr, s(frame, TEXT_CYAN, rowBg), rowRect);
        const valStr = `${ag.powerW.toFixed(2)}W`.padStart(valColW);
        writeClipped(frame, rightX + meterColW + 1, rowY, valStr, s(frame, TEXT_WHITE, rowBg), rowRect);
        const spark = renderBrailleSparkline(ag.sparkline, sparkColW);
        writeClipped(frame, rightX + meterColW + 1 + valColW + 1, rowY, spark, s(frame, TEXT_CYAN, rowBg), rowRect);
        const deltaX = rightX + meterColW + 1 + valColW + 1 + sparkColW + 1;
        const deltaSign = ag.powerDeltaW <= 0 ? "▼" : "▲";
        const deltaColor = ag.powerDeltaW <= 0 ? TEXT_GREEN : TEXT_RED;
        const dx = writeClipped(frame, deltaX, rowY, deltaSign, s(frame, deltaColor, rowBg), rowRect);
        const deltaText = `${ag.powerDeltaW >= 0 ? "+" : ""}${ag.powerDeltaW.toFixed(2)}W`;
        writeClipped(frame, dx + 1, rowY, deltaText, s(frame, TEXT_MUTED, rowBg), rowRect);
        rowY++;
        // Render expanded child processes
        const isExpanded = isSelected || expandedIds.includes(ag.id);
        if (isExpanded) {
            for (const child of ag.children) {
                if (rowY >= listArea.y + listArea.rows)
                    break;
                const cRect = { x: listArea.x, y: rowY, columns: listArea.columns, rows: 1 };
                const indent = "  ".repeat(Math.min(3, child.depth)) + "  ";
                const cNameClip = { x: listArea.x, y: rowY, columns: nameColW, rows: 1 };
                writeClipped(frame, listArea.x, rowY, `${indent}${child.name}`, s(frame, TEXT_MUTED, BG), cNameClip);
                writeClipped(frame, rightX, rowY, "─".repeat(Math.max(3, Math.floor(meterColW * 0.6))), s(frame, "#2d333f", BG), cRect);
                const cVal = child.powerW >= 0.01 ? `${child.powerW.toFixed(2)}W` : "·";
                writeClipped(frame, rightX + meterColW + 1, rowY, cVal.padStart(valColW), s(frame, child.powerW >= 0.01 ? TEXT_WHITE : TEXT_DIM, BG), cRect);
                const cSpark = "·".repeat(sparkColW);
                writeClipped(frame, rightX + meterColW + 1 + valColW + 1, rowY, cSpark, s(frame, "#2d5f5d", BG), cRect);
                if (child.powerDeltaW !== 0) {
                    const cdSign = child.powerDeltaW <= 0 ? "▼" : "▲";
                    const cdCol = child.powerDeltaW <= 0 ? TEXT_GREEN : TEXT_RED;
                    const cdx = writeClipped(frame, deltaX, rowY, cdSign, s(frame, cdCol, BG), cRect);
                    writeClipped(frame, cdx + 1, rowY, `${child.powerDeltaW.toFixed(2)}W`, s(frame, TEXT_DIM, BG), cRect);
                }
                rowY++;
            }
        }
    }
}
function renderAgentDetailPanel(ctx) {
    const { frame, rect, node } = ctx;
    const inner = drawBox(frame.cells, rect, {
        border: "rounded",
        style: s(frame, BORDER_COLOR, BG),
    });
    if (inner.rows < 5 || inner.columns < 24)
        return;
    const agent = node.props.agent;
    if (!agent) {
        writeClipped(frame, inner.x + 1, inner.y, "No agent selected", s(frame, TEXT_DIM, BG), inner);
        return;
    }
    const content = inset(inner, [0, 1]);
    // Line 0: agent · project · workspace | status
    let x = writeClipped(frame, content.x, content.y, agent.name, s(frame, TEXT_WHITE, BG, true), content);
    writeClipped(frame, x, content.y, ` · ${agent.project} · ${agent.workspace}`, s(frame, TEXT_CYAN, BG), content);
    const statusColor = agent.status === "working" ? TEXT_GREEN : agent.status === "waiting" ? TEXT_AMBER : TEXT_DIM;
    writeRightAligned(frame, content.y, content, [
        { text: agent.status, style: s(frame, statusColor, BG) },
    ]);
    // Line 1: CPU PEAK MEM POWER THREADS
    let mx = content.x;
    const my = content.y + 1;
    const metrics = [
        { k: "CPU ", kc: TEXT_CYAN, v: `${agent.cpuPct.toFixed(1)}%  `, vc: TEXT_WHITE },
        { k: "PEAK ", kc: TEXT_MUTED, v: `${Math.round(agent.peakCpuPct)}%  `, vc: TEXT_WHITE },
        { k: "MEM ", kc: TEXT_MUTED, v: `${formatBytesGiB(agent.memBytes)}  `, vc: TEXT_AMBER },
        { k: "POWER ", kc: TEXT_MUTED, v: `${agent.powerW.toFixed(2)}W  `, vc: TEXT_WHITE },
        { k: "THREADS ", kc: TEXT_MUTED, v: `${agent.threads}`, vc: TEXT_WHITE },
    ];
    for (const m of metrics) {
        mx = writeClipped(frame, mx, my, m.k, s(frame, m.kc, BG), content);
        mx = writeClipped(frame, mx, my, m.v, s(frame, m.vc, BG, true), content);
    }
    // Area chart in middle rows
    const chartTop = content.y + 2;
    const chartRows = Math.max(2, content.rows - 5);
    const yLabelW = 7;
    const plotX = content.x + yLabelW;
    const plotW = Math.max(8, content.columns - yLabelW);
    const maxW = Math.max(5, Math.ceil(Math.max(...agent.powerHistory, 1) * 1.15));
    const refW = Math.max(1, Math.round((maxW / 3) * 100) / 100);
    writeClipped(frame, content.x, chartTop, `${maxW.toFixed(1)}W`, s(frame, TEXT_PINK, BG), content);
    const refRowOffset = Math.max(1, Math.floor(chartRows * 0.6));
    if (refRowOffset < chartRows) {
        writeClipped(frame, content.x, chartTop + refRowOffset, `${refW.toFixed(2)}W`, s(frame, TEXT_PINK, BG), content);
    }
    // Draw reference dashed line & bars
    const hist = agent.powerHistory;
    for (let col = 0; col < plotW; col++) {
        const hIdx = Math.floor((col / plotW) * Math.max(1, hist.length));
        const val = hist[Math.min(hist.length - 1, hIdx)] ?? 0;
        const norm = Math.max(0, Math.min(1, val / maxW));
        const barHalfRows = Math.round(norm * chartRows * 2);
        for (let r = 0; r < chartRows; r++) {
            const y = chartTop + chartRows - 1 - r;
            const cellLow = r * 2;
            const cellHigh = r * 2 + 1;
            if (barHalfRows > cellHigh) {
                const barCol = r >= chartRows - 1 ? "#ff7b54" : r >= 1 ? "#ea580c" : "#c2410c";
                writeClipped(frame, plotX + col, y, "█", s(frame, barCol, BG), content);
            }
            else if (barHalfRows > cellLow) {
                writeClipped(frame, plotX + col, y, "▄", s(frame, "#ff9a62", BG), content);
            }
            else if (y === chartTop + refRowOffset) {
                writeClipped(frame, plotX + col, y, "┈", s(frame, HATCH_COLOR, BG), content);
            }
        }
    }
    // X-axis row
    const axisY = chartTop + chartRows;
    if (axisY < content.y + content.rows) {
        writeClipped(frame, plotX, axisY, "-60s", s(frame, TEXT_DIM, BG), content);
        const centerLabel = "POWER";
        const cx = plotX + Math.max(0, Math.floor((plotW - centerLabel.length) / 2));
        writeClipped(frame, cx, axisY, centerLabel, s(frame, TEXT_AMBER, BG), content);
        writeRightAligned(frame, axisY, content, [{ text: "now", style: s(frame, TEXT_DIM, BG) }]);
    }
    // Bottom NET / DISK & processes / ports
    const netY = axisY + 1;
    if (netY < content.y + content.rows) {
        let nx = content.x;
        nx = writeClipped(frame, nx, netY, "NET ", s(frame, TEXT_CYAN, BG), content);
        nx = writeClipped(frame, nx, netY, "↓ ·  ↑ ·   ", s(frame, TEXT_WHITE, BG), content);
        nx = writeClipped(frame, nx, netY, "DISK ", s(frame, TEXT_PINK, BG), content);
        const writeMB = Math.round(agent.diskWriteBytes / 1024 ** 2);
        const readMB = Math.round(agent.diskReadBytes / 1024 ** 2);
        writeClipped(frame, nx, netY, `read ${readMB > 0 ? `${readMB}M` : "·"}  write ${writeMB > 0 ? `${writeMB}M` : "·"}`, s(frame, TEXT_WHITE, BG), content);
    }
    const procY = axisY + 2;
    if (procY < content.y + content.rows) {
        let px = content.x;
        px = writeClipped(frame, px, procY, `${agent.processCount} processes`, s(frame, TEXT_CYAN, BG), content);
        if (agent.ports.length > 0) {
            writeClipped(frame, px + 3, procY, `ports ${agent.ports.map((p) => `:${p}`).join(" ")}`, s(frame, TEXT_MUTED, BG), content);
        }
    }
}
function renderEventsPanel(ctx) {
    const { frame, rect, node } = ctx;
    const inner = drawBox(frame.cells, rect, {
        border: "rounded",
        style: s(frame, BORDER_COLOR, BG),
    });
    if (inner.rows < 2 || inner.columns < 20)
        return;
    const content = inset(inner, [0, 1]);
    writeClipped(frame, content.x, content.y, "EVENTS", s(frame, TEXT_MUTED, BG), content);
    const events = node.props.events ?? [];
    const maxRows = Math.max(0, content.rows - 1);
    for (let i = 0; i < Math.min(maxRows, events.length); i++) {
        const ev = events[i];
        const y = content.y + 1 + i;
        let x = writeClipped(frame, content.x, y, `${ev.time} `, s(frame, TEXT_DIM, BG), content);
        const icon = ev.kind === "warn" ? "▲ " : ev.kind === "port" ? "◆ " : "● ";
        const iconColor = ev.kind === "warn" ? TEXT_AMBER : ev.kind === "port" ? TEXT_CYAN : TEXT_GREEN;
        x = writeClipped(frame, x, y, icon, s(frame, iconColor, BG), content);
        const subjColor = ev.kind === "port" ? TEXT_CYAN : ev.kind === "info" ? TEXT_GREEN : TEXT_MUTED;
        x = writeClipped(frame, x, y, `${ev.subject} `, s(frame, subjColor, BG), content);
        if (ev.detail) {
            const detColor = ev.kind === "warn" ? TEXT_AMBER : TEXT_CYAN;
            writeClipped(frame, x, y, ev.detail, s(frame, detColor, BG), content);
        }
    }
}
function renderKeyHintsFooter(ctx) {
    const { frame, rect, node } = ctx;
    const timestamp = String(node.props.timestamp ?? "");
    const hints = [
        ["↑↓", " select  "],
        ["↵", " open  "],
        ["x", " stop its processes  "],
        ["/", " filter  "],
        ["s", " sort"],
    ];
    let x = rect.x + 1;
    for (const [k, desc] of hints) {
        x = writeClipped(frame, x, rect.y, k, s(frame, TEXT_CYAN, BG), rect);
        x = writeClipped(frame, x, rect.y, desc, s(frame, TEXT_DIM, BG), rect);
    }
    writeRightAligned(frame, rect.y, inset(rect, [0, 1]), [
        { text: timestamp, style: s(frame, TEXT_DIM, BG) },
    ]);
}
export const monitorCatalog = defineCatalog(schema, {
    components: {
        ...standardComponentDefinitions,
        MonitorHeader: {
            props: z.object({
                agentCount: z.number(),
                processCount: z.number(),
                waitingCount: z.number(),
                filterQuery: z.string().optional(),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "Top AGENTS status header with waiting badge.",
        },
        StatsStrip: {
            props: z.object({
                system: z.any(),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "5-column live system metrics strip with braille sparklines.",
        },
        AgentResourceBar: {
            props: z.object({
                kind: z.enum(["cpu", "memory"]),
                system: z.any(),
                agents: z.array(z.any()),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "Segmented horizontal resource bar by agent.",
        },
        AgentsTreePanel: {
            props: z.object({
                agents: z.array(z.any()),
                selectedId: z.string(),
                expandedIds: z.array(z.string()),
                sortMode: z.enum(["power", "cpu", "memory", "name"]),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "Bordered agent tree panel sorted by power/cpu/memory/name.",
        },
        AgentDetailPanel: {
            props: z.object({
                agent: z.any().optional(),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "Selected agent metrics and 60s power area chart.",
        },
        EventsPanel: {
            props: z.object({
                events: z.array(z.any()),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "Live events log box.",
        },
        KeyHintsFooter: {
            props: z.object({
                timestamp: z.string(),
                size: z.number().optional(),
            }),
            slots: [],
            events: [],
            description: "Bottom keybinding hint bar with clock.",
        },
    },
    actions: {
        confirmStopAgent: {
            params: z.object({ agentId: z.string().optional() }),
            description: "Stop the selected agent process tree.",
        },
        applyFilter: {
            params: z.object({ query: z.string().optional() }),
            description: "Apply agent filter query and close filter dialog.",
        },
        closeFilter: {
            params: z.object({}),
            description: "Close the filter dialog.",
        },
    },
});
export const monitorComponents = {
    ...standardComponents,
    MonitorHeader: renderMonitorHeader,
    StatsStrip: renderStatsStrip,
    AgentResourceBar: renderAgentResourceBar,
    AgentsTreePanel: renderAgentsTreePanel,
    AgentDetailPanel: renderAgentDetailPanel,
    EventsPanel: renderEventsPanel,
    KeyHintsFooter: renderKeyHintsFooter,
};
