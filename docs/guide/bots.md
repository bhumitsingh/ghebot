# Bots

A bot is a named assistant with its own chat. Each bot has exactly one chat, so "bot" and "chat" mean the same thing in ghebot. Bots all use the same model provider, workspace folder and permission settings. What makes each one different is its name, avatar, job, answering style, the things it remembers, and its chat history.

## The sidebar

The sidebar on the left lists your bots in this order:

1. **Pinned**: bots you pinned.
2. Bots that are not in a section, most recently used first.
3. Your sections, each with its bots.

Click a bot to open its chat. You can also press **Enter** on a focused bot.

Each bot row shows the bot's avatar, its name and a status line. Hover over a row to see its **Pin bot** and **Delete bot** buttons.

### Status tags

The line under a bot's name tells you what it is doing:

| Status | Meaning |
| --- | --- |
| `NEEDS_YOU (n)` | The bot is waiting for you to answer *n* approval prompts. See [Approvals and safety](approvals-and-safety.md). |
| `running` | The bot is working on a reply. |
| `idle` | Nothing is happening. Hover over it to see the last message. |

Bots run independently. One bot can keep working while you read or chat with another.

### Search

Click the magnifier (**Search bots**) at the top of the sidebar and type. The list keeps the bots whose name or last message contains your text. Sections with no match are hidden while you search. Press **Escape** to clear the search.

### Renaming

Double-click a bot's name in the sidebar, type the new name and press **Enter**. Press **Escape** to cancel. Leave the name blank to go back to the automatic name.

A bot you have not named takes its name from the start of your first message (up to 60 characters). Until then it is called **New bot**.

### Pinning

Click the pin button on a bot row, or right-click the bot and choose **Pin to top**. Pinned bots appear under **Pinned** at the top of the list. Choose **Unpin** to undo.

### Deleting

Click the bin button on a bot row, or right-click the bot and choose **Delete bot**. ghebot asks you to confirm. Deleting a bot deletes its chat and its artifacts, and cannot be undone.

### Right-click menu

Right-click a bot, or press **Shift+F10** or the context-menu key while it is focused, for:

- **Rename bot**
- **Pin to top** or **Unpin**
- **Move to section**, followed by each of your sections
- **New section…**, which makes a section and moves the bot into it
- **Remove from section**, when the bot is in one
- **Delete bot**

## Sections

Sections are named groups in the sidebar.

- **Make a section:** click **New section** at the bottom of the list. Type its name and press **Enter**.
- **Move a bot into a section:** drag the bot onto the section, or use **Move to section** in the bot's right-click menu. Drag a bot onto the unsectioned part of the list to take it out of its section.
- **Collapse or expand:** click the section's name. ghebot remembers which sections are collapsed.
- **Rename:** double-click the section's name, or choose **Rename section** from its **⋯** menu or right-click menu.
- **Delete:** choose **Delete section** from its menu. The bots in it are kept and move out of the section.

You can have up to 30 sections. A section name can be up to 40 characters. An empty section shows **Drag bots here**.

A pinned bot shows under **Pinned**, even if it is filed in a section.

## Name, avatar and identity

Click the bot's name at the top of the chat to open the **Customize bot** panel. You can also press **Ctrl+Shift+,** (comma). Changes save as you make them.

| Field | What it does | Limit |
| --- | --- | --- |
| **Bot name** | The bot's name. Leave it blank to name it after your first message. | 60 characters |
| **Job** | What the bot is for. Shown above its name at the top of the chat, and given to the model. | 500 characters |
| **How it answers** | How the bot should reply, for example "Short answers." | 500 characters |
| **Remembers** | Facts the bot keeps in mind in this chat. Type one and press **Enter**. Click **×** to forget one. | 20 facts, 200 characters each |

You can also just tell the bot, for example "your job is…" or "remember that…". The bot saves it with its identity tool and shows an **Updated its identity** card with an **Undo** button. See [Chat and tools](chat-and-tools.md#identity-changes-and-undo).

The identity describes who the bot is. It never changes what the bot is allowed to do.

### Avatars

The same avatar editor appears in the **New bot** window and the **Customize bot** panel:

| Section | Choices |
| --- | --- |
| **Bot** | Six animated bot faces: Sprocket, Visor, Cyclops, Boxy, Dome and Pixel. |
| **Picture** | **Upload picture** takes a PNG, JPEG, WebP or GIF file. It is cropped to a square from the centre and shrunk to 160 pixels a side. **Remove** takes it off. |
| **Color** | Ten background colours. The colour is kept when you change the face. |
| **Emoji** | Twenty-four emoji, or **Aa** for the first letter of the name. |

**Reset avatar** goes back to the default look.

### Your profile

Click your name at the bottom of the sidebar and choose **Edit profile** to open **Your profile**. Set a **Display name** (leave it blank to use your computer's user name) and an avatar. This is how you appear next to your own messages.

## The tab strip

The strip across the top of the window switches between the main views:

| Tab | View |
| --- | --- |
| `chat.page` | The open bot's chat. |
| `hive.section` | The hive: all your bots on one board. |
| `library.section` | Every artifact your bots made. See [Artifacts and the library](artifacts-and-library.md#the-library). |
| `settings.section` | Opens Settings. See [Settings](settings.md). |

The right end of the strip shows a status line, for example `console · 4 bots · 1 running · 1 need you`. The "need you" part appears only when a bot is waiting for an approval.

## The hive

The hive shows every bot at once. Open it with the `hive.section` tab. The header shows how many bots you have.

It has two views, chosen at the top right.

### Honeycomb

Each bot is a hexagon with its avatar, name, status and, if it made any, the number of artifacts.

- **Open a bot:** click its hexagon, or press **Enter** on it. This switches to its chat.
- **Move a bot:** drag its hexagon. When you let go, it snaps to the nearest free place. ghebot remembers where each bot sits.
- **Move around:** drag the empty background.
- **Zoom:** use **−** and **+** at the corner. Zoom goes from 60% to 140%. **⊙** (**Reset zoom and position**) goes back to 100% and the centre.
- **New bot:** the hexagon marked **New bot** / **Add to hive** opens the **New bot** window.

A legend shows how many bots are **Running**, **Idle** and **Needs you**.

New bots take the free place nearest the middle of the hive.

### List

The list shows each bot in a row with its avatar, name, artifact count and status. Click a row to open the bot. The last row, **New bot**, makes a new one.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| **Ctrl+,** | Open or close Settings. |
| **Ctrl+Shift+,** | Open or close **Customize bot** for the open bot. |
| **Ctrl/Cmd+Shift+Space** | Start or stop voice input. See [Providers](providers.md#voice-input). |
| **Ctrl+F** (in the library) | Focus the library search. |
| **Enter** / **Shift+Enter** (in the message box) | Send / new line. |
| **Escape** | Close the open dialog or panel. |
