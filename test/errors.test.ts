import { describe, expect, it } from 'vitest';
import { describeError } from '../src/shared/errors';

describe('describeError', () => {
  it('asks for a key when none is set', () => {
    const error = describeError('Anthropic needs an API key. Add it in Settings.');
    expect(error.kind).toBe('missing-key');
    expect(error.action).toBe('key');
  });

  it('treats 401 and 403 as a rejected key and shows the provider message', () => {
    const error = describeError('Model request failed (401): {"error":{"message":"Invalid API key provided"}}');
    expect(error.kind).toBe('auth');
    expect(error.action).toBe('key');
    expect(error.detail).toBe('Invalid API key provided');
    expect(describeError('Model request failed (403): forbidden').kind).toBe('auth');
  });

  it('reads flat JSON bodies like NIM sends', () => {
    expect(describeError('Model request failed (404): {"detail":"Function not found for account"}').detail).toBe('Function not found for account');
  });

  it('classifies rate limits, missing models, server and network errors', () => {
    expect(describeError('Model request failed (429): slow down').kind).toBe('rate-limit');
    expect(describeError('Model request failed (404): nope').action).toBe('settings');
    expect(describeError('Model request failed (503): ').kind).toBe('server');
    expect(describeError('fetch failed (getaddrinfo ENOTFOUND api.example.com)').kind).toBe('network');
  });

  it('sends retired models to settings', () => {
    const error = describeError('Model request failed (410): {"status":410,"title":"Gone","detail":"The model has reached its end of life"}');
    expect(error.kind).toBe('model');
    expect(error.action).toBe('settings');
    expect(error.detail).toBe('The model has reached its end of life');
  });

  it('recognises a stopped reply', () => {
    expect(describeError('This operation was aborted').kind).toBe('stopped');
  });

  it('falls back to the raw text', () => {
    const error = describeError('Something odd happened');
    expect(error.kind).toBe('unknown');
    expect(error.detail).toBe('Something odd happened');
  });
});
