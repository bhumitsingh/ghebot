# Install

ghebot is built for Linux as two packages:

- an **AppImage**, a single file that runs without installing, and
- a **.deb** package, for Debian, Ubuntu and other systems that use `apt`.

Pick one. Both run the same app.

## AppImage

1. Download the `.AppImage` file.
2. Make it executable:

   ```bash
   chmod +x ghebot-*.AppImage
   ```

3. Run it:

   ```bash
   ./ghebot-*.AppImage
   ```

### If the AppImage does not start: libfuse2

AppImages need the FUSE 2 library (`libfuse2`) to mount themselves. If it is missing, the AppImage stops with an error about FUSE.

You can either install it:

```bash
sudo apt install libfuse2
```

or run the AppImage without FUSE. This unpacks it to a temporary folder each time it starts:

```bash
./ghebot-*.AppImage --appimage-extract-and-run
```

## .deb package

Install it with `apt`, which also pulls in anything it depends on:

```bash
sudo apt install ./ghebot_*.deb
```

ghebot then appears in your applications menu under Utility.

## First launch

1. ghebot opens on a sign-in screen. Choose **New here? Create an account**, enter an email and a password of at least 8 characters, and choose **Create account**. The account is kept on your computer. See [Getting started](getting-started.md#create-an-account-and-sign-in).
2. If no model provider key is saved yet, a **Welcome to ghebot** window asks you to connect a provider. You can choose **Skip for now** and do it later. See [Getting started](getting-started.md#add-a-model-provider-and-key).
3. ghebot makes an empty bot and opens its chat.

The window has no system title bar. ghebot draws its own minimise, maximise and close buttons at the top right. Double-click the empty part of the top strip to maximise or restore the window.

## Where your data lives

ghebot keeps everything in one folder:

```
~/.config/agent-desk
```

The folder keeps the name `agent-desk` from the app's earlier name. Moving it would make saved keys unreadable, because the OS keyring entry that protects them is tied to this location.

| File | What it holds |
| --- | --- |
| `settings.json` | Your settings. API keys and connection tokens are stored encrypted (see [Privacy and security](privacy-and-security.md)). |
| `conversations.json` | Every bot and its chat, including artifacts and tool results. |
| `sections.json` | Your sidebar sections. |
| `vault.json` | Secrets saved in the Vault, encrypted. |
| `session.json` | Who is signed in. The session token is encrypted. |
| `accounts.sqlite` | Accounts for the built-in sign-in server: emails and password hashes. |

ghebot writes its JSON files so that only your user account can read them.

The app also keeps a few view preferences (which sidebar sections are collapsed, the library layout, when you last opened each artifact) in the browser storage inside the same folder.

## Uninstall

**AppImage:** delete the `.AppImage` file.

**.deb package:**

```bash
sudo apt remove ghebot
```

Neither removes your data. To remove your bots, chats, settings, keys and accounts as well, delete the data folder:

```bash
rm -rf ~/.config/agent-desk
```

This cannot be undone.
