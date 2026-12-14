# Getting started

This page takes you from a fresh install to your first answer from a bot.

## Create an account and sign in

The chat stays locked until you sign in. The first screen has two forms:

- **Sign in**: enter your email and password, then choose **Let's go**.
- **Create account**: choose **New here? Create an account**, enter an email and a password of at least 8 characters, then choose **Create account**. Choose **Have an account? Sign in** to go back.

### Where the account lives

The sign-in server runs inside ghebot itself, on your computer, at `http://127.0.0.1:8787`. The address `127.0.0.1` means "this computer", so nothing about your account leaves it. The sign-in screen shows the address it uses on the line that starts with **Server:**.

Accounts are stored in `~/.config/agent-desk/accounts.sqlite`. Passwords are stored as hashes, not as the passwords themselves. See [Privacy and security](privacy-and-security.md#the-local-sign-in-server).

To use a different sign-in server, start ghebot with the `GHEBOT_SERVER` environment variable set to its address:

```bash
GHEBOT_SERVER=https://signin.example.com ./ghebot-*.AppImage
```

When `GHEBOT_SERVER` is set, ghebot does not start its own server. Use an `https://` address for any server that is not on your computer, because your password is sent in the sign-in request.

### What the account does

Signing in unlocks the chat. ghebot remembers you until you sign out or your session expires after 30 days. Each time it starts, ghebot checks the session with the sign-in server and shows the sign-in screen if it has expired. If the server cannot be reached, you stay signed in, so you do not need the network to open the app again. Your bots and settings belong to this computer, not to the account: anyone who signs in on the same computer user sees the same bots.

To sign out, click your name at the bottom of the sidebar and choose **Sign out**.

Rules for accounts:

- The email must look like an email address.
- Passwords are 8 to 256 characters.
- After 20 sign-in or sign-up attempts for one email within 15 minutes, the server answers **Too many attempts. Try again in a few minutes.**

## Add a model provider and key

A bot needs an AI model to answer. ghebot talks to the model through a *provider*, a service that runs models, such as NVIDIA NIM or Anthropic. Most providers need an *API key*, a secret string you create on the provider's website that lets ghebot use your account there.

If no key is saved, ghebot opens the **Welcome to ghebot** window after you sign in:

1. Pick a provider from the row of buttons. NVIDIA NIM is selected by default.
2. Choose **Get a key ↗** to open the provider's key page in your browser, create a key there, and copy it.
3. Paste it into **API key**. Choose **Show** to check what you pasted.
4. Choose **Connect**. ghebot checks the key with the provider before saving it.
   - If it works, the window says **You're connected** and closes.
   - If the key is rejected, paste a new one or pick another provider.
   - If the check fails for another reason, such as no network, you can choose **Save anyway**.

For **OpenAI-compatible** and **Ollama (local)**, the key is optional and the window also shows a **Base URL** field, the address of the server to use.

You can choose **Skip for now** and add the key later. If you send a message without a key, ghebot keeps your message in the box and opens the window again with **Add an API key first**.

You can also set the provider, key and model in **Settings → Model & workspace**. See [Providers](providers.md) and [Settings](settings.md#model--workspace).

The key is stored on your computer, encrypted with your system keyring. If there is no keyring, the window warns **No system keyring found** and the key is stored only base64-encoded. See [Privacy and security](privacy-and-security.md#how-keys-and-tokens-are-stored).

## Pick a workspace folder

Bots can only read and write files inside one folder, the *workspace*. It starts as your home folder. To change it, click **+** at the left of the message box and choose **Change workspace folder**, or set **Workspace folder** in **Settings → Model & workspace**.

Pick the folder of the project you want help with, rather than your whole home folder.

## Create your first bot

ghebot makes an empty bot the first time it starts. To make another one:

1. Click **+** (**New bot**) at the top of the sidebar.
2. Type a **Bot name**, or leave it blank to name the bot after your first message.
3. Pick a look for its avatar: a bot face, a picture, a colour or an emoji.
4. Choose **Create bot**.

Each bot has exactly one chat. See [Bots](bots.md).

## Send a message

1. Type in the message box at the bottom.
2. Press **Enter** to send. Press **Shift+Enter** for a new line.
3. The reply streams in. While the bot works, the send button becomes a **Stop** button.

If the bot wants to write a file, run a command or use a connected app, it stops and asks you first. You answer with **Allow once**, **Allow … in this chat**, or **Deny**. See [Approvals and safety](approvals-and-safety.md).

An empty bot shows starter ideas under **What can I do for you?**. Picking one names the bot, gives it a job and puts a starting message in the box. Nothing is sent until you send it. See [Chat and tools](chat-and-tools.md#starter-use-cases).

## Next steps

- Give your bot a job and a style: click its name at the top of the chat. See [Bots](bots.md#name-avatar-and-identity).
- Connect apps and tools: see [Connections](connections.md).
- Speak instead of typing: see [Providers](providers.md#voice-input).
