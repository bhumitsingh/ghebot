# Troubleshooting

Each section names what you see, why it happens, and what to do.

## The AppImage does not start

**What you see:** running the AppImage fails with a message about FUSE.

**Why:** AppImages need the FUSE 2 library, `libfuse2`, and some newer systems do not install it.

**What to do:** install it with `sudo apt install libfuse2`, or run the AppImage without FUSE:

```bash
./ghebot-*.AppImage --appimage-extract-and-run
```

Also check that the file is executable: `chmod +x ghebot-*.AppImage`. See [Install](install.md#appimage).

## The window flickers or stays blank

**What to do:** open **Settings → General**, turn off **Use hardware acceleration**, choose **Save**, then **Restart now**.

If you cannot see Settings at all, close ghebot, open `~/.config/agent-desk/settings.json` in a text editor, set `"hardwareAcceleration": false` inside `"general"`, and start ghebot again.

## Cannot reach the sign-in server

**What you see:** on the sign-in screen, **Cannot reach the sign-in server at http://127.0.0.1:8787. Restart ghebot to start it again.**

**Why:** ghebot runs its sign-in server on port 8787. If another program already uses that port, ghebot cannot start its server. If the program on the port is another copy of ghebot (or `npm run server`), ghebot uses it instead; anything else causes this error.

**What to do:**

1. Quit ghebot and start it again.
2. If that does not help, find what is using port 8787, for example with `ss -ltnp | grep 8787`, and stop it.

If you set `GHEBOT_SERVER` to point at another server, the message ends with **Check that it is running.** Make sure that server is running and the address is right. The sign-in screen shows the address in use after **Server:**.

### Other sign-in messages

| Message | What to do |
| --- | --- |
| **Email or password is wrong.** | Check both. Emails are not case-sensitive. |
| **An account with that email already exists.** | Choose **Have an account? Sign in**. |
| **Enter a valid email address.** | Use a full address, such as `name@example.com`. |
| **The password must be at least 8 characters.** | Use a longer password. |
| **Too many attempts. Try again in a few minutes.** | Wait up to 15 minutes. |

There is no password reset. Accounts are stored in `~/.config/agent-desk/accounts.sqlite`.

### Signed out when ghebot starts

Sessions last 30 days. Each time ghebot starts, it checks the saved session with the sign-in server, and if the server says the session has expired, you see the sign-in screen again. Sign in as usual. If the server cannot be reached at startup, ghebot keeps you signed in.

## Model errors in the chat

When a turn fails, the chat shows an error card. **Show details** reveals the provider's own message. **Try again** sends your last message again.

| Card title | Likely cause | What to do |
| --- | --- | --- |
| **Add an API key to start chatting** | No key is saved for this provider. | Choose **Add API key** and paste one. See [Providers](providers.md#keys). |
| **Your API key was rejected** | The provider answered 401 or 403: the key is wrong, expired, or not allowed to use this model. | Choose **Add API key** and paste a new key, or pick another provider. |
| **Too many requests** | The provider answered 429: you hit a rate limit or quota. | Wait a moment, then **Try again**. Check your plan with the provider. |
| **This model has been retired** | The provider no longer offers the model. | Set a current model in **Settings → Model & workspace**. |
| **That model wasn't found** | The model name or base URL is wrong (404). | Check **Model** and **Base URL** in **Settings → Model & workspace**. |
| **The model rejected the request** | The provider could not process the request (400, 413 or 422), for example because the chat is too long or the model does not support tools. | Read the details. Try a shorter message, a new bot, or another model. |
| **The provider is having trouble** | The provider had a server error (5xx). | Try again in a moment. |
| **Can't reach the model provider** | A network error: no connection, a wrong base URL, or the server is down. | Check your internet connection and the **Base URL**. For a local server such as Ollama, make sure it is running. |
| **Something went wrong** | Anything else. | Read the details. |

The **Open settings** button on some cards opens **Settings → Model & workspace**, where the provider, model and key are.

## "Stopped after 12 tool steps without a final answer."

**Why:** a turn allows at most 12 model replies that ask for tools.

**What to do:** ask the bot to continue, or break the task into smaller steps. For long investigations, helper bots can take part of the work. See [Chat and tools](chat-and-tools.md#helper-bots).

## "This chat is already running. Stop it first."

A bot handles one turn at a time. Wait for it to finish, or choose **Stop**, then send again. Other bots are not affected.

## A bot keeps asking for approval, or is refused

- **"The workspace is in read-only mode."** Writes, commands and connection tools are refused in read-only mode. Change **Permission mode** in **Settings → Model & workspace**.
- **`"…" is on the denylist.`**, **`Blocked: …`** or **`Contains the denied phrase "…"`**: the command matched the built-in denylist or your **Extra denied commands**. Built-in entries cannot be turned off.
- **"Only read-only commands are allowed for this agent: …"**: the Reviewer helper tried a command that is not on its read-only list.
- **`Path "…" is outside the workspace.`**: the file or folder is outside the workspace folder. Change the workspace, or move the files.
- To stop being asked about a program or folder, use **Allow … in this chat** or an **Always allow** rule in **Settings → Auto-review**. Connection tools always ask.

See [Approvals and safety](approvals-and-safety.md).

## A connection will not start

The connection's status line in **Settings → Connections** shows the error.

| Status | Why | What to do |
| --- | --- | --- |
| **"npx" was not found. Install it, or make sure it is on your PATH.** (or `"uvx"`, or your own command) | The program that starts the server is not installed, or ghebot cannot find it. | Install Node.js (for `npx`) or uv (for `uvx`). Make sure it is on the `PATH` ghebot starts with. |
| **The server did not start in time.** | The server did not finish starting within 90 seconds. The first start of an `npx` or `uvx` server downloads it, which can be slow. | Switch the connection off and on to try again. |
| **The server stopped (exit n).** followed by the server's last error output | The server program exited. | Read its error output. Common causes are a missing or wrong folder, or a wrong argument. Remove the connection and add it again with the right values. |
| **The server answered 401.** (or another number) | An HTTP server refused the request. 401 or 403 usually means a missing or wrong token. | Type a new token in the connection's **Token** field. |
| **initialize timed out.** or **…: no reply from the server.** | The server did not answer. | Check the address and that the server is up. |

A connection tool call that takes longer than 30 seconds fails, and the bot sees the error.

If you hit **Up to 10 connections.**, remove one you do not use.

## Voice input does not work

| Message | What to do |
| --- | --- |
| **The selected provider does not support transcription.** | Anthropic has no transcription. Use a provider with an OpenAI-compatible `/audio/transcriptions` address. |
| **Microphone access was denied.** | Check that a microphone is connected and allowed. Pick it in **Settings → General → Microphone**. |
| An error from the provider | Set **Transcription model** in **Settings → Model & workspace** to a speech model your provider offers. |

See [Providers](providers.md#voice-input).

## Artifacts

| What you see | What to do |
| --- | --- |
| **This artifact view has expired. Open it again.** | Open the artifact again from its card in the chat or from the library. |
| A page looks broken or empty | The viewer blocks all network access, so pages cannot load scripts, styles, fonts or images from the internet. Ask the bot to put everything inline. |
| **Not saved:** on an artifact card | The bot's save failed, for example because an edit did not match. The bot is told the reason and usually tries again. |
| Bots answer in the chat instead of making artifacts | Check that **Settings → General → Artifacts** is on. |

## Where to look for more

The account menu's **Support** item lists the shortcuts and where data is stored. The data folder is `~/.config/agent-desk`. See [Install](install.md#where-your-data-lives).
