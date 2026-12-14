# Connections

Connections give your bots more tools, from apps and services outside ghebot. They use the Model Context Protocol (MCP), an open standard for offering tools to AI models. An *MCP server* is a small program or web service that offers a set of tools, such as "list GitHub issues" or "read a file in this folder". ghebot connects to the server, and its tools become available to every bot.

Manage connections in **Settings → Connections**. Changes there save at once. You do not need to press a save button.

## Two kinds of server

| Kind | Setting label | How ghebot reaches it |
| --- | --- | --- |
| stdio | **Local program (stdio)** | ghebot starts the program on your computer and talks to it through its input and output. The program is started directly, not through a shell. |
| HTTP | **Remote address (HTTP)** | ghebot sends requests to a web address. It can send a token with each request. |

## The catalog

The Connections pane lists ready-made connections, grouped under **Recommended for you** and four categories. Use the search box (**Search apps and tools**) or the category buttons (**All**, **Developer tools**, **Files & data**, **Knowledge**, **Utilities**) to narrow the list.

| Name | Category | What it does | Kind | Needs |
| --- | --- | --- | --- | --- |
| GitHub | Developer tools | Read repositories, issues and pull requests, and open new ones. | HTTP | A personal access token |
| Browser (Playwright) | Developer tools | Opens pages in a real browser, clicks, types and reads what is on screen. | stdio | Node.js |
| Git | Developer tools | Status, diffs, logs and commits for one local repository. | stdio | uv, and a repository folder |
| Context7 | Developer tools | Current documentation and code examples for libraries. | HTTP | Nothing |
| Cloudflare Docs | Developer tools | Searches the Cloudflare developer documentation. | HTTP | Nothing |
| Files | Files & data | Reads, writes and searches files inside one folder you choose. | stdio | Node.js, and a folder |
| Memory | Files & data | A local knowledge graph the bot can add facts to and search. | stdio | Node.js |
| Hugging Face | Knowledge | Searches models, datasets, Spaces and papers. | HTTP | An access token (optional) |
| Fetch | Utilities | Downloads a web page and turns it into Markdown. | stdio | uv |
| Time | Utilities | Current time and time-zone conversions. | stdio | uv |
| Sequential thinking | Utilities | Helps the bot plan a hard problem step by step. | stdio | Node.js |

Local servers in the catalog are started with `npx` (part of Node.js) or `uvx` (part of uv, a Python tool installer). These must be installed and on your `PATH`, the list of folders your system searches for programs. A card that needs one says **Needs Node.js** or **Needs uv**. The first start may download the server, which can take a while.

The catalog only lists servers that work without a browser sign-in, because ghebot cannot do that kind of sign-in yet.

### Connecting from the catalog

1. Choose **Connect** on a card.
2. If the server needs a folder or a token, the card opens a short form:
   - The folder field (**Repository folder** or **Folder the bot may use**) starts with your workspace folder.
   - The token field has a **Create one** link to the service's token page.
3. Choose **Connect**.

The card then says **Added**. The connection appears under **Your connections**.

## Adding a server by hand

Under **Custom server**, choose **Add an MCP server by hand** and fill in:

| Field | What to enter |
| --- | --- |
| **Name** | A name for the connection, such as `Notes`. |
| **Type** | **Local program (stdio)** or **Remote address (HTTP)**. |
| **Command, with its arguments separated by spaces** (stdio) | The program and its arguments, for example `node /path/to/server.js`. The text is split at spaces, so quotes do not group words. |
| **Server address** (HTTP) | The server's MCP address. It must start with `http://` or `https://`. |
| **Token (optional)** (HTTP) | A token, if the server needs one. |

Choose **Connect**.

## Your connections

Each connection shows its name, a status line, an on/off switch, and **×** to remove it.

| Status | Meaning |
| --- | --- |
| **Connected · n tools** | Running, offering *n* tools. |
| **Connecting…** | Starting. |
| **Off** | Switched off. Its tools are not offered to bots. |
| **Not started** | ghebot has not tried to start it yet. |
| An error message | It failed to start. See [Troubleshooting](troubleshooting.md#a-connection-will-not-start). |

The count at the top of the pane (**n connected**) counts the connections that are running.

- **Switch off or on:** use the switch. Only that server restarts or stops.
- **Remove:** choose **×**. ghebot asks you to confirm. Its saved token is deleted too.
- **Change an HTTP token:** type a new one in its **Token** field and click away from the field. The field says **Saved. Type a new one to replace it.** when a token is stored.

ghebot starts your connections when it opens and stops them when it quits.

## Tokens

A *token* is a secret string a service gives you so that a program can act on your account. HTTP connections send it with each request, as a `Bearer` token in the `Authorization` header.

- Tokens are stored in `~/.config/agent-desk/settings.json`, encrypted with your system keyring when one is available. See [Privacy and security](privacy-and-security.md#how-keys-and-tokens-are-stored).
- A saved token is never shown again in Settings.
- Removing a connection deletes its token.
- Give each token only the access the bot needs. A bot can use every permission the token has, after you approve each call.

## Limits

| Limit | Value |
| --- | --- |
| Connections | 10 |
| Connection name | 60 characters |
| Arguments for a local program | 20, each up to 300 characters |
| Time for a server to start | 90 seconds |
| Time for a tool call to answer | 30 seconds |
| Text returned to the bot from one call | 20,000 characters |

Servers may return pictures or other non-text content. ghebot passes only text to the model and names anything else, for example `[image content]`.

## Every call asks for approval

Connection tools reach outside services with arguments the model wrote. So:

- **Every call asks for your approval**, in every permission mode. The prompt reads, for example, `Use GitHub: create_issue`, and its details show the exact arguments. If the arguments are longer than 4,000 characters, the rest is cut off and the prompt says how many characters are not shown, with advice to deny if you cannot check them.
- **There is no "Allow … in this chat"** for connection tools. Each call asks.
- **Auto-review rules do not apply** to connection tools.
- **Read-only mode refuses them.**

## Output is untrusted

A connected service can return text written by anyone: an issue comment, a web page, a file. ghebot treats connection output like web pages and command output. Once it is in a chat, identity changes in that chat ask for your approval. See [Approvals and safety](approvals-and-safety.md#untrusted-content).

In the bot's tool list, each connection tool is named with an `mcp_` prefix, the connection's name and the tool's name, for example `mcp_github_create_issue`. Its description starts with the connection's name in brackets.
