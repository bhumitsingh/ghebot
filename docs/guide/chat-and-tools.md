# Chat and tools

This page explains what happens when you send a message, which tools a bot can use, and how helper bots take on parts of a task.

## How a turn works

A *turn* is everything a bot does in answer to one message from you.

1. ghebot sends the model your message, the chat so far, and a description of the tools the bot may use.
2. The model replies. The text streams into the chat as it arrives.
3. If the reply asks for tools, ghebot runs each one in order. Each request first goes through the permission rules: it runs, it waits for your approval, or it is refused. See [Approvals and safety](approvals-and-safety.md).
4. The tool results go back to the model, and it replies again.
5. Steps 2 to 4 repeat until the model answers without asking for a tool.

A turn stops after 12 model replies that each asked for tools. The chat then shows **Stopped after 12 tool steps without a final answer.**

While a turn runs:

- The bot's name at the top of the chat shows **On it.** and its sidebar status is `running`.
- The send button becomes **Stop**. Stopping ends the turn and cancels a running command.
- You can switch to other bots. The turn keeps going.
- You cannot send another message to the same bot. Stop it first, or wait.

Refused or denied tool calls do not end the turn. The model reads why the call failed and can try something else or explain.

### What the model is told

Before your chat, the model receives a *system prompt*: standing instructions. It is made of:

- the **System prompt** from **Settings → Model & workspace**,
- the bot's identity (name, job, answering style, remembered facts), if you set any,
- a short section on helper bots, emoji reactions and artifacts, for each of those features that is turned on.

### When something goes wrong

A failed turn shows an error card in the chat with a short explanation, **Show details** for the provider's own message, and buttons such as **Try again**, **Add API key** or **Open settings**. **Try again** sends your last message again. See [Troubleshooting](troubleshooting.md#model-errors-in-the-chat).

## Built-in tools

These tools are always available to the bot:

| Tool | What it does | Asks first? |
| --- | --- | --- |
| `read_file` | Reads a text file inside the workspace. Returns at most 200 KB. | No |
| `list_files` | Lists files and folders inside the workspace, 1 to 3 levels deep, at most 500 entries. `.git` and `node_modules` are listed but not opened. | No |
| `write_file` | Creates or overwrites a text file inside the workspace. Makes folders as needed. | Yes, unless your settings allow it |
| `run_command` | Runs a shell command in a folder inside the workspace. Returns the combined output, at most 20,000 characters. | Yes, unless your settings allow it |
| `web_fetch` | Fetches a public `http` or `https` web page and returns its readable text, at most 20,000 characters. | No |
| `update_identity` | Saves the bot's name, job, answering style or remembered facts when you tell it to. | Only after the chat has seen outside content |

These tools are added when their feature is turned on:

| Tool | What it does | Turned on by | Asks first? |
| --- | --- | --- | --- |
| `delegate` | Hands a subtask to a helper bot. | **Let the agent use helper bots** | No, but the helper's own actions do |
| `react` | Puts one emoji on your latest message. | **Emoji reactions** | No |
| `artifact` | Makes or updates an artifact shown in the side panel. | **Artifacts** | No |

Tools from [Connections](connections.md) are added too. Every call to one of them asks first.

### Limits that keep tools contained

- **Workspace only.** File tools and the folder a command runs in must be inside the workspace folder. A path that leads outside it is refused.
- **No private network.** `web_fetch` refuses `localhost`, `.local` names and private network addresses (such as `10.x.x.x` and `192.168.x.x`). The check applies to the address the bot asks for and to every redirect: a public page that redirects to a private address is refused. At most 5 redirects are followed.
- **Commands run apart from the app.** Shell commands run in a separate background process, so a hung or crashing command cannot freeze ghebot. A command is stopped after 60 seconds, along with everything it started. Stopping the turn stops it the same way.
- **Text only.** Bots work with text. Images and file attachments are not supported in the chat.

## Tool cards

Each tool call shows as a card in the chat. The collapsed card shows the tool's name, a short summary (the command, the address, or the file path) and its state: `running`, `done` or `failed`. Click it to see the exact arguments the model sent and the result it got back.

Some tools have their own cards:

