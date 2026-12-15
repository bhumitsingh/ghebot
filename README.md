# ghebot

Bots that work on your computer. You build a crew of bots; each one has its own chat, talks to the AI model you choose, and can read and write files, run commands, fetch pages, use MCP connections, and make pages, documents and diagrams. Anything that changes your computer asks you first.

**Website:** [tracklore.online](https://tracklore.online) · **Docs:** [tracklore.online/docs](https://tracklore.online/docs/) · **Download:** [latest release](https://github.com/bhumitsingh/ghebot/releases/latest)

## Install (Linux)

Download from the [latest release](https://github.com/bhumitsingh/ghebot/releases/latest):

- **AppImage:** `chmod +x ghebot-*.AppImage`, then run it. It needs `libfuse2`; without it, start it with `--appimage-extract-and-run`.
- **.deb:** `sudo apt install ./ghebot_*_amd64.deb`

## Install (Windows)

Download `ghebot-Setup-*.exe` from the [latest release](https://github.com/bhumitsingh/ghebot/releases/latest) and run it. There is also a zip: unzip it anywhere and run `ghebot.exe`. The builds are not code-signed yet, so Windows SmartScreen may warn you; choose **More info → Run anyway**.

Then create an account (it stays on your computer), add a model provider key, and make your first bot. See [Getting started](docs/guide/getting-started.md).

## What it does

- **Bots and the hive:** one chat per bot, with a name, avatar and job; sections, pins, live status, and a honeycomb view of the whole crew.
- **Tools with approval:** files in your workspace, shell commands, web pages and MCP connections. Three permission modes (ask first, auto-edit, read-only), a command denylist and Auto-review rules. Approvals show in the chat of the bot that asked.
- **Artifacts and the library:** bots make pages, documents, SVG images, Mermaid diagrams and code files, with versions. They open in a sealed viewer with no network access, and every artifact from every bot is in the library.
- **Providers:** NVIDIA NIM, Anthropic, OpenAI-compatible servers and other presets. Keys are encrypted with your system keychain.
- **Helper bots:** a lead bot can hand subtasks to a Researcher, Coder and Reviewer.
- **Voice input**, emoji reactions, and a console look in dark and light.

The full guide is in [docs/guide](docs/guide/README.md).

## Build from source

Needs Node 24 or newer.

```bash
npm install
npm run dev          # the app, with hot reload
npm run typecheck
npm test
npm run dist:linux   # AppImage and .deb in dist/
npm run dist:win     # Windows installer and zip (installer needs Windows or Wine)
npm run dist:win:zip # Windows zip only, builds on Linux without Wine
```

See [Developers](docs/guide/developers.md) for the project layout, the IPC surface, and how to add tools and providers.

## Licence

ghebot is proprietary software. The source is published so you can read and review it; see [EULA.md](EULA.md) for what you may do with it.
