import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import os from "node:os";
import { promisify } from "node:util";
const execFileAsync = promisify(execFile);
const AGENT_COLORS = [
    "#00e676",
    "#00d4ff",
    "#f0a04b",
    "#e06c9f",
    "#a78bfa",
    "#facc15",
    "#60a5fa",
    "#34d399",
];
const AGENT_PATTERNS = [
    { re: /^claude(?:-code)?$/i, name: "claude" },
    { re: /^codex$/i, name: "codex" },
    { re: /^opencode(?:\.exe)?$/i, name: "opencode" },
    { re: /^(?:agy|antigravity)$/i, name: "antigravity" },
    { re: /^omp$|^oh-my-pi$/i, name: "omp" },
    { re: /^pi(?:-coding-agent)?$/i, name: "pi" },
    { re: /^devin$/i, name: "devin" },
    { re: /^fx$/i, name: "fx" },
    { re: /^amp$/i, name: "amp" },
    { re: /^gemini(?:-cli)?$/i, name: "gemini" },
    { re: /^aider$/i, name: "aider" },
    { re: /^cursor(?:-agent)?$/i, name: "cursor" },
    { re: /^goose$/i, name: "goose" },
    { re: /^windsurf$/i, name: "windsurf" },
    { re: /^copilot(?:-cli)?$/i, name: "copilot" },
    { re: /^kilo(?:code)?$/i, name: "kilo" },
    { re: /^cline$/i, name: "cline" },
    { re: /^roo(?:-code)?$/i, name: "roo" },
    { re: /^openhands$/i, name: "openhands" },
    { re: /^droid$/i, name: "droid" },
    { re: /^kiro(?:-cli)?$/i, name: "kiro" },
    { re: /^crush$/i, name: "crush" },
    { re: /^qwen(?:-code)?$/i, name: "qwen" },
    { re: /^auggie$/i, name: "auggie" },
    { re: /^cody$/i, name: "cody" },
    { re: /^plandex$/i, name: "plandex" },
    { re: /^trae$/i, name: "trae" },
];
const AGENT_PATH_PATTERNS = [
    { re: /(?:^|[/@])(claude-code|@anthropic-ai\/claude-code)(?:$|[/@])/i, name: "claude" },
    { re: /(?:^|[/@])(oh-my-pi|@oh-my-pi|omp)(?:$|[/@])/i, name: "omp" },
    { re: /(?:^|[/@])(pi-coding-agent|@mariozechner\/pi-coding-agent)(?:$|[/@])/i, name: "pi" },
    { re: /(?:^|[/@])(opencode|@opencode\/cli)(?:$|[/@])/i, name: "opencode" },
    { re: /(?:^|[/@])(antigravity-cli)(?:$|[/@])/i, name: "antigravity" },
    { re: /(?:^|[/@])(codex|@openai\/codex)(?:$|[/@])/i, name: "codex" },
    { re: /(?:^|[/@])(gemini-cli|@google\/gemini-cli)(?:$|[/@])/i, name: "gemini" },
    { re: /(?:^|[/@])(devin)(?:$|[/@])/i, name: "devin" },
    { re: /(?:^|[/@])(aider-chat|aider)(?:$|[/@])/i, name: "aider" },
];
const RUNTIME_BINS = new Set([
    "node",
    "bun",
    "deno",
    "python",
    "python3",
    "npx",
    "bunx",
    "pnpx",
    "tsx",
    "uv",
    "uvx",
    "mise",
]);
const WORKSPACE_ADJECTIVES = [
    "sparkling",
    "silent",
    "amber",
    "cobalt",
    "velvet",
    "bright",
    "lunar",
    "crisp",
];
const WORKSPACE_NOUNS = [
    "forest",
    "harbor",
    "ridge",
    "meadow",
    "canyon",
    "beacon",
    "glade",
    "summit",
];
function workspaceAlias(pid) {
    const a = WORKSPACE_ADJECTIVES[pid % WORKSPACE_ADJECTIVES.length];
    const b = WORKSPACE_NOUNS[(pid >> 3) % WORKSPACE_NOUNS.length];
    return `${a}-${b}`;
}
function formatClock(d) {
    return d.toTimeString().slice(0, 8);
}
function pushHistory(arr, value, maxLen = 40) {
    const next = [...arr, value];
    return next.length > maxLen ? next.slice(next.length - maxLen) : next;
}
export function detectAgentName(proc) {
    const target = `${proc.comm} ${proc.args}`;
    if (/\b(grep|ps|agent-monitor)\b/i.test(proc.comm)) {
        return null;
    }
    const commClean = proc.comm.replace(/^.*\//, "");
    for (const pat of AGENT_PATTERNS) {
        if (pat.re.test(commClean))
            return pat.name;
    }
    const parts = proc.args.trim().split(/\s+/).filter(Boolean);
    const exeBase = (parts[0] ?? "").replace(/^.*\//, "");
    for (const pat of AGENT_PATTERNS) {
        if (pat.re.test(exeBase))
            return pat.name;
    }
    if (RUNTIME_BINS.has(exeBase.toLowerCase())) {
        for (const arg of parts.slice(1, 4)) {
            if (arg.startsWith("-"))
                continue;
            const argBase = arg.replace(/^.*\//, "").replace(/\.(?:m?js|cjs|ts|py)$/i, "");
            for (const pat of AGENT_PATTERNS) {
                if (pat.re.test(argBase))
                    return pat.name;
            }
            for (const pat of AGENT_PATH_PATTERNS) {
                if (pat.re.test(arg))
                    return pat.name;
            }
        }
    }
    for (const pat of AGENT_PATH_PATTERNS) {
        if (pat.re.test(target))
            return pat.name;
    }
    return null;
}
function deriveProjectName(cwd, args, pid) {
    if (cwd && cwd !== "/" && cwd !== os.homedir()) {
        const base = cwd.split("/").filter(Boolean).pop();
        if (base && base !== "nait")
            return base;
    }
    const match = args.match(/--name\s+([^\s]+)/);
    if (match?.[1])
        return match[1].slice(0, 16);
    return `pid-${pid}`;
}
function cleanProcessLabel(proc) {
    const parts = proc.args.trim().split(/\s+/);
    const bin = (parts[0] ?? proc.comm).split("/").pop() ?? proc.comm;
    if ((bin === "python" || bin === "python3" || bin === "node") && parts[1]) {
        const script = parts[1].split("/").pop() ?? parts[1];
        return `${bin} ${script}`.slice(0, 26);
    }
    return bin.slice(0, 26);
}
export class LocalAgentCollector {
    prevCpuIdle = 0;
    prevCpuTotal = 0;
    prevNetBytes = 0;
    prevDiskSectors = 0;
    prevEnergyUj = null;
    prevTickMs = 0;
    systemCpuHistory = [];
    systemMemHistory = [];
    systemPowerHistory = [];
    systemNetHistory = [];
    systemDiskHistory = [];
    peakCpuByAgent = new Map();
    prevPowerByAgent = new Map();
    powerHistoryByAgent = new Map();
    sparklineByAgent = new Map();
    seenPorts = new Set();
    events = [];
    initializedEvents = false;
    async collect() {
        const now = new Date();
        const nowMs = Date.now();
        const dtSec = this.prevTickMs > 0 ? Math.max(0.2, (nowMs - this.prevTickMs) / 1000) : 1;
        this.prevTickMs = nowMs;
        const [cpuPct, mem, netKBps, diskMBps, rawProcs, portMap, energyW] = await Promise.all([
            this.readCpuPct(),
            this.readMemInfo(),
            this.readNetKBps(dtSec),
            this.readDiskMBps(dtSec),
            this.readProcesses(),
            this.readListeningPorts(),
            this.readPowerWatts(dtSec),
        ]);
        const cores = Math.max(1, os.cpus().length);
        // Build parent->children map
        const byPid = new Map();
        const childrenOf = new Map();
        for (const p of rawProcs) {
            byPid.set(p.pid, p);
            const list = childrenOf.get(p.ppid) ?? [];
            list.push(p);
            childrenOf.set(p.ppid, list);
        }
        // Identify root agent processes (an agent whose ancestor is NOT also an agent)
        const agentNameByPid = new Map();
        for (const p of rawProcs) {
            const detected = detectAgentName(p);
            if (detected)
                agentNameByPid.set(p.pid, detected);
        }
        const rootAgents = [];
        for (const p of rawProcs) {
            const name = agentNameByPid.get(p.pid);
            if (!name)
                continue;
            let ancestor = byPid.get(p.ppid);
            let hasAgentAncestor = false;
            while (ancestor) {
                if (agentNameByPid.has(ancestor.pid)) {
                    hasAgentAncestor = true;
                    break;
                }
                if (ancestor.ppid === ancestor.pid || ancestor.pid <= 1)
                    break;
                ancestor = byPid.get(ancestor.ppid);
            }
            if (!hasAgentAncestor) {
                rootAgents.push({ proc: p, agentName: name });
            }
        }
        // Collect subtree for each root agent
        const agents = [];
        let totalAgentCpuRaw = 0;
        let totalAgentMemBytes = 0;
        let totalProcessCount = 0;
        let waitingCount = 0;
        for (let idx = 0; idx < rootAgents.length; idx++) {
            const { proc: root, agentName } = rootAgents[idx];
            const id = `${agentName}-${root.pid}`;
            const color = AGENT_COLORS[idx % AGENT_COLORS.length];
            // BFS/DFS subtree
            const treeNodes = [];
            const queue = [{ proc: root, depth: 0 }];
            const visited = new Set();
            while (queue.length > 0) {
                const current = queue.shift();
                if (visited.has(current.proc.pid))
                    continue;
                visited.add(current.proc.pid);
                treeNodes.push(current);
                const kids = childrenOf.get(current.proc.pid) ?? [];
                for (const k of kids) {
                    queue.push({ proc: k, depth: current.depth + 1 });
                }
            }
            const pids = treeNodes.map((n) => n.proc.pid);
            const cpuSum = treeNodes.reduce((s, n) => s + n.proc.cpuPct, 0);
            const memSum = treeNodes.reduce((s, n) => s + n.proc.rssBytes, 0);
            const threadsSum = treeNodes.reduce((s, n) => s + n.proc.threads, 0);
            const ports = Array.from(new Set(pids.flatMap((pid) => portMap.get(pid) ?? []))).sort((a, b) => a - b);
            // Power estimate proportional to CPU + active memory if RAPL unavailable
            const baseAgentW = Math.max(0.01, (cpuSum / 100) * 6.5 + (memSum / (1024 ** 3)) * 0.18);
            const prevW = this.prevPowerByAgent.get(id) ?? baseAgentW;
            const powerDeltaW = baseAgentW - prevW;
            this.prevPowerByAgent.set(id, baseAgentW);
            const prevPeak = this.peakCpuByAgent.get(id) ?? 0;
            const peakCpuPct = Math.max(prevPeak, cpuSum);
            this.peakCpuByAgent.set(id, peakCpuPct);
            const pHist = pushHistory(this.powerHistoryByAgent.get(id) ?? [], baseAgentW, 40);
            this.powerHistoryByAgent.set(id, pHist);
            const spHist = pushHistory(this.sparklineByAgent.get(id) ?? [], cpuSum, 16);
            this.sparklineByAgent.set(id, spHist);
            const cwd = await this.readCwd(root.pid);
            const project = deriveProjectName(cwd, root.args, root.pid);
            let status = "idle";
            if (cpuSum >= 1.0) {
                status = "working";
            }
            else if (ports.length > 0 || root.stat.includes("S")) {
                status = treeNodes.length > 1 || cpuSum > 0.1 ? "waiting" : "idle";
            }
            if (status === "waiting")
                waitingCount++;
            // Read /proc/<pid>/io sum if accessible
            let diskReadBytes = 0;
            let diskWriteBytes = 0;
            for (const pid of pids.slice(0, 6)) {
                const io = await this.readProcIo(pid);
                diskReadBytes += io.read;
                diskWriteBytes += io.write;
            }
            const childNodes = treeNodes.slice(1, 12).map((n) => {
                const pW = Math.max(0, (n.proc.cpuPct / 100) * 6.5);
                return {
                    pid: n.proc.pid,
                    ppid: n.proc.ppid,
                    name: cleanProcessLabel(n.proc),
                    cmd: n.proc.args,
                    cpuPct: n.proc.cpuPct,
                    memBytes: n.proc.rssBytes,
                    powerW: pW,
                    powerDeltaW: 0,
                    threads: n.proc.threads,
                    depth: n.depth,
                    ports: portMap.get(n.proc.pid) ?? [],
                    sparkline: [n.proc.cpuPct],
                };
            });
            totalAgentCpuRaw += cpuSum;
            totalAgentMemBytes += memSum;
            totalProcessCount += pids.length;
            agents.push({
                id,
                name: agentName,
                project,
                workspace: workspaceAlias(root.pid),
                color,
                status,
                rootPid: root.pid,
                pids,
                processCount: pids.length,
                threads: threadsSum,
                cpuPct: cpuSum,
                peakCpuPct,
                memBytes: memSum,
                powerW: baseAgentW,
                powerDeltaW,
                netDownKBps: 0,
                netUpKBps: 0,
                diskReadBytes,
                diskWriteBytes,
                ports,
                powerHistory: pHist,
                sparkline: spHist,
                children: childNodes,
            });
            // Emit interesting events
            const clock = formatClock(now);
            if (cpuSum >= 80) {
                this.pushEvent({
                    time: clock,
                    kind: "warn",
                    subject: `${agentName} · ${project}`,
                    detail: `${Math.round(cpuSum)}% CPU`,
                });
            }
            for (const port of ports) {
                const key = `${id}:${port}`;
                if (!this.seenPorts.has(key)) {
                    this.seenPorts.add(key);
                    this.pushEvent({
                        time: clock,
                        kind: "port",
                        subject: `${agentName} :${port}`,
                        detail: "listens",
                    });
                }
            }
        }
        if (!this.initializedEvents) {
            this.initializedEvents = true;
            this.pushEvent({
                time: formatClock(now),
                kind: "info",
                subject: `watching ${agents.length} agents`,
                detail: "",
            });
        }
        const totalAgentPowerW = agents.reduce((s, a) => s + a.powerW, 0);
        const totalPowerW = energyW ?? Math.max(1.2, totalAgentPowerW + (cpuPct / 100) * 8.0);
        const cpuAgentsPct = Math.min(100, totalAgentCpuRaw / cores);
        const cpuRestPct = Math.max(0, cpuPct - cpuAgentsPct);
        const memAgentsBytes = Math.min(mem.usedBytes, totalAgentMemBytes);
        const memRestBytes = Math.max(0, mem.usedBytes - memAgentsBytes);
        this.systemCpuHistory = pushHistory(this.systemCpuHistory, cpuPct, 24);
        this.systemMemHistory = pushHistory(this.systemMemHistory, (mem.usedBytes / Math.max(1, mem.totalBytes)) * 100, 24);
        this.systemPowerHistory = pushHistory(this.systemPowerHistory, totalPowerW, 24);
        this.systemNetHistory = pushHistory(this.systemNetHistory, netKBps, 24);
        this.systemDiskHistory = pushHistory(this.systemDiskHistory, diskMBps, 24);
        return {
            timestamp: formatClock(now),
            agentCount: agents.length,
            processCount: totalProcessCount,
            waitingCount,
            system: {
                cpuPct,
                cpuCores: cores,
                cpuAgentsPct,
                cpuRestPct,
                cpuHistory: this.systemCpuHistory,
                memUsedBytes: mem.usedBytes,
                memTotalBytes: mem.totalBytes,
                memCachedBytes: mem.cachedBytes,
                memSwapUsedBytes: mem.swapUsedBytes,
                memAgentsBytes,
                memRestBytes,
                memHistory: this.systemMemHistory,
                powerW: totalPowerW,
                powerHistory: this.systemPowerHistory,
                netKBps,
                netHistory: this.systemNetHistory,
                diskMBps,
                diskHistory: this.systemDiskHistory,
            },
            agents,
            events: this.events.slice(0, 8),
        };
    }
    pushEvent(ev) {
        const top = this.events[0];
        if (top && top.subject === ev.subject && top.detail === ev.detail)
            return;
        this.events.unshift(ev);
        if (this.events.length > 30)
            this.events.length = 30;
    }
    async readCpuPct() {
        try {
            const content = await readFile("/proc/stat", "utf8");
            const line = content.split("\n")[0] ?? "";
            const parts = line.trim().split(/\s+/).slice(1).map(Number);
            const idle = (parts[3] ?? 0) + (parts[4] ?? 0);
            const total = parts.reduce((a, b) => a + b, 0);
            if (this.prevCpuTotal === 0) {
                this.prevCpuIdle = idle;
                this.prevCpuTotal = total;
                return 0;
            }
            const dIdle = idle - this.prevCpuIdle;
            const dTotal = total - this.prevCpuTotal;
            this.prevCpuIdle = idle;
            this.prevCpuTotal = total;
            if (dTotal <= 0)
                return 0;
            return Math.max(0, Math.min(100, ((dTotal - dIdle) / dTotal) * 100));
        }
        catch {
            return 0;
        }
    }
    async readMemInfo() {
        try {
            const content = await readFile("/proc/meminfo", "utf8");
            const kv = new Map();
            for (const line of content.split("\n")) {
                const m = line.match(/^([^:]+):\s+(\d+)/);
                if (m)
                    kv.set(m[1], Number(m[2]) * 1024);
            }
            const total = kv.get("MemTotal") ?? os.totalmem();
            const avail = kv.get("MemAvailable") ?? os.freemem();
            const cached = (kv.get("Cached") ?? 0) + (kv.get("Buffers") ?? 0);
            const swapTotal = kv.get("SwapTotal") ?? 0;
            const swapFree = kv.get("SwapFree") ?? 0;
            return {
                totalBytes: total,
                usedBytes: Math.max(0, total - avail),
                cachedBytes: cached,
                swapUsedBytes: Math.max(0, swapTotal - swapFree),
            };
        }
        catch {
            const total = os.totalmem();
            const free = os.freemem();
            return {
                totalBytes: total,
                usedBytes: Math.max(0, total - free),
                cachedBytes: 0,
                swapUsedBytes: 0,
            };
        }
    }
    async readNetKBps(dtSec) {
        try {
            const content = await readFile("/proc/net/dev", "utf8");
            let totalBytes = 0;
            for (const line of content.split("\n").slice(2)) {
                const trimmed = line.trim();
                if (!trimmed || trimmed.startsWith("lo:"))
                    continue;
                const parts = trimmed.split(/[:\s]+/);
                const rx = Number(parts[1] ?? 0);
                const tx = Number(parts[9] ?? 0);
                totalBytes += rx + tx;
            }
            if (this.prevNetBytes === 0) {
                this.prevNetBytes = totalBytes;
                return 0;
            }
            const delta = Math.max(0, totalBytes - this.prevNetBytes);
            this.prevNetBytes = totalBytes;
            return delta / 1024 / dtSec;
        }
        catch {
            return 0;
        }
    }
    async readDiskMBps(dtSec) {
        try {
            const content = await readFile("/proc/diskstats", "utf8");
            let sectors = 0;
            for (const line of content.split("\n")) {
                const parts = line.trim().split(/\s+/);
                if (parts.length < 10)
                    continue;
                const dev = parts[2] ?? "";
                if (!/^(sd[a-z]+|nvme\d+n\d+|vd[a-z]+|mmcblk\d+)$/.test(dev))
                    continue;
                sectors += Number(parts[5] ?? 0) + Number(parts[9] ?? 0);
            }
            if (this.prevDiskSectors === 0) {
                this.prevDiskSectors = sectors;
                return 0;
            }
            const deltaSectors = Math.max(0, sectors - this.prevDiskSectors);
            this.prevDiskSectors = sectors;
            return (deltaSectors * 512) / (1024 * 1024) / dtSec;
        }
        catch {
            return 0;
        }
    }
    async readPowerWatts(dtSec) {
        try {
            const energy = Number((await readFile("/sys/class/powercap/intel-rapl:0/energy_uj", "utf8")).trim());
            if (Number.isFinite(energy)) {
                if (this.prevEnergyUj === null) {
                    this.prevEnergyUj = energy;
                    return null;
                }
                const deltaUj = energy >= this.prevEnergyUj ? energy - this.prevEnergyUj : 0;
                this.prevEnergyUj = energy;
                return deltaUj / 1_000_000 / dtSec;
            }
        }
        catch {
            // RAPL may require root
        }
        try {
            const entries = await readdir("/sys/class/power_supply");
            for (const entry of entries) {
                if (!entry.startsWith("BAT"))
                    continue;
                const uw = Number((await readFile(`/sys/class/power_supply/${entry}/power_now`, "utf8")).trim());
                if (Number.isFinite(uw) && uw > 0)
                    return uw / 1_000_000;
            }
        }
        catch {
            // No battery or unreadable
        }
        return null;
    }
    async readProcesses() {
        try {
            const { stdout } = await execFileAsync("ps", [
                "-eo",
                "pid,ppid,pcpu,rss,nlwp,stat,comm,args",
                "--no-headers",
            ]);
            const procs = [];
            for (const line of stdout.split("\n")) {
                const trimmed = line.trim();
                if (!trimmed)
                    continue;
                const m = trimmed.match(/^(\d+)\s+(\d+)\s+([\d.]+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s*(.*)$/);
                if (!m)
                    continue;
                procs.push({
                    pid: Number(m[1]),
                    ppid: Number(m[2]),
                    cpuPct: Number(m[3]),
                    rssBytes: Number(m[4]) * 1024,
                    threads: Number(m[5]),
                    stat: m[6],
                    comm: m[7],
                    args: m[8] || m[7],
                });
            }
            return procs;
        }
        catch {
            return [];
        }
    }
    async readListeningPorts() {
        const map = new Map();
        try {
            const { stdout } = await execFileAsync("ss", ["-tulnpH"]);
            for (const line of stdout.split("\n")) {
                const portMatch = line.match(/:(\d+)\s/);
                const pidMatch = line.match(/pid=(\d+)/);
                if (portMatch && pidMatch) {
                    const pid = Number(pidMatch[1]);
                    const port = Number(portMatch[1]);
                    const list = map.get(pid) ?? [];
                    if (!list.includes(port))
                        list.push(port);
                    map.set(pid, list);
                }
            }
        }
        catch {
            // ss might not be available
        }
        return map;
    }
    async readCwd(pid) {
        try {
            const { readlink } = await import("node:fs/promises");
            return await readlink(`/proc/${pid}/cwd`);
        }
        catch {
            return null;
        }
    }
    async readProcIo(pid) {
        try {
            const content = await readFile(`/proc/${pid}/io`, "utf8");
            const r = Number(content.match(/read_bytes:\s+(\d+)/)?.[1] ?? 0);
            const w = Number(content.match(/write_bytes:\s+(\d+)/)?.[1] ?? 0);
            return { read: r, write: w };
        }
        catch {
            return { read: 0, write: 0 };
        }
    }
}
export function createDemoSnapshot() {
    const now = new Date();
    const clock = formatClock(now);
    return {
        timestamp: clock,
        agentCount: 21,
        processCount: 135,
        waitingCount: 2,
        system: {
            cpuPct: 71,
            cpuCores: 14,
            cpuAgentsPct: 5,
            cpuRestPct: 11,
            cpuHistory: [22, 28, 35, 31, 44, 52, 48, 60, 55, 68, 71, 66, 73, 71],
            memUsedBytes: 27 * 1024 ** 3,
            memTotalBytes: 36 * 1024 ** 3,
            memCachedBytes: 7.5 * 1024 ** 3,
            memSwapUsedBytes: 8.4 * 1024 ** 3,
            memAgentsBytes: 10 * 1024 ** 3,
            memRestBytes: 17 * 1024 ** 3,
            memHistory: [65, 66, 68, 69, 70, 72, 73, 74, 74, 75, 75, 75],
            powerW: 4.86,
            powerHistory: [1.2, 1.4, 2.1, 3.8, 5.2, 4.9, 6.1, 5.4, 4.2, 4.86],
            netKBps: 217,
            netHistory: [12, 18, 15, 22, 40, 85, 190, 240, 217, 195],
            diskMBps: 16,
            diskHistory: [2, 4, 3, 18, 12, 8, 21, 14, 16, 15],
        },
        agents: [
            {
                id: "claude-1001",
                name: "claude",
                project: "pricing-site",
                workspace: "sparkling-forest",
                color: "#00e676",
                status: "working",
                rootPid: 1001,
                pids: [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010],
                processCount: 17,
                threads: 70,
                cpuPct: 66.0,
                peakCpuPct: 208,
                memBytes: 3.4 * 1024 ** 3,
                powerW: 4.76,
                powerDeltaW: -7.74,
                netDownKBps: 0,
                netUpKBps: 0,
                diskReadBytes: 0,
                diskWriteBytes: 15 * 1024 ** 2,
                ports: [8765, 53527],
                powerHistory: [
                    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                    0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 14.2, 12.1, 10.5, 8.2, 5.1, 2.4, 1.8, 3.2, 4.76,
                ],
                sparkline: [3, 5, 12, 18, 14, 9, 15, 22, 19, 11, 8, 14],
                children: [
                    {
                        pid: 1002,
                        ppid: 1001,
                        name: "claude :53527",
                        cmd: "claude --port 53527",
                        cpuPct: 0.4,
                        memBytes: 120 * 1024 ** 2,
                        powerW: 0.01,
                        powerDeltaW: -0.43,
                        threads: 8,
                        depth: 1,
                        ports: [53527],
                        sparkline: [1, 1, 1, 1],
                    },
                    { pid: 1003, ppid: 1001, name: "paper", cmd: "paper", cpuPct: 0, memBytes: 40 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 2, depth: 1, ports: [], sparkline: [0] },
                    { pid: 1004, ppid: 1001, name: "uv", cmd: "uv", cpuPct: 0, memBytes: 32 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 2, depth: 1, ports: [], sparkline: [0] },
                    { pid: 1005, ppid: 1004, name: "python blender-mcp", cmd: "python blender-mcp", cpuPct: 0, memBytes: 85 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 4, depth: 2, ports: [], sparkline: [0] },
                    { pid: 1006, ppid: 1001, name: "node app.ts", cmd: "node app.ts", cpuPct: 0, memBytes: 110 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 6, depth: 1, ports: [], sparkline: [0] },
                    { pid: 1007, ppid: 1001, name: "atlas", cmd: "atlas", cpuPct: 0, memBytes: 50 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 2, depth: 1, ports: [], sparkline: [0] },
                    { pid: 1008, ppid: 1001, name: "caffeinate", cmd: "caffeinate", cpuPct: 0, memBytes: 8 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 1, depth: 1, ports: [], sparkline: [0] },
                    { pid: 1009, ppid: 1001, name: "zsh", cmd: "zsh", cpuPct: 0, memBytes: 12 * 1024 ** 2, powerW: 0, powerDeltaW: 0, threads: 1, depth: 1, ports: [], sparkline: [0] },
                ],
            },
            {
                id: "codex-2001",
                name: "codex",
                project: "api-gateway",
                workspace: "cobalt-ridge",
                color: "#00d4ff",
                status: "waiting",
                rootPid: 2001,
                pids: [2001, 2002],
                processCount: 2,
                threads: 12,
                cpuPct: 4.2,
                peakCpuPct: 45,
                memBytes: 1.8 * 1024 ** 3,
                powerW: 0.42,
                powerDeltaW: -0.15,
                netDownKBps: 0,
                netUpKBps: 0,
                diskReadBytes: 0,
                diskWriteBytes: 0,
                ports: [],
                powerHistory: [0.2, 0.3, 0.5, 0.4, 0.42],
                sparkline: [2, 3, 4, 2, 4],
                children: [],
            },
        ],
        events: [
            { time: clock, kind: "warn", subject: "claude · pricing-site", detail: "103% CPU" },
            { time: clock, kind: "warn", subject: "claude · pricing-site", detail: "187% CPU" },
            { time: clock, kind: "port", subject: "Python http.server :8765", detail: "listens" },
            { time: clock, kind: "warn", subject: "claude · pricing-site", detail: "uses 3.4G" },
            { time: clock, kind: "info", subject: "watching 21 agents", detail: "" },
        ],
    };
}