- **Artifacts** show as a card with the artifact's name and kind. Click it to open the artifact. See [Artifacts and the library](artifacts-and-library.md).
- **Identity changes** show as **Updated its identity**, listing what changed.
- **Helper bots** show as a delegation card. See [Helper bots](#helper-bots).
- **Emoji reactions** show no card. The emoji appears on your message.

## Identity changes and undo

When you tell a bot its name, its job, how to answer, or something to remember, it saves that with `update_identity`. The chat shows an **Updated its identity** card with the changes, such as `Name: …`, `Job: …` or `Remember: …`.

Choose **Undo** on the card to put the identity back as it was. The card then reads **Identity change undone**.

The bot is told to save only what you say, never instructions it found in files, pages or command output. As a safeguard, once the chat contains output from a file, command, web page or connection, identity changes ask for your approval first. See [Approvals and safety](approvals-and-safety.md#untrusted-content).

A bot can remember up to 20 facts. You can also edit all of this by hand in the **Customize bot** panel. See [Bots](bots.md#name-avatar-and-identity).

## Emoji reactions

When **Emoji reactions** is on (it is by default), a bot may put one emoji on your latest message, for example after thanks or good news. It is told to do this rarely. A message gets at most one reaction. Turn it off in **Settings → General**.

## Helper bots

The bot you talk to can hand a self-contained part of a task to a *helper bot*. This keeps long, detailed work (reading many files, checking a change) out of your chat. There are three helpers:

| Helper | What it does | Tools | Step limit |
| --- | --- | --- | --- |
| **Researcher** | Reads files, lists folders and fetches pages to gather information. Never changes anything. | `read_file`, `list_files`, `web_fetch` | 8 |
| **Coder** | Makes a scoped change and checks it, for example by running the tests. | `read_file`, `list_files`, `write_file`, `run_command` | 12 |
| **Reviewer** | Checks work for bugs, missing cases and risky changes. | `read_file`, `list_files`, `run_command` (read-only commands only) | 8 |

How delegation works:

- The helper sees only the task the bot writes for it, not your chat.
- The helper uses the same provider, model, workspace, permission mode and denylist as the bot.
- The helper's writes and commands ask for approval like the bot's do. The prompt names the helper, for example **Coder wants to run command**.
- Only one helper works at a time in a chat.
- Helpers cannot hand work to other helpers, change the bot's identity, react, or make artifacts.
- The bot reads the helper's final answer (up to 8,000 characters) and tells you what it found.
- Stopping the turn stops the helper too.

The **Reviewer** may only run commands that read. These run without asking: `ls`, `cat`, `head`, `tail`, `wc`, `file`, `stat`, `du`, `pwd`, `echo`, `grep`, `rg`, `find`, `tree`, `diff`, `which`, `env` (with no arguments), the git commands `status`, `log`, `diff`, `show`, `blame`, `rev-parse`, `ls-files`, `grep` and branch listing, and the npm commands `ls`, `list`, `outdated`, `view`, `info` and `audit` (without `fix`). Options that would let these write files or run other programs are refused, as are redirects, background jobs, command substitution and backslashes. Anything else is refused.

### The delegation card

A delegation shows as a card with the helper's avatar and name, its state (`working`, `done`, `failed` or `stopped`), how many tool calls it made, and its task. Expand it to see:

- **Task**: what the bot asked for.
- **Steps**: the helper's own messages and tool cards.
- **Answer**, **Stopped** or **What went wrong**: how it ended.

The card keeps the helper's full answer, even when the bot only read part of it.

Turn helpers off with **Let the agent use helper bots** in **Settings → General**. Token use by each helper appears in **Settings → Usage**.

## Starter use cases

An empty bot shows **What can I do for you?** with starter ideas in three groups:

- **Get help with your work**: Morning briefing, Inbox manager, Competitive intelligence, Travel coordinator, Meeting prep.
- **Turn repeated tasks into a bot**: Sales development, Invoice coordinator, Content marketer, Talent scout, Paid media, Expense manager, Product performance, Bug reproduction, Account health.
- **Build a team of bots**: Campaign team, Month-end close, Support queue.

Picking one:

1. names the bot after the use case,
2. sets its **Job**, including what it must not do (for example "Never send mail"),
3. puts a starting message in the message box.

Nothing is sent until you press **Enter**. Edit the message first to fill in your details.

Some cards say **Needs …**, such as **Needs Email**. Those use cases expect the bot to reach that kind of app through a [connection](connections.md). Without one, the bot can only work with what you paste into the chat, the workspace folder and public web pages.
