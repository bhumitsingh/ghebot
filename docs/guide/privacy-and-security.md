# Privacy and security

This page explains what ghebot keeps on your computer, what it sends elsewhere, and how it protects your keys and your system.

## What stays on your computer

Everything ghebot saves is in `~/.config/agent-desk`:

- your bots, their chats, tool results and artifacts (`conversations.json`),
- sidebar sections (`sections.json`),
- settings, including encrypted API keys and connection tokens (`settings.json`),
- Vault secrets, encrypted (`vault.json`),
- your signed-in session, with the token encrypted (`session.json`),
- accounts for the built-in sign-in server (`accounts.sqlite`).

ghebot writes its JSON files with permissions that let only your user account read them. ghebot has no cloud copy of your data. Signing in does not upload your bots: they belong to this computer.

## What leaves your computer

### To your model provider

Each time a bot takes a step, ghebot sends the provider:

- the system prompt: your **System prompt** setting, the bot's name, job, style and remembered facts, and short instructions for the features you have on,
- the bot's whole chat so far: your messages, its replies, and every tool result in it. That includes file contents it read, command output, web page text, and connection output,
- the list of tools the bot may use, with their descriptions, including tools from your connections,
- your API key, so the provider knows the request is yours.

When a bot hands a task to a helper, the helper's requests carry the task, the helper's instructions (including the workspace folder path) and the helper's own tool results. The helper's full history is kept in the chat but is not sent to the main bot's model. Only its final answer is.

With voice input, the recording goes to the same provider for transcription.

Anything a bot reads can end up at the provider. Choose your workspace folder with that in mind, and check your provider's own policy on how it uses what you send.

### To web pages and connected services

- `web_fetch` requests the address the bot chose, from your computer.
- HTTP connections receive the tool arguments the bot wrote, after you approve each call, and your token for that connection.
- Local connections are programs on your computer. They can do whatever their own code does, within what you approve.

### To the sign-in server

Your email and password go to the sign-in server when you sign in or sign up. By default that server runs inside ghebot at `http://127.0.0.1:8787`, so nothing leaves your computer. If you set `GHEBOT_SERVER` to another address, they go there. Use `https://` for any server that is not on your computer.

## How keys and tokens are stored

API keys, connection tokens, Vault secrets and the session token are encrypted with Electron's safeStorage. On Linux, safeStorage protects them with a key held by your system keyring, the desktop's password store (such as GNOME Keyring or KWallet). The encrypted value is saved in the file; the key to unlock it stays in the keyring.

- Keys and tokens are decrypted only in ghebot's main process, the part of the app that is not a web page. The window you see only learns whether a key is saved, never the key itself.
- Saved keys, tokens and secrets are never shown again in Settings.
- If no keyring is available, safeStorage cannot encrypt. ghebot then stores these values only base64-encoded, which anyone who can read the file can reverse. Such values start with `plain:` in the file; encrypted ones start with `enc:`. When this happens, **Settings → Model & workspace** and the API key window show a **No system keyring found** warning. If you use ghebot on a system with no keyring, protect `~/.config/agent-desk` accordingly, or install and unlock a keyring, restart ghebot and save your keys again.
- The keyring entry is tied to the data folder's location, which is why ghebot keeps the `agent-desk` folder name from its earlier name.

## The local sign-in server

The sign-in server is a small web server that runs inside ghebot. Its code is in the `server/` folder of the source.

- It listens only on `127.0.0.1`, port `8787`, so other computers cannot reach it.
- Accounts are stored in an SQLite database, `accounts.sqlite`.
- Passwords are hashed with scrypt, a slow hashing method that makes guessing expensive, with a random salt per password. The password itself is never stored.
- A wrong password and an unknown email take about the same time to answer, so the answer does not reveal whether an account exists.
- Session tokens are random. The server stores only a SHA-256 hash of each token, so a copy of the database does not contain usable tokens. Sessions on the server last 30 days. Each time ghebot starts, it checks the saved session with the server; if the server says it has expired, ghebot signs you out. If the server cannot be reached, you stay signed in.
- After 20 sign-in or sign-up attempts for one email within 15 minutes, the server refuses more for a while.
- Requests over 16 KB are refused.

If another copy of ghebot already runs the sign-in server on that port, a second copy uses it rather than starting its own.

## Protections around tools

- File tools work only inside the workspace folder.
- Writes, commands and connection tools ask for approval unless you choose otherwise. Some commands are always refused.
- Shell commands run in a separate process with a 60-second limit.
- `web_fetch` refuses to fetch an address on `localhost` or a private network.
- Text from files, commands, web pages and connections is treated as untrusted.

Details are in [Approvals and safety](approvals-and-safety.md).

## The app window

- The ghebot window is sandboxed: its web page has no direct access to Node.js or your files. It can only call the specific actions the app offers. See [Developers](developers.md#the-ipc-surface).
- Links to `https://` addresses open in your web browser. Other new windows are blocked.

## The sealed artifact viewer

Pages, documents, images, diagrams and code files that bots make are shown in a sealed viewer:

- on their own address, separate from the app,
- in a sandboxed frame or a window with no access to Node.js or the app,
- with a Content Security Policy that blocks every network request, frames, workers, plugins and form submissions.

So an artifact cannot send your data anywhere or reach ghebot. The full list is in [Artifacts and the library](artifacts-and-library.md#the-sealed-viewer).
