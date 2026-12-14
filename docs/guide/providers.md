# Providers

A *provider* is the service that runs the AI model your bots use. ghebot sends each turn's messages to the provider and streams back the reply. All bots use the same provider and model.

Choose the provider in the **Welcome to ghebot** window (see [Getting started](getting-started.md#add-a-model-provider-and-key)) or in **Settings → Model & workspace**.

## The presets

| Provider | Base URL | Default model | Key |
| --- | --- | --- | --- |
| NVIDIA NIM (default) | `https://integrate.api.nvidia.com/v1` | `nvidia/nemotron-3-ultra-550b-a55b` | Required |
| Anthropic | `https://api.anthropic.com/v1` | `claude-sonnet-5-5` | Required |
| OpenAI-compatible | `https://api.openai.com/v1` | `gpt-4o-mini` | Optional |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | Required |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` | Required |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` | Required |
| Mistral | `https://api.mistral.ai/v1` | `mistral-small-latest` | Required |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | Required |
| xAI (Grok API) | `https://api.x.ai/v1` | `grok-3-mini` | Required |
| Ollama (local) | `http://localhost:11434/v1` | `llama3.2` | Optional |

Anthropic uses its own request format. Every other preset uses the OpenAI chat-completions format, which many providers support.

### Choosing a preset that is not listed

Use **OpenAI-compatible** for any server that speaks the OpenAI chat-completions format, including servers you run on your own computer. Set its **Base URL** to the server's address (the part before `/chat/completions`) and **Model** to a model the server offers. The key is optional, because a local server may not need one.

**Ollama (local)** points at Ollama running on your computer. Start Ollama and download a model first, then set **Model** to its name.

## Keys

An *API key* is a secret string from the provider that lets ghebot use your account there. Each preset except Ollama has a **Get a key ↗** link in the setup window that opens the provider's key page.

- ghebot keeps one key per provider. Switching providers keeps each one's key, so you can switch back without pasting it again.
- In **Settings → Model & workspace**, the **API key** field shows **(saved; leave blank to keep)** when a key is stored. Leave it blank to keep the key, or paste a new one to replace it.
- Keys are encrypted with your system keyring when one is available. See [Privacy and security](privacy-and-security.md#how-keys-and-tokens-are-stored).
- Every preset except **OpenAI-compatible** and **Ollama (local)** needs a key. If you send a message without one, ghebot keeps your message in the box and opens the setup window with **Add an API key first**.

## Base URL and model

In **Settings → Model & workspace**:

- **Provider** picks a preset. Picking one fills **Base URL** and **Model** with the preset's values.
- **Base URL** is the address requests go to. Change it to use a different server for the same format.
- **Model** is the model name the provider expects. Type any model your provider offers.

The model in use shows at the top right of the chat, after the permission mode.

If you saved `meta/llama-3.3-70b-instruct` with NVIDIA NIM in an earlier version, ghebot moves you to the current default, because NVIDIA retired that model.

## Testing a key

The setup window tests a key before saving it when you choose **Connect**:

- For NVIDIA NIM, ghebot sends a one-token chat request with your chosen model, because NIM's model list is open to anyone and cannot prove the key works.
- For every other preset, ghebot asks the provider for its list of models.

The test gives up after 20 seconds. The result is one of:

- **You're connected**: the key works and is saved.
- **Your API key was rejected**: paste another key.
- Another error, such as **Can't reach the model provider**: fix the problem, or choose **Save anyway** to save the key without a working test.

The setup window opens:

- after you first sign in, if no key is saved,
- when you send a message and the provider needs a key you have not added,
- when you choose **Add API key** on an error card in the chat.

**Settings → Model & workspace** saves without testing.

## Voice input

You can speak a message instead of typing it.

1. Click the microphone button in the message box, or press **Ctrl/Cmd+Shift+Space**. The box says **Listening…**.
2. Speak.
3. Click the button or press the shortcut again. The box says **Transcribing…**, and the text is added to the message box.
4. Check the text and press **Enter** to send.

The shortcut is registered with your desktop while ghebot runs, so it works even when another window has focus.

### What voice input needs

ghebot sends the recording to your provider's `/audio/transcriptions` address, the OpenAI format for speech-to-text. So:

- It works only with presets that use the OpenAI format, and only if that provider offers transcription. Anthropic does not, and you see **The selected provider does not support transcription.**
- Set **Transcription model (voice input, OpenAI-compatible servers)** in **Settings → Model & workspace** to a speech model your provider offers. If you leave it blank, ghebot asks for `whisper-1`.
- Pick the microphone in **Settings → General → Microphone**. If the chosen one is unplugged, the system default is used. If ghebot cannot use any microphone, you see **Microphone access was denied.**

The recording is sent to the same provider and base URL as your chats, with the same key.
