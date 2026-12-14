# Developers

This page is for people building ghebot from source or changing it. ghebot is an Electron app written in TypeScript, with a React interface, built with electron-vite.

## Building from source

You need Node.js 24 or newer and npm.

```bash
npm install          # install dependencies
npm run dev          # run the app with hot reload
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run build` | Builds production bundles into `out/`. |
| `npm start` | Runs the built app from `out/` (electron-vite preview). |
| `npm run typecheck` | Type-checks everything (`tsc -p tsconfig.json --noEmit`). `npx tsc --noEmit -p .` does the same. |
| `npm test` or `npx vitest run` | Runs the unit tests once. |
| `npm run dist:linux` | Builds, then packages the Linux AppImage and .deb into `dist/` with electron-builder. |
| `npm run server` | Runs the sign-in server on its own, outside the app. |

### Running the sign-in server on its own

`npm run server` starts the same server the app runs internally (`server/cli.ts`). Environment variables:

| Variable | Default |
| --- | --- |
| `HOST` | `127.0.0.1` |
| `PORT` | `8787` |
| `ACCOUNTS_DB` | `server/data/accounts.sqlite` in the current folder |

If this server holds port 8787 when the app starts, the app uses it instead of starting its own. Its accounts then come from `ACCOUNTS_DB`, not from the app's `~/.config/agent-desk/accounts.sqlite`. `server/data/` is ignored by git.

To point the app at any other server, set `GHEBOT_SERVER`, for example `GHEBOT_SERVER=http://127.0.0.1:9000 npm run dev`. The app then does not start its own.

The server's routes are `POST /signup`, `POST /signin`, `POST /signout` and `GET /me`, JSON in and out.

## Project layout

```
src/
  shared/      Types, constants and pure logic shared by every process. No Node or DOM APIs.
  main/        The Electron main process.
    index.ts       App start-up, IPC handlers, the turn entry point (sendMessage).
    agent.ts       The turn loop: stream, run tools under the policy, repeat (12 steps max).
    store.ts       Settings, conversations and sections, saved as JSON in userData.
    secrets.ts     Encryption with Electron safeStorage.
    vault.ts       The Vault store.
    auth.ts        The sign-in client and the stored session.
    signin-server.ts  Starts the sign-in server inside the app.
    usage.ts       Token totals for the Usage pane.
    exec-host.ts, exec-worker.ts  The utility process that runs shell commands.
    tools/         Agent tools, and policy.ts, which decides run / ask / refuse.
    agents/        Helper bots: presets, the delegate tool, and the helper runner.
    providers/     Model backends behind one streaming interface.
    mcp/           The MCP client (stdio and HTTP) and the connection manager.
    artifacts/     The sealed artifact viewer: document.ts builds pages, viewer.ts serves them.
  preload/     index.ts: the only bridge to the renderer, exposed as window.agent.
  renderer/    The React interface. App.tsx holds the app state; components/ holds the views.
server/        The sign-in server: main.ts (HTTP), accounts.ts (SQLite, scrypt), cli.ts (npm run server).
test/          Vitest unit tests, and fixtures/.
resources/     The app icon.
build/         Packaging resources for electron-builder.
```

The renderer runs with `contextIsolation`, `sandbox` and no Node integration. It can only reach the main process through `window.agent`.

The app sets Electron's `userData` path to `~/.config/agent-desk` (in `src/main/index.ts`) so data saved under the earlier name stays readable.

## The IPC surface

The contract is the `AgentApi` interface in `src/shared/api.ts`. `src/preload/index.ts` implements each method with one IPC channel, and `src/main/index.ts` handles each channel. To add a call, change all three.

### Requests (renderer to main)

