# ghebot

A desktop AI agent built with Electron, React and TypeScript. It has a chat UI,
tools that act on your machine (with your approval), voice input, and a
provider layer that works with NVIDIA NIM, any OpenAI-compatible server, or Anthropic.

## Features

- **Chat** with streaming replies and saved conversations.
- **Tools:** `read_file`, `write_file`, `run_command`, `web_fetch`.
  - Reads and web fetches run without asking.
  - File access is limited to the workspace folder. Private network URLs are blocked.
  - Shell commands run in a separate utility process, so a hung or crashing command cannot freeze the app.
    Cancelling or the 60-second timeout stops the command and everything it started.
- **Permissions** (Settings, and the pill in the top bar):
  - *Ask* (default): every file write and command shows an approval dialog with
    **Allow once**, **Allow … in this chat**, or **Deny**. A chat grant covers all file writes,
    or one program such as `npm`; a command with several programs runs only if all are granted.
  - *Auto-edit*: file writes in the workspace run without asking; commands still ask.
  - *Read-only*: writes and commands are refused.
  - A denylist refuses some commands without asking: `sudo`, `su`, `mkfs`, shutdown and reboot,
    `rm -rf` of `/` or `~`, writes to disk devices, fork bombs, and piping a download into a shell.
    You can add programs or phrases in Settings.
  - Chat grants are kept in memory only, so a restart asks again.
- **Voice input:** click **Voice**, or press **Ctrl/Cmd+Shift+Space** to toggle
  recording. The clip is transcribed and added to the message box.
  Needs a provider with an OpenAI-compatible `/audio/transcriptions` endpoint and a transcription model set in Settings.
- **Providers:** NVIDIA NIM (default, `https://integrate.api.nvidia.com/v1`), OpenAI-compatible, Anthropic.
  Pick one in Settings and enter an API key. Keys are encrypted with the OS keychain when it is available.

## Run

```bash
npm install
npm run dev        # development, with hot reload
npm run build      # production bundles in out/
npm run typecheck
npm test
```

Then open **Settings**, choose a provider, paste your key, and pick a workspace folder.

## Layout

```
src/
  shared/      types and the IPC API contract (no Node or DOM APIs)
  main/        Electron main process
    providers/ model backends behind one streaming interface
    tools/     agent tools; policy.ts decides run / ask / refuse for each call
    agent.ts   the turn loop: stream, run tools, repeat (max 12 steps)
    exec-host.ts, exec-worker.ts   the utility process that runs shell commands
    store.ts   settings and conversation persistence
  preload/     the only bridge to the renderer (window.agent)
  renderer/    React UI
test/          unit tests for path safety, the permission policy, shell cancellation, provider wire formats, and the agent loop
```

## Adding a provider

Implement `ModelProvider` in `src/main/providers/types.ts` (a `stream` method
that yields text and tool-call events), then add it to `createProvider` and
`PROVIDER_PRESETS` in `registry.ts`. Most OpenAI-compatible servers need no
code: add a preset with its base URL.

## Known limits

- No web search tool yet; `web_fetch` needs a URL.
- Conversations are stored as one JSON file in the app's user-data folder.
- Only text is handled. Images and attachments are not supported.
