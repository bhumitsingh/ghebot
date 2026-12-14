# Grok Bot feature map

Source: the Grok Bot docs under https://docs.grok.com/grok-bot/ (26 pages read on the day of writing; the docs can change).
Status for ghebot: **Done**, **Partial** (some of it works), **Planned**, **Out of scope** (needs Grok's cloud, plans or accounts, so no local equivalent), **Unknown** (not checked in code).

Grok Bot's model is one persistent cloud computer with many Bots. ghebot runs on the user's machine, so anything about cloud computers, sign-in plans or X is out of scope unless a local version makes sense.

## Bots and chat

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Bot list in sidebar | Yes | Done | One chat per bot. |
| Create a bot | + or Cmd/Ctrl+N, with a name, avatar shape and colour | Partial | Creates "New bot"; name is set in the customise panel. No create dialog yet. |
| Rename | Right-click, or double-click the name | Done | Double-click the name in the sidebar, or use the customise panel. |
| Avatar | Generated or uploaded picture | Partial | Preset bot faces and colours only; no upload. |
| Label under the name | Yes | Planned | Maps to the identity "job" line. |
| Pin bots | Pinned bots stay at top | Done | Pin button on the row. |
| Sections (group bots) | Yes | Done | Collapsible and renamable. Move bots by right-click menu or drag and drop. Deleting a section keeps its bots. |
| Hide from sidebar | Keeps history and routines | Planned | |
| Duplicate a bot | iPhone only | Planned | Copy identity and avatar, not the chat. |
| Share a bot as a template | Public link | Out of scope | No hosting. Could export a JSON file later. |
| Delete a bot | Erases everything, not undoable | Done | Confirms first. |
| Search bots | Not stated | Done | Searches name and last message. |
| Primary bot that checks in | Yes | Planned | Needs routines. |
| Message a bot, streaming | Yes | Done | |
| Reply, react, send mid-task | Yes | Partial | Stop button; no reactions. |
| @-mention another bot | Yes | Planned | Maps to delegation. |
| Group chats (2 to 6 bots) | Yes | Planned | |
| Voice dictation | Cmd/Ctrl+D | Done | Uses the transcription model. |
| Voice chat (spoken replies) | Yes | Planned | |
| Paste images and links, attach files | Yes | Unknown | Not checked. |
| Keyboard shortcuts | Full list | Partial | Ctrl+, settings, Ctrl+Shift+, customise. |
| Error cards and retry | Not stated | Done | |
| Use cases (starter prompts) | 14 use cases and 3 bot teams | Done | `src/shared/useCases.ts`. Shown on an empty bot; sets name and job, fills the composer. Team examples only fill the prompt; they don't create scheduled routines yet. |
| Undo for identity edits | Not stated | Done | |

## Identity and memory

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Bot job, style, notes | Given in chat, remembered | Done | Shared by `identity.ts`; the agent edits it with `update_identity`. |
| Per-bot memory | Yes | Partial | Identity notes only; no work log. |
| Shared facts (name, time zone) | Yes | Planned | |
| View, correct, forget memory | In chat | Partial | Ask in chat; no screen. |
| Import memory from another assistant | Settings → General → Import | Planned | |

## Tools, approvals and safety

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Read, write, command tools | Cloud computer | Done | Local: files and commands in the workspace. |
| Approvals: allow once, always, deny | Yes | Done | "Allow for this chat" is the session option. |
| Approval expiry for background work | About 30 minutes | Planned | |
| Auto-review rules (allow or ask) | 20 + 20 rules | Done | Ask beats allow; denylist still wins. |
| Permission modes | Not stated | Done | Read-only, ask, auto-edit. |
| Hardware security key toggle | Not on Linux | Out of scope | |
| Live view and takeover of the computer | Yes | Out of scope | No cloud computer. |
| Shared computer across bots | Yes | Out of scope | |
| Local execution policy (ask, always, never) | Yes | Partial | Covered by permission modes. |
| Helper bots (delegation) | Bot handoffs | Done | Researcher, Coder and Reviewer. |
| Bot teams and handoffs between bots | Yes | Partial | Helpers only; no routine-driven teams. |

## Secrets and sign-in

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Vault (logins, cards, contacts) | Yes | Partial | Encrypted store with a list and reveal. No cards or contacts. |
| Bots use vault values | Login order: Vault, 1Password, Secure Form | Planned | Design needed so values never reach the model. |
| Secure form fill | Yes | Planned | |
| CSV import of logins | Yes | Planned | |
| Payments with saved cards | Yes | Out of scope | Not in scope for a local agent. |

## Files, pages and results

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Image and video generation | Yes | Out of scope | Depends on providers that offer it. |
| Library of pages, files, links | Per bot | Planned | |
| Shared /workspace folder | Yes | Partial | Workspace folder setting. |
| Pages (rich output, live data, buttons) | Yes | Planned | |
| Page comments and sharing | Yes | Out of scope | Needs hosting. |
| PDF export of a page | Yes | Planned | |

## Skills, routines and automation

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Skills (saved instructions) | Yes | Planned | |
| Teach a task by demonstration | Browser recording | Out of scope | |
| Routines on a schedule | Yes | Planned | Needs a scheduler that runs while the app is open. |
| Event-triggered routines | Slack, GitHub, Gmail and more | Out of scope | Needs hosted webhooks. |
| Routine run history | Yes | Planned | |
| Initiative: suggested routines | Yes | Planned | |

## Apps, connectors and protocols

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Connect apps (Drive, Calendar, Gmail, Slack, Notion) | Catalog | Partial | Any app with an MCP server can be added by hand. No catalog or one-click sign-in. |
| Custom tools | MCP and API | Done | Settings → Connections. Each server's tools ask before every call; read-only mode refuses them. |
| MCP transports (HTTP, SSE, stdio) | Yes | Partial | stdio and streamable HTTP (JSON or SSE replies). Not the legacy HTTP+SSE transport. |
| MCP OAuth 2.1 | Yes | Planned | A static bearer token works today, stored encrypted. |
| Interactive MCP apps (ui://) | Yes | Out of scope | |
| Deep links (grokbot://) | Yes | Out of scope | |
| X search and X tagging | Yes | Out of scope | |

## Providers and models

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| Model choice | Grok picks per task; no picker | Done | Users pick a provider and model. |
| NVIDIA NIM | No | Done | |
| Anthropic | No | Done | |
| OpenAI-compatible server | No | Done | |
| Google Gemini, Groq, OpenRouter, Mistral, DeepSeek, xAI | No | Done | OpenAI-compatible endpoints. Default models not verified live. |
| Ollama (local, no key) | No | Done | |
| One key per provider | Not stated | Done | Switching providers keeps each key. |
| Usage tracking (tokens) | Weekly usage | Done | Per chat and per helper bot. |
| Usage limits and billing | Yes | Out of scope | |

## Settings and app

| Feature | Grok Bot | ghebot | Notes |
|---|---|---|---|
| General: appearance, spellcheck, GPU | Yes | Done | |
| Auto-review pane | Yes | Done | |
| Vault pane | Yes | Done | |
| Usage pane | Yes | Done | |
| Model and workspace | Computer pane | Done | |
| Language | Many languages | Planned | |
| Notifications per bot | Yes | Planned | |
| Automatic updates | Yes | Planned | |
| Time zone | Yes | Planned | |
| Mobile apps | iOS and Android | Out of scope | |
| Microsoft Teams, Slack, meetings | Yes | Out of scope | |
| Team bots and roles | Yes | Out of scope | |
| Enterprise controls | Yes | Out of scope | |
| Account deletion | Yes | Out of scope | No account. |