| Method | Channel | Purpose |
| --- | --- | --- |
| `listConversations()` | `conversations:list` | Bot summaries for the sidebar and hive. |
| `getConversation(id)` | `conversations:get` | One bot with its messages. |
| `createConversation()` | `conversations:create` | A new, empty bot. |
| `deleteConversation(id)` | `conversations:delete` | Deletes a bot, stops its turn and drops its grants. |
| `updateConversation(id, patch)` | `conversations:update` | Name, avatar, identity, pin, section or hive slot. |
| `listSections()` | `sections:list` | Sidebar sections. |
| `createSection(name)` | `sections:create` | Makes a section. |
| `renameSection(id, name)` | `sections:rename` | A blank name keeps the current one. |
| `deleteSection(id)` | `sections:delete` | Its bots move out of it. |
| `sendMessage(conversationId, text)` | `chat:send` | Starts a turn. Returns at once; progress arrives as events. |
| `stopGeneration(conversationId)` | `chat:stop` | Aborts the turn. |
| `respondToApproval(id, decision)` | `approval:respond` | `once`, `session` or `deny`. Anything else counts as deny. |
| `getSettings()` | `settings:get` | Settings without secrets (`hasApiKey`, `hasToken` flags). |
| `updateSettings(update)` | `settings:update` | Saves a partial update. |
| `saveConnections(list)` | `connections:save` | Replaces the connection list and restarts what changed. |
| `getConnectionStates()` | `connections:states` | Each connection's state. |
| `getProviderPresets()` | `providers:presets` | The preset list. |
| `testConnection(candidate)` | `providers:test` | Checks a key without saving it. |
| `transcribe(audio, mimeType)` | `voice:transcribe` | Speech to text through the provider. |
| `pickWorkspace()` | `workspace:pick` | Folder picker. |
| `listVault()` / `saveVaultEntry()` / `deleteVaultEntry()` | `vault:list` / `vault:save` / `vault:delete` | Vault names and dates only; values never come back. |
| `getUsage()` | `usage:get` | Token totals. |
| `getAuthState()` / `signIn()` / `signUp()` / `signOut()` | `auth:state` / `auth:signin` / `auth:signup` / `auth:signout` | Sign-in. The token never leaves main. |
| `listLibrary()` | `artifacts:library` | Every artifact from every bot. |
| `viewArtifact(input)` | `artifacts:view` | Renders a version and returns its sealed address. |
| `openArtifactWindow(input)` | `artifacts:window` | Opens a version in its own window. |
| `saveArtifact(input)` | `artifacts:save` | Save dialog, then writes the file. |
| `getAppInfo()` | `app:info` | Platform and OS user name. |
| `restartApp()` | `app:restart` | Relaunches the app. |
| `windowControl(action)` | `window:control` | Minimise, maximise or close. |

### Events (main to renderer)

| Subscribe with | Channel | Carries |
| --- | --- | --- |
| `onEvent(listener)` | `agent:event` | `AgentEvent` (`src/shared/types.ts`): `text`, `message`, `error`, `delegation-start`, `delegation-event`, `delegation-end`, `conversation`, `reaction`, `done`. |
| `onApprovalRequest(listener)` | `approval:request` | An `ApprovalRequest` waiting for `respondToApproval`. |
| `onVoiceToggle(listener)` | `voice:toggle` | The global voice shortcut fired. |

`chat:send` refuses when nobody is signed in, when the text is empty, or when that bot already has a turn running.

## How a turn runs

`sendMessage` in `src/main/index.ts` builds the turn: it loads settings, adds the bot's identity and feature prompts to the system prompt, and assembles the tool list from `ALL_TOOLS`, the running connections' tools, and the per-chat tools (`update_identity`, and `delegate`, `react` and `artifact` when their settings are on). It then calls `runTurn` in `src/main/agent.ts`.

`runLoop` streams from the provider, records the assistant message, and runs each tool call through `executeToolCall`. That function looks the tool up in the agent's own list, calls `decide()` from `src/main/tools/policy.ts`, asks for approval if needed, runs the tool, and turns any failure into an error result the model can read. Helpers reuse `runLoop` through `runBot` in `src/main/agents/run-bot.ts`.

