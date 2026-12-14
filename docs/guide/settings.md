# Settings

Open Settings with **Ctrl+,**, the `settings.section` tab, the gear button at the bottom of the sidebar, **Settings** in the account menu, or **+ → Settings** in the message box. Close it with **×**, **Escape**, or by clicking outside it.

Settings has six panes:

| Pane | What it holds | How it saves |
| --- | --- | --- |
| [General](#general) | Appearance, reactions, artifacts, spelling, microphone, GPU, helper bots | **Save** button |
| [Auto-review](#auto-review) | Rules for which actions ask you first | **Save** button |
| [Vault](#vault) | Named secrets, kept encrypted | Each secret saves on its own |
| [Connections](#connections) | MCP servers | Saves at once |
| [Usage](#usage) | Tokens used | Nothing to save |
| [Model & workspace](#model--workspace) | Provider, key, folder, permissions, system prompt | **Save** button |

The **General** and **Auto-review** panes share one **Save** and **Cancel**. Changes in either are kept while you switch between the two, and **Save** saves both. **Cancel** closes Settings without saving them.

Settings are stored in `~/.config/agent-desk/settings.json`.

## General

| Option | What it does | Default |
| --- | --- | --- |
| **Appearance** | **Follow system**, **Light** or **Dark**. Follow system switches when your desktop's theme changes. | Follow system |
| **Emoji reactions** | Bots react to your messages with one emoji, only when it fits. See [Chat and tools](chat-and-tools.md#emoji-reactions). | On |
| **Artifacts** | Bots put pages, documents, diagrams and code files in a side panel, with versions. They open sealed, with no network. See [Artifacts and the library](artifacts-and-library.md). | On |
| **Check spelling while typing** | Underlines misspelled words in the message box and fields. Applies as soon as you save. | On |
| **Microphone** | The microphone for voice input. **System default** or a specific device. If the chosen one is unplugged, the system default is used. | System default |
| **Use hardware acceleration** | Lets the graphics card draw the window. Turn it off if the window flickers or stays blank. Takes effect after a restart: after you save, Settings stays open with **Restart now**. | On |
| **Let the agent use helper bots** | Researcher, Coder and Reviewer work on subtasks. Their actions still ask for approval. See [Chat and tools](chat-and-tools.md#helper-bots). | On |

## Auto-review

Rules that decide which actions wait for your approval. **Always allow** skips the prompt for a match. **Ask first** always prompts, and wins over an allow rule. Rules only change prompts, never what is refused. See [Approvals and safety](approvals-and-safety.md#auto-review-rules) for how they combine.

| Column | Choices |
| --- | --- |
| Action | **Shell command** or **Write file** |
| Match | Shell command: one program, for example `npm`. Write file: a path inside the workspace, for example `docs/*` (a trailing `*` matches everything that starts with the text before it). |
| Decision | **Always allow** or **Ask first** |

- **Add rule** adds a row. **×** (**Remove rule**) removes one.
- Up to 50 rules. A match can be up to 200 characters.
- A shell command match is one program name, with no spaces or slashes. A row that breaks this shows why under it, and **Save** refuses until it is fixed. This applies to every **Save** in Settings, because they all save the rules too.
- With no rules, the pane says **No rules yet. Approval prompts work as usual.**

Default: no rules.

## Vault

A place to keep API keys and tokens instead of in chats or files.

- **Add a secret:** enter a **Name** (for example `GitHub token`) and the value, then choose **Save secret**.
- **Replace:** choose **Replace** next to a secret, enter the new value, and choose **Replace**.
- **Delete:** choose **Delete** and confirm. This cannot be undone.

Saved values are never shown again. The list shows only names, the date each was updated, and dots. A blank value field does not mean the secret is empty.

| Limit | Value |
| --- | --- |
| Secrets | 100 |
| Name | 60 characters, unique (upper and lower case count as the same) |
| Value | 4,000 characters |

Secrets are stored in `~/.config/agent-desk/vault.json`, encrypted. See [Privacy and security](privacy-and-security.md#how-keys-and-tokens-are-stored).

In this version, bots and tools cannot read Vault secrets. The Vault is storage for you. Model keys go in **Model & workspace**, and connection tokens go in **Connections**.

## Connections

Connect apps and tools through MCP servers. Every change saves at once, and every tool call asks you first.

This pane has its own page: [Connections](connections.md).

## Usage

Tokens used by bots and their helpers. A *token* here is the unit providers count text in, roughly a short word or part of a word. Input tokens are what ghebot sent; output tokens are what the model wrote.

| Section | What it shows |
| --- | --- |
| **Input tokens**, **Output tokens** | Totals across all bots. |
| **Helper bots** | Totals for the Researcher, Coder and Reviewer. |
| **Bots** | Totals per bot, largest first, up to 20 bots. A bot's total includes its helpers. |

Counts come from the model provider's reply. Providers that don't report counts show as **not reported**. Figures cover the chats saved on this computer, so deleting a bot removes its counts.

## Model & workspace

This pane has its own **Save** and **Cancel**. **Save** closes Settings.

| Option | What it does | Default |
| --- | --- | --- |
| **Provider** | The model provider. Picking one fills **Base URL** and **Model**. See [Providers](providers.md). | NVIDIA NIM |
| **Base URL** | Where model requests go. | `https://integrate.api.nvidia.com/v1` |
| **Model** | The model name. | `nvidia/nemotron-3-ultra-550b-a55b` |
| **Transcription model (voice input, OpenAI-compatible servers)** | The speech-to-text model for voice input. Blank means `whisper-1`. | Blank |
| **API key** | The key for the selected provider. Shows **(saved; leave blank to keep)** when one is stored. Leave blank to keep it. If your system has no keyring, a **No system keyring found** warning appears under this field: keys are then stored only base64-encoded. See [Privacy and security](privacy-and-security.md#how-keys-and-tokens-are-stored). | None |
| **Workspace folder** | The only folder bots may read, write and run commands in. Type a path or choose **Choose…**. | Your home folder |
| **Permission mode** | **Ask before every file write and command**, **Auto-approve file writes in the workspace; ask for commands**, or **Read-only: never write files or run commands**. See [Approvals and safety](approvals-and-safety.md#permission-modes). | Ask before every file write and command |
| **Extra denied commands** | One per line: a program like `docker`, or a phrase like `push --force`. Added to the built-in denylist. | Empty |
| **System prompt** | Standing instructions sent to the model at the start of every turn, for every bot. | See below |

The default system prompt is:

> You are a careful desktop assistant. Use the tools when they help. Explain what you are about to do before running a command or writing a file.

The pane lists what is always blocked: the programs sudo, su, doas, pkexec, mkfs, fdisk, parted, shutdown, reboot, poweroff, halt and init, and the patterns described in [Approvals and safety](approvals-and-safety.md#the-command-denylist).

You can also change the workspace folder from the message box: **+ → Change workspace folder**. That saves at once.

## Settings outside the Settings window

| Where | What |
| --- | --- |
| Click the bot's name at the top of the chat | Bot name, job, answering style, remembered facts, avatar. See [Bots](bots.md#name-avatar-and-identity). |
| Account menu → **Edit profile** | Your display name and avatar. |
| Sidebar | Pinning, sections, collapsed sections. |
| Library | Grid or list layout. |
