/**
 * Model providers the app can talk to. Each one is a preset: a base URL, a default model and
 * a wire protocol. Shared so main (requests) and renderer (settings, first-run screen) agree.
 */
import { DEFAULT_ANTHROPIC_MODEL, DEFAULT_NIM_MODEL, NIM_BASE_URL } from './types';

/** anthropic uses its own protocol; everything else speaks the OpenAI chat-completions protocol. */
export type WireProtocol = 'anthropic' | 'openai';

/** A preset id. Unknown ids are rejected where they are used, so a settings file from a newer build still loads. */
export type ProviderId = string;

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  wire: WireProtocol;
  baseUrl: string;
  model: string;
  /** A local server may need no key, so the key can be left blank. */
  keyOptional?: boolean;
  /** Where to create a key, shown on the first-run screen. */
  keyUrl?: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: 'nvidia-nim', label: 'NVIDIA NIM', wire: 'openai', baseUrl: NIM_BASE_URL, model: DEFAULT_NIM_MODEL, keyUrl: 'https://build.nvidia.com/settings/api-keys' },
  { id: 'anthropic', label: 'Anthropic', wire: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', model: DEFAULT_ANTHROPIC_MODEL, keyUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'openai-compatible', label: 'OpenAI-compatible', wire: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', keyOptional: true, keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', label: 'Google Gemini', wire: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', keyUrl: 'https://aistudio.google.com/app/apikey' },
  { id: 'groq', label: 'Groq', wire: 'openai', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', keyUrl: 'https://console.groq.com/keys' },
  { id: 'openrouter', label: 'OpenRouter', wire: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', keyUrl: 'https://openrouter.ai/settings/keys' },
  { id: 'mistral', label: 'Mistral', wire: 'openai', baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', keyUrl: 'https://console.mistral.ai/api-keys' },
  { id: 'deepseek', label: 'DeepSeek', wire: 'openai', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', keyUrl: 'https://platform.deepseek.com/api_keys' },
  { id: 'xai', label: 'xAI (Grok API)', wire: 'openai', baseUrl: 'https://api.x.ai/v1', model: 'grok-3-mini', keyUrl: 'https://console.x.ai' },
  { id: 'ollama', label: 'Ollama (local)', wire: 'openai', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', keyOptional: true },
];

export const presetFor = (id: string): ProviderPreset | undefined => PROVIDER_PRESETS.find((preset) => preset.id === id);
