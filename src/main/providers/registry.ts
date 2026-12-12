import { DEFAULT_ANTHROPIC_MODEL, DEFAULT_NIM_MODEL, NIM_BASE_URL, type ProviderSettings } from '../../shared/types';
import { AnthropicProvider } from './anthropic';
import { OpenAICompatibleProvider } from './openai-compatible';
import type { ModelProvider } from './types';

export interface ProviderPreset {
  id: ProviderSettings['providerId'];
  label: string;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  /** Where to create a key, shown on the first-run screen. */
  keyUrl?: string;
}

/** Presets shown in the settings UI. Each one is just a configuration of a wire protocol. */
export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: 'nvidia-nim', label: 'NVIDIA NIM', baseUrl: NIM_BASE_URL, model: DEFAULT_NIM_MODEL, needsKey: true, keyUrl: 'https://build.nvidia.com/settings/api-keys' },
  { id: 'openai-compatible', label: 'OpenAI-compatible', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true, keyUrl: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', label: 'Anthropic', baseUrl: 'https://api.anthropic.com/v1', model: DEFAULT_ANTHROPIC_MODEL, needsKey: true, keyUrl: 'https://console.anthropic.com/settings/keys' },
];

export function createProvider(settings: ProviderSettings): ModelProvider {
  if (settings.providerId === 'anthropic') {
    if (!settings.apiKey) throw new Error('Anthropic needs an API key. Add it in Settings.');
    return new AnthropicProvider(settings.baseUrl, settings.apiKey);
  }
  // NVIDIA NIM and generic OpenAI-compatible servers share one wire protocol.
  return new OpenAICompatibleProvider(settings.baseUrl, settings.apiKey);
}

export type ConnectionResult = { ok: true } | { ok: false; error: string };

/**
 * Checks a key before it is saved. Most providers guard their model list, so listing models
 * costs nothing. NVIDIA NIM serves that list to anyone, so it gets a one-token chat request instead.
 */
export async function testConnection(
  settings: Pick<ProviderSettings, 'providerId' | 'baseUrl' | 'apiKey' | 'model'>,
): Promise<ConnectionResult> {
  const base = settings.baseUrl.replace(/\/$/, '');
  const headers: Record<string, string> =
    settings.providerId === 'anthropic'
      ? { 'x-api-key': settings.apiKey ?? '', 'anthropic-version': '2023-06-01' }
      : settings.apiKey
        ? { authorization: `Bearer ${settings.apiKey}` }
        : {};
  const request: RequestInit =
    settings.providerId === 'nvidia-nim'
      ? {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify({ model: settings.model, max_tokens: 1, messages: [{ role: 'user', content: 'hi' }] }),
        }
      : { headers };
  const url = settings.providerId === 'nvidia-nim' ? `${base}/chat/completions` : `${base}/models`;
  try {
    const response = await fetch(url, { ...request, signal: AbortSignal.timeout(20_000) });
    if (response.ok) return { ok: true };
    return { ok: false, error: `Model request failed (${response.status}): ${(await response.text()).slice(0, 500)}` };
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? ` (${error.cause.message})` : '';
    return { ok: false, error: `${error instanceof Error ? error.message : String(error)}${cause}` };
  }
}
