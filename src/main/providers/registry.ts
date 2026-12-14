import { AnthropicProvider } from './anthropic';
import { OpenAICompatibleProvider } from './openai-compatible';
import type { ModelProvider } from './types';
import { presetFor } from '../../shared/providers';
import type { ProviderSettings } from '../../shared/types';

export function createProvider(settings: ProviderSettings): ModelProvider {
  const preset = presetFor(settings.providerId);
  if (preset?.wire === 'anthropic') {
    if (!settings.apiKey) throw new Error('Anthropic needs an API key. Add it in Settings.');
    return new AnthropicProvider(settings.baseUrl, settings.apiKey);
  }
  // Every other preset speaks the OpenAI chat-completions protocol.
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
    presetFor(settings.providerId)?.wire === 'anthropic'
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
