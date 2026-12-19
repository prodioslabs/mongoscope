# MongoScope

[![Release](https://img.shields.io/github/v/release/prodioslabs/mongoscope)](https://github.com/prodioslabs/mongoscope/releases)
[![License](https://img.shields.io/github/license/prodioslabs/mongoscope)](./LICENSE)
[![Docs](https://img.shields.io/badge/docs-mongoscope.prodioslabs.in-informational)](https://mongoscope.prodioslabs.in/docs)

**See which MongoDB queries are killing your latency, without leaving the terminal.**

```bash
curl -fsSL https://raw.githubusercontent.com/prodioslabs/mongoscope/main/install.sh | bash
```

![MongoScope on a sample mongod log: Slow Queries patterns, query detail, Logs tab, theme switch, and command palette](.github/assets/mongoscope-demo.gif)

MongoScope groups slow queries in a `mongod` log by shape, ranks them by count, latency, and plan, and shows live ops, replica lag, indexes, and log tails in one keyboard-driven TUI. Linux and macOS install with the script above; Windows uses the release `.zip` ([Install](#install)).

[Documentation](https://mongoscope.prodioslabs.in/docs) · [Releases](https://github.com/prodioslabs/mongoscope/releases) · [Contributing](./CONTRIBUTING.md)

## Try it on a sample log

No MongoDB log handy? Download the synthetic sample (one hour of fake `shop` and `analytics` traffic) and open it:

```bash
curl -fsSLO https://raw.githubusercontent.com/prodioslabs/mongoscope/main/examples/mongod.log.sample
mongoscope --log-path mongod.log.sample
```

Press `Enter` on a pattern for the query detail, `5` for Logs, `q` to quit.

## Why MongoScope

| You have                                  | MongoScope gives you                                                                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| A `mongod.log` from an incident           | Slow queries grouped by shape, with count, avg ms, examined/returned, plan, trend, and History (early vs late, plan changes, logged index events) |
| A shell on the database host and no GUI   | A single binary with no runtime to install; runs in any terminal, including over SSH                                                              |
| Self-hosted MongoDB without Atlas tooling | Log and `system.profile` analysis that needs only file access or a connection string                                                              |
| A live incident                           | `currentOp` with COLLSCAN highlights and kill-op, replica lag and elections, index build progress                                                 |

## What you get

| Area         | What it shows                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Slow Queries | Aggregated patterns from logs or live `system.profile`; History compare on static logs; export JSON/CSV/Markdown |
| Live Ops     | `currentOp`, COLLSCAN highlights, kill-op, collection `top`, host CPU/mem + mongod CPU/RSS (FTDC)                |
| Replication  | Topology, oplog window, lag sparkline, heartbeats, elections                                                     |
| Indexes      | Inventory, build %, `$indexStats`, jump from a slow query                                                        |
| Logs         | File tail or rolling `getLog` buffer from a live connection                                                      |

Connections land in your OS keychain (`Bun.secrets`) when available, otherwise plaintext under `secrets` in `~/.config/mongoscope/config.json`. Themes (gruvbox, catppuccin, nord, …) persist in that same config directory.

## Quick start

1. Run `mongoscope` in a real interactive terminal (do not pipe stdout).
2. On the Welcome screen, pick a log from a detected platform folder (Linux packages: `/var/log/mongodb`; macOS Homebrew when present: `$(brew --prefix)/var/log/mongodb`, and `/var/log/mongodb` when that directory exists) or from `--log-dir` (default: current directory). Welcome lists matching files in those folders only — it does not search subfolders. A name matches when it ends in `.log` or starts with `mongod.log` or `mongos.log`, including rotated names such as `mongod.log.1` and `mongod.log.1.gz`. Gzip files are decompressed on read to a temporary file (128 MiB decompressed limit). bzip2, zstd, and xz are listed when the name matches, but they are not decompressed.
3. Press `Enter`. MongoScope parses the last 100k lines and opens the dashboard on **Slow Queries**.

For live tabs, press `2` (Live Ops) and fill in the inline add form, use `Ctrl+K` → Manage connections, or start with `mongoscope --uri mongodb://localhost:27017` for a session-only connect. See [Connections](https://mongoscope.prodioslabs.in/docs/connections).

If a listed log directory is root-owned (common for Linux `/var/log/mongodb`), Welcome offers **retry with sudo** (`r`): short-lived `sudo -- ls` for listing, then `sudo -- head` plus `sudo -- tail` for plain logs or `sudo -- cat` for gzip logs. The app itself never runs as root. See [Permissions and elevated access](https://mongoscope.prodioslabs.in/docs/getting-started#permissions-and-elevated-access).

| Key                       | Action                                                                     |
| ------------------------- | -------------------------------------------------------------------------- |
| `1`–`5` / Tab / Shift+Tab | Switch tabs                                                                |
| `c`                       | Connections (Live Ops / Replication / Indexes)                             |
| `l`                       | Toggle Static ↔ Live (Slow Queries / Logs)                                 |
| `b`                       | Static time range — absolute / now- / end- / presets (Slow Queries / Logs) |
| `x`                       | Export Slow Queries patterns (JSON/CSV/Markdown)                           |
| `s`                       | Slow Queries: log tail size / live sample window                           |
| `?`                       | Help                                                                       |
| `Ctrl+K`                  | Command palette                                                            |
| `m` / `t`                 | Light-dark / cycle theme                                                   |
| `q`                       | Quit                                                                       |

Full reference: [Keyboard shortcuts](https://mongoscope.prodioslabs.in/docs/shortcuts).

## Install

| Method              | Command / notes                                                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| curl (Linux, macOS) | `curl -fsSL https://raw.githubusercontent.com/prodioslabs/mongoscope/main/install.sh \| bash`                                                                                            |
| Pin a version       | `MONGOSCOPE_VERSION=v0.3.0 curl -fsSL … \| bash`                                                                                                                                         |
| Custom prefix       | `MONGOSCOPE_PREFIX=$HOME/.local curl -fsSL … \| bash`                                                                                                                                    |
| Windows x86_64      | Download the `.zip` from [Releases](https://github.com/prodioslabs/mongoscope/releases), then follow the [PowerShell steps](https://mongoscope.prodioslabs.in/docs/installation#windows) |
| Manual archive      | Linux / macOS `.tar.gz` and `checksums.txt` on [Releases](https://github.com/prodioslabs/mongoscope/releases)                                                                            |

The installer downloads the matching archive from GitHub Releases, verifies `checksums.txt`, installs to `/usr/local/bin` (Linux) or `~/.local/bin` (macOS), and runs `mongoscope --version`. Update by re-running it. Details: [Installation](https://mongoscope.prodioslabs.in/docs/installation).

## CLI flags

```bash
mongoscope --help
```

| Flag                                                        | Status                                                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `-h`, `--help` / `-v`, `--version`                          | Print and exit immediately (`package.json` in dev; `MONGOSCOPE_EMBEDDED_VERSION` in release binaries)                                  |
| `--log-dir`                                                 | Extra directory listed on Welcome alongside platform log folders (default: current directory; not searched recursively)                |
| `--log-path`                                                | Parse this MongoDB log file on startup and skip Welcome (must be an existing file; gzip is decompressed to a temp file, 128 MiB limit) |
| `--uri`                                                     | Ephemeral live connect for this session (not saved to keychain)                                                                        |
| `--host`, `--port`, `--username`, `--password`, `--auth-db` | Build a URI and ephemeral-connect (do not combine with `--uri`; default port 27017)                                                    |

## Contributing

Bug reports, fixes, and docs edits are welcome. Start with [CONTRIBUTING.md](./CONTRIBUTING.md) for setup, checks, and the release process, or pick an issue labeled [`good first issue`](https://github.com/prodioslabs/mongoscope/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22).

```bash
git clone https://github.com/prodioslabs/mongoscope.git
cd mongoscope
bun install
bun start --log-path examples/mongod.log.sample
```

Report security issues privately — see [SECURITY.md](./SECURITY.md). Participation follows the [Code of conduct](./CODE_OF_CONDUCT.md).

Built with [Bun](https://bun.sh) and [OpenTUI](https://github.com/anomalyco/opentui).

## License

MIT License — see [LICENSE](./LICENSE) for details.
