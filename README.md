<p align="center">
  <img src="assets/logo.png" alt="agentop logo" width="96" />
</p>

<h1 align="center">agentop</h1>

A real-time terminal monitor for local AI coding agents running on your Linux machine — built with [`@json-render/tui`](https://github.com/vercel-labs/json-render) and [`tui`](https://tui-sdk.dev).

![agentop preview](assets/preview.gif)

## Features

- **System Overview Strip**: Live `CPU`, `MEMORY`, `POWER`, `NETWORK`, and `DISK` metrics with braille sparklines.
- **Per-Agent Resource Breakdown**:
  - `CPU · BY AGENT` segmented bar across all cores with high-threshold (`85%`) zone.
  - `MEMORY · BY AGENT` segmented bar with per-agent allocation, system rest, cached memory, swap, and high-threshold (`90%`) zone.
- **Agent Process Tree**: Sortable by `POWER`, `CPU`, `MEMORY`, or `NAME`, showing each agent's child processes, ports, sparklines, and power delta.
- **Agent Detail & 60s Power Chart**: Live `CPU`, `PEAK`, `MEM`, `POWER`, `THREADS`, `NET`, `DISK`, listening ports, and a 60-second area chart for the selected agent.
- **Live Events Feed**: Tracks high-CPU spikes, memory usage, and newly opened listening ports.
- **Interactive Controls**: Filter agents, cycle sort modes, expand/collapse child process trees, and safely terminate an agent's process tree with a confirmation dialog.
- **Native Terminal Background**: Uses your terminal's default background color.

## Supported Local Agents

`agentop` automatically discovers local AI agent processes and their child subtrees (including processes launched via `node`, `bun`, `deno`, `python`, `npx`, `bunx`, `uv`, or `mise`):

- `claude` (Claude Code)
- `codex` (OpenAI Codex CLI)
- `opencode`
- `omp` (`oh-my-pi`)
- `pi` (`pi-coding-agent`)
- `agy` / `antigravity`
- `gemini`
- `devin`
- `fx`
- `amp`
- `aider`
- `cursor`
- `goose`
- `windsurf`
- `copilot`
- `kilo` / `kilocode`
- `cline` / `roo`
- `openhands` / `droid` / `kiro` / `crush` / `qwen` / `auggie` / `cody` / `plandex` / `trae`

## Requirements

- **Linux** (reads `/proc/stat`, `/proc/meminfo`, `/proc/net/dev`, `/proc/diskstats`, `ps`, `ss`, and `/sys/class/powercap` / `/sys/class/power_supply` when readable)
- **Node.js `>= 24`** (uses native TypeScript type stripping)

## Installation

```bash
git clone https://github.com/naitswe/agentop.git
cd agentop
npm install
```

Optionally link it globally so `agentop` is available anywhere:

```bash
npm link
```

## Usage

Run live monitoring on your machine:

```bash
npm start
# or if globally linked:
agentop
```

Preview with sample data:

```bash
npm run demo
# or:
agentop --demo
```

## Keybindings

| Key | Action |
| --- | --- |
| `↑` / `↓` or `j` / `k` | Select agent |
| `Enter` | Expand / collapse child process tree |
| `s` | Cycle sort (`POWER` → `CPU` → `MEMORY` → `NAME`) |
| `/` | Filter agents by name, project, or workspace |
| `x` | Stop selected agent's process tree (with confirmation) |
| `q` / `Esc` | Quit |

## Development

```bash
npm run typecheck
npm test
```

## License

MIT