## Adding a tool

A tool is an `AgentTool` (`src/main/tools/types.ts`):

| Member | Purpose |
| --- | --- |
| `spec` | `name`, `description` and JSON Schema `parameters`, sent to the model. |
| `requiresApproval` | `false` runs without the policy. `true` sends every call through `decide()`. |
| `describe(args, ctx)` | The `summary` and `detail` shown in the approval prompt. |
| `run(args, ctx)` | Does the work. Return a string, or a `ToolOutput` with `content`, and optionally `isError`, `undo` (a `ConversationPatch` for the Undo button) or `delegation`. Throw to report a failure. |

`ctx` gives you the `workspace`, an abort `signal`, `exec` for shell commands (runs in the utility process), and the `callId`.

Steps:

1. Write the tool in `src/main/tools/`. Resolve every path with `resolveInWorkspace()` from `paths.ts`, which rejects paths outside the workspace.
2. Register it:
   - a tool every chat gets: add it to `ALL_TOOLS` in `src/main/tools/index.ts`;
   - a tool bound to one chat or a setting: create it in `sendMessage` in `src/main/index.ts`.
3. Decide how the policy treats it, in `src/main/tools/policy.ts` and `src/main/agent.ts`:
   - With `requiresApproval: true` and no special case, `decide()` asks, and offers **Allow all `<tool>` calls in this chat**.
   - Add it to `MUTATING_TOOLS` if read-only mode should refuse it.
   - Add it to `UNTRUSTED_RESULT_TOOLS` in `agent.ts` if its result carries outside text (file contents, pages, command output).
4. Helpers: helpers get a tool only if it is in their `tools` list in `src/main/agents/presets.ts`. Add it to `LEAD_ONLY_TOOLS` in `run-bot.ts` if helpers must never have it.
5. If the tool needs its own card in the chat, add a case in `ChatView.tsx`. Otherwise it shows as a generic `ToolCard`.
6. Add tests in `test/`.

Connection tools are built in `src/main/mcp/manager.ts`. They are named `mcp_<connection>_<tool>`, and `isExternalTool()` in `src/shared/connections.ts` spots them by that prefix for the policy and the untrusted-content check.

## Adding a provider

Most OpenAI-compatible servers need no code: add a preset to `PROVIDER_PRESETS` in `src/shared/providers.ts` with its base URL, default model, `wire: 'openai'` and a `keyUrl`. Set `keyOptional` for servers that may need no key.

For a new wire format, implement `ModelProvider` from `src/main/providers/types.ts` (a `stream` method that yields `text`, `tool_call` and `usage` events, and optionally `transcribe`), then select it in `createProvider` in `src/main/providers/registry.ts`.

## Tests

Tests live in `test/` and run with Vitest (`npx vitest run`). There is one file per area:

| Area | Files |
| --- | --- |
| Agent loop and delegation | `agent.test.ts`, `delegation.test.ts` |
| Permission policy | `policy.test.ts`, `readonly.test.ts`, `approvals-route.test.ts` |
| Tools | `paths.test.ts`, `shell.test.ts`, `identity.test.ts`, `reactions.test.ts` |
| Artifacts | `artifacts.test.ts` |
| Providers and errors | `providers.test.ts`, `provider-presets.test.ts`, `errors.test.ts` |
| Connections (MCP) | `mcp.test.ts`, `connection-icons.test.ts`; `fixtures/echo-mcp-server.mjs` is a small MCP server used by the tests |
| Storage and settings | `store.test.ts`, `settings-features.test.ts`, `sections.test.ts`, `hub.test.ts`, `avatar.test.ts`, `preview.test.ts` |
| Sign-in | `auth-server.test.ts`, `auth-client.test.ts`, `signin-server.test.ts` |

`tsconfig.json` includes `src`, `test` and `server`, so `npm run typecheck` checks the tests too.
