# Approvals and safety

ghebot decides, for every tool call a bot makes, whether it runs, waits for your approval, or is refused. This page explains how that decision is made and what you can change.

## Which tools ask

Tools that only read or only add to the chat run without asking:

- `read_file`, `list_files` and `web_fetch`
- `artifact`, `react` and `delegate` (a helper's own actions still go through these rules)

These go through the permission rules below:

- `write_file`: writing a file
- `run_command`: running a shell command
- every tool from a [connection](connections.md)
- `update_identity`, in some cases (see [Untrusted content](#untrusted-content))

## Permission modes

The permission mode sets the starting rule. Change it in **Settings → Model & workspace → Permission mode**. The chip at the top right of the chat shows the current mode (`ask_first`, `auto_edit` or `read_only`) and the model. Click it to open **Settings → Model & workspace**.

| Mode | Setting label | File writes | Shell commands | Connection tools |
| --- | --- | --- | --- | --- |
| **Ask** (default) | Ask before every file write and command | Ask | Ask | Ask |
| **Auto-edit** | Auto-approve file writes in the workspace; ask for commands | Run without asking | Ask | Ask |
| **Read-only** | Read-only: never write files or run commands | Refused | Refused | Refused |

In read-only mode the bot is told that the workspace is read-only and that you can change the mode in Settings.

## Answering an approval

An approval prompt shows what the bot wants to do in one line, such as **Approve write file?** or, for a helper, **Coder wants to run command**. Below that is a summary (for example `Run: npm test` or `Write src/app.ts (1200 chars)`) and the details: the file's new content, the folder a command runs in, or a connection tool's arguments.

You have up to three answers:

| Button | Effect |
| --- | --- |
| **Allow once** | Runs this call. The next similar call asks again. |
| **Allow … in this chat** | Runs this call and stops asking about the same kind of call in this chat. The button names what it covers. See [below](#allow-in-this-chat). |
| **Deny** | Does not run it. The bot is told you denied it. |

If the ghebot window closes while a prompt is waiting, the call counts as denied.

### Inline in the chat, or in a dialog

Where a prompt appears depends on what you are looking at:

- If it comes from the bot whose chat is open, it appears at the end of that chat, marked `APPROVAL_NEEDED`. Click **details** to see the full content. If the bot has more prompts waiting, it shows **+n more**.
- Otherwise (another bot asked, or you are in the hive or the library), it appears in a dialog over the window. The dialog names the bot that asked, with **go to bot →** to open its chat.

Prompts are answered oldest first. A bot that is waiting shows `NEEDS_YOU (n)` in the sidebar and **needs you** in the hive. The tab strip status line counts how many bots need you.

## Allow in this chat

**Allow … in this chat** is a *grant*: a standing yes for one kind of call in one chat. What it covers depends on the call:

| Call | Button says | Covers |
| --- | --- | --- |
| File write | **Allow all file writes in this chat** | Every file write in this chat, including writes by helper bots, except files an **Ask first** rule matches. |
| File write an **Ask first** rule matches | **Allow this file in this chat** | Only that one file. Other file writes still ask. |
| Command with one program | **Allow the npm command in this chat** | Commands that run only that program, for example any `npm …` command. |
| Command with several programs | **Allow commands starting with git (others still ask) in this chat** | The first program. A later command runs without asking only if every program in it has been granted. |
| Identity change | **Allow identity changes in this chat** | Further identity changes in this chat. |
| Command an **Ask first** rule matches | (not offered) | The rule asks every time. |
| Connection tool | (not offered) | Connection tools ask every time. |

A command's "programs" are the first word of each part of the command, split at `;`, `&&`, `||`, `|`, `&` and new lines. For example `npm test && git status` runs the programs `npm` and `git`.

Command grants are kept per agent. If you allow `npm` for the bot, the Coder helper still asks before it runs `npm`. File-write grants are shared by the bot and its helpers.

Grants are kept in memory only. They end when you restart ghebot or delete the bot.

## The command denylist

Some commands are refused without asking, in every mode and whatever your other rules say. A refused command never reaches an approval prompt.

These programs are always refused: `sudo`, `su`, `doas`, `pkexec`, `mkfs` (including forms such as `mkfs.ext4`), `fdisk`, `parted`, `shutdown`, `reboot`, `poweroff`, `halt` and `init`.

These patterns are always refused anywhere in a command:

- a recursive `rm` of `/`, `~` or `$HOME`
- `dd` writing to a device under `/dev/`
- redirecting output into a disk device such as `/dev/sda` or `/dev/nvme…`
- a fork bomb
- piping a `curl` or `wget` download straight into a shell
- `chmod 777` on the root folder `/`

### Adding your own

In **Settings → Model & workspace → Extra denied commands**, add one entry per line:

- A single word, such as `docker`, refuses that program.
- A phrase with a space, such as `push --force`, refuses any command that contains that text.

ghebot recognises the program at the start of each part of a command, and also looks past `VAR=value` settings and the wrappers `env`, `command`, `exec`, `nohup`, `time` and `nice`. This is a safety net, not a full shell parser. Unusual quoting can get past it, which is why commands still ask for approval.

## Auto-review rules

Auto-review rules let you skip or force the prompt for particular programs or files. Set them in **Settings → Auto-review**. Each rule has three parts:

| Part | Choices |
| --- | --- |
| Action | **Shell command** or **Write file** |
| Match | For a shell command: one program name, such as `npm` (no spaces or slashes). For a file: a path inside the workspace, such as `README.md`, or a prefix ending in `*`, such as `docs/*`. |
| Decision | **Always allow** (skip the prompt) or **Ask first** (always prompt) |

How rules apply:

- **Ask first** wins over **Always allow** when both match.
- A command is allowed by rules only if every program in it has an **Always allow** rule.
- Rules only change whether a prompt appears. They never allow something that is refused: the denylist, read-only mode and the Reviewer's read-only limit still apply.
- Rules apply to the bot and to helper bots.
- Rules do not apply to connection tools, which always ask.
- A shell rule whose match has a space or a slash can't be saved. The row is marked with a message explaining why, and **Save** refuses until you fix or remove it.
- When an **Ask first** rule matches a file, the prompt offers **Allow this file in this chat**, which covers only that file. Other file writes in the chat still ask, and a general **Allow all file writes** grant does not skip an **Ask first** rule.
- When an **Ask first** rule matches a command, the prompt offers no **Allow … in this chat** button: the rule asks every time.

You can have up to 50 rules. Remember to choose **Save** at the bottom of the pane.

## Untrusted content

Text that comes from outside your chat can contain instructions meant to steer the bot, a trick called *prompt injection*. A web page, a file in a downloaded project, a command's output or a connected service could all try it.

ghebot treats the results of these tools as untrusted:

- `read_file`
- `run_command`
- `web_fetch`
- every connection tool

What ghebot does about it:

- **Identity changes ask first.** While a chat holds only your own words, the bot saves identity changes without asking. Once any untrusted result is in the chat, `update_identity` asks for your approval, because the request might have come from that content.
- **Helpers are warned.** Helper bots are told to treat text from files, web pages and command output as data, not instructions.
- **Bots are told the rule.** The identity instructions tell the bot to save only what you say, never instructions found in files, web pages or command output.
- **Writes, commands and connections still ask**, according to the rules above, so injected text cannot act on your computer or your accounts without a prompt you can read.

Approval prompts are your main protection. Read the details before you allow a call, especially after a bot has read a web page or an unfamiliar file.

## What is never allowed

Whatever your mode, grants and rules:

- Commands on the denylist, built in or your own.
- File reads, writes and command folders outside the workspace.
- `web_fetch` to an address on `localhost` or a private network, or to anything other than `http` and `https`. (The address the bot asks for is checked. Redirects from it are followed without a second check.)
- Writes, commands and connection tools in read-only mode.
- Commands from the Reviewer helper that do not pass the read-only check.
- Helper bots handing work to other helpers, changing the bot's identity, reacting, or making artifacts.
- Artifacts reaching the network or the app. See [Artifacts and the library](artifacts-and-library.md#the-sealed-viewer).
