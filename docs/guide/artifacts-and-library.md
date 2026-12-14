# Artifacts and the library

An *artifact* is something a bot makes for you to look at or keep on its own: a web page, a document, an image, a diagram or a code file. Instead of pasting it into the chat, the bot saves it with the `artifact` tool, and you view it in a side panel. Every artifact any bot made is also listed in the library.

## Kinds of artifact

| Kind | Shown as | What it is | Saved as |
| --- | --- | --- | --- |
| `html` | **Page** | A web page. It may use inline scripts and styles. | `.html` |
| `markdown` | **Document** | Formatted text written in Markdown. | `.md` |
| `svg` | **Image** | A vector image in SVG. | `.svg` |
| `mermaid` | **Diagram** | A diagram written in Mermaid, a text format for flowcharts and similar diagrams. | `.mmd` |
| `code` | **Code** | A code file in a named language, such as Python. | The language's usual extension, or `.txt` |

Ask for what you want in plain words, for example "make a one-page site for my bakery" or "draw a diagram of the login flow". The bot decides to use an artifact when the result is meant to be viewed or kept on its own. Short answers and small code snippets stay in the chat.

## Versions and edits

Each artifact has a short id, such as `landing-page`. When you ask for a change, the bot saves a new version under the same id. Earlier versions are kept.

To make a change, the bot sends either:

- the whole new content, for a rewrite, or
- a list of edits (1 to 20), each replacing one piece of text that appears exactly once in the latest version.

If an edit does not apply cleanly, the save fails, the bot is told why, and it can try again.

Limits:

- Content: up to 200,000 characters.
- Title: up to 80 characters.
- Id: lower-case letters, digits and dashes, up to 48 characters.

Artifacts are saved inside the bot's chat. Deleting the bot deletes its artifacts.

## In the chat

Each save shows a card in the chat with the artifact's name, kind, the language for code, and the version number when there is more than one (for example `Page · v2`). While the bot writes, the card says **Writing…**. If the save failed, it says **Not saved:** and the reason.

Click a card to open that version in the side panel. When a bot makes a new version while you are watching its chat, the panel opens on it by itself.

## The side panel

The artifact panel sits to the right of the chat. It shares that space with the **Customize bot** panel, so opening one closes the other.

| Control | What it does |
| --- | --- |
| Title, or a drop-down list | The artifact shown. When the bot made several, pick another from the list. |
| **Preview** | The rendered artifact, in the sealed viewer. |
| **Code** | The source text. |
| Arrows around `v2 / 3` | **Older version** and **Newer version**. Shown when there is more than one version. |
| **Copy** | Copies the source text of the version shown. |
| **Save** | Saves the version shown to a file. The save window suggests a name from the title in your Downloads folder. |
| **Window** | Opens the version in its own window, still sealed. |
| **Go to latest** | Shown at the bottom when you are on an older version. |
| **×** (**Close panel**) | Closes the panel. **Escape** does the same. |

The preview follows the app's light or dark theme.

## The sealed viewer

An artifact is content a model wrote, and it might contain anything, including code that tries to send your data somewhere. So ghebot shows artifacts in a sealed viewer. The panel's footer says **Sealed viewer: no network, no access to ghebot.**

### Where artifacts run

- Artifacts are served from their own address, `ghebot-artifact://view`, separate from the app. Each view gets a random, temporary address.
- In the side panel and the library, an artifact sits in a sandboxed frame that may run scripts but has its own isolated origin. It cannot reach the app's page, its storage or its window.
- In its own **Window**, the artifact has no access to Node.js or to ghebot's internal bridge. It cannot open new windows, navigate to another address, follow redirects or change the window title.

### What the viewer blocks

Every artifact page is sent with a Content Security Policy, a set of rules the browser engine enforces. For all kinds:

| Blocked | Effect |
| --- | --- |
| Network requests | No loading anything from the internet or your network: no `fetch`, no external scripts, stylesheets, fonts or images. |
| Frames | No embedded pages. |
| Workers | No background scripts. |
| Plugins and embedded objects | None. |
| Forms | Forms cannot submit anywhere. |
| Base address changes | The page cannot change where its links point. |

What is allowed:

- Inline styles.
- Images, fonts, audio and video only from `data:` or `blob:` addresses, that is, embedded in the artifact itself.

Scripts depend on the kind:

| Kind | Scripts |
| --- | --- |
| Page (`html`) | Inline scripts may run. Scripts from other files may not. |
| Document, Image, Code | No scripts at all. Raw HTML inside a Markdown document is kept, but its scripts do not run. |
| Diagram (`mermaid`) | Only the Mermaid library bundled with ghebot, which draws the diagram in its strict security mode. |

Pages are also sent with no referrer and are never cached.

Because of these rules, a page artifact must contain everything it needs. The bot is told this. If a page looks broken, it may be trying to load something from the internet.

### Expired views

ghebot keeps the 200 most recently rendered views. An older one shows **This artifact view has expired. Open it again.** Open the artifact again from the chat or the library.

## The library

Open the library with the `library.section` tab. It lists the latest version of every artifact from every bot, with a count at the top.

| Control | What it does |
| --- | --- |
| Search (`grep artifacts`) | Keeps artifacts whose title, bot name, kind or language contains every word you type. **Ctrl+F** jumps here. |
| Tabs | **All**, **Pages**, **Docs**, **Diagrams**, **Images**, **Code**, each with a count. |
| Bot filter | **Any bot**, or one bot that made artifacts. |
| Sort | **Recently opened** (default), **Recently updated** or **Name**. |
| **Grid** / **List** | Cards with live previews, or compact rows. ghebot remembers your choice. |

Each card shows the kind, language, version number, title, the bot that made it, and when you last opened it (**Opened 5m ago**) or when it changed (**Updated 2h ago**). Grid previews are live, sealed views; code shows its first lines as text.

Click an artifact to open its bot's chat with the artifact in the side panel.

### Make something new

The **Make something new** row has one tile per kind: **Page**, **Document**, **Diagram**, **Image** and **Code**. A tile:

1. makes a new bot named after the kind, such as **New page**,
2. opens its chat,
3. puts the start of a request in the message box, such as `Make a web page that `.

Finish the sentence and press **Enter**.

## The Artifacts setting

**Settings → General → Artifacts** is on by default. When it is off, bots are not given the `artifact` tool or told about artifacts, so they answer in the chat instead. Artifacts made earlier stay in their chats and in the library.
