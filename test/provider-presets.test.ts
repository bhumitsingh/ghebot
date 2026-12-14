import { describe, expect, it } from 'vitest';
import { PROVIDER_PRESETS, presetFor } from '../src/shared/providers';
import { createProvider } from '../src/main/providers/registry';
import { AnthropicProvider } from '../src/main/providers/anthropic';
import { OpenAICompatibleProvider } from '../src/main/providers/openai-compatible';

describe('provider presets', () => {
  it('has unique ids', () => {
    const ids = PROVIDER_PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses https for hosted providers and http only for local ones', () => {
    for (const preset of PROVIDER_PRESETS) {
      const local = preset.baseUrl.startsWith('http://localhost');
      expect(preset.baseUrl.startsWith('https://') || local, preset.id).toBe(true);
      if (local) expect(preset.keyOptional, `${preset.id} is local`).toBe(true);
    }
  });

  it('marks only Anthropic as the Anthropic protocol', () => {
    const anthropic = PROVIDER_PRESETS.filter((preset) => preset.wire === 'anthropic').map((preset) => preset.id);
    expect(anthropic).toEqual(['anthropic']);
  });

  it('gives every hosted provider a key link', () => {
    for (const preset of PROVIDER_PRESETS.filter((item) => !item.keyOptional)) {
      expect(preset.keyUrl, preset.id).toMatch(/^https:\/\//);
    }
  });

  it('returns undefined for unknown ids', () => {
    expect(presetFor('nope')).toBeUndefined();
  });
});

describe('createProvider', () => {
  it('uses the Anthropic protocol only for Anthropic', () => {
    const base = { baseUrl: 'https://x.test', model: 'm' };
    expect(createProvider({ ...base, providerId: 'anthropic', apiKey: 'k' })).toBeInstanceOf(AnthropicProvider);
    expect(createProvider({ ...base, providerId: 'gemini', apiKey: 'k' })).toBeInstanceOf(OpenAICompatibleProvider);
    expect(createProvider({ ...base, providerId: 'ollama' })).toBeInstanceOf(OpenAICompatibleProvider);
  });

  it('asks for an Anthropic key', () => {
    expect(() => createProvider({ providerId: 'anthropic', baseUrl: 'https://x.test', model: 'm' })).toThrow(/API key/);
  });
});
