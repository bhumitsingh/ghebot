/** What the chat should offer the user after a failed turn. */
export type ErrorAction = 'retry' | 'key' | 'settings';

export type ErrorKind =
  | 'missing-key'
  | 'auth'
  | 'rate-limit'
  | 'model'
  | 'bad-request'
  | 'server'
  | 'network'
  | 'stopped'
  | 'unknown';

export interface FriendlyError {
  kind: ErrorKind;
  title: string;
  detail: string;
  action: ErrorAction;
  /** The provider's own message, for the "Details" disclosure. */
  raw: string;
}

/** Pulls a readable message out of a provider's JSON error body, if there is one. */
function providerMessage(raw: string): string {
  const start = raw.indexOf('{');
  if (start === -1) return '';
  try {
    const body = JSON.parse(raw.slice(start)) as Record<string, unknown>;
    const error = body.error;
    if (typeof error === 'string') return error;
    if (error && typeof error === 'object' && typeof (error as { message?: unknown }).message === 'string') {
      return (error as { message: string }).message;
    }
    for (const key of ['message', 'detail', 'title']) {
      if (typeof body[key] === 'string') return body[key] as string;
    }
  } catch {
    // Not JSON; the raw text is shown instead.
  }
  return '';
}

/** Turns a raw error string from the main process into something a person can act on. */
export function describeError(raw: string): FriendlyError {
  const text = raw.trim() || 'Something went wrong.';
  const status = Number(/\((\d{3})\)/.exec(text)?.[1] ?? /\bstatus (\d{3})\b/i.exec(text)?.[1] ?? 0);
  const fromProvider = providerMessage(text);
  const make = (kind: ErrorKind, title: string, detail: string, action: ErrorAction): FriendlyError => ({
    kind,
    title,
    detail,
    action,
    raw: text,
  });

  if (/\babort(ed)?\b/i.test(text) && !status) return make('stopped', 'Stopped', 'You stopped this reply.', 'retry');
  if (/needs an API key|no API key|missing (an )?api key|api key (is )?required/i.test(text)) {
    return make('missing-key', 'Add an API key to start chatting', 'Your model provider needs a key before it can answer.', 'key');
  }
  if (status === 401 || status === 403 || /invalid (api )?key|unauthori[sz]ed|authentication/i.test(text)) {
    return make('auth', 'Your API key was rejected', fromProvider || 'The key may be wrong, expired, or not allowed to use this model.', 'key');
  }
  if (status === 429 || /rate limit|too many requests|quota/i.test(text)) {
    return make('rate-limit', 'Too many requests', fromProvider || 'The provider is rate-limiting you. Wait a moment, then try again.', 'retry');
  }
  if (status === 410 || /end of life|no longer available|deprecated model/i.test(text)) {
    return make('model', 'This model has been retired', fromProvider || 'Pick a current model in Settings.', 'settings');
  }
  if (status === 404 || /model .*not (found|exist)|unknown model/i.test(text)) {
    return make('model', "That model wasn't found", fromProvider || 'Check the model name and base URL in Settings.', 'settings');
  }
  if (status === 400 || status === 413 || status === 422) {
    return make('bad-request', 'The model rejected the request', fromProvider || 'The provider could not process this message.', 'retry');
  }
  if (status >= 500) {
    return make('server', 'The provider is having trouble', fromProvider || `It returned an error (${status}). Try again in a moment.`, 'retry');
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|ECONNRESET|ETIMEDOUT|EAI_AGAIN|network|socket hang up|timed? ?out/i.test(text)) {
    return make('network', "Can't reach the model provider", 'Check your internet connection and the base URL in Settings.', 'retry');
  }
  return make('unknown', 'Something went wrong', fromProvider || text, 'retry');
}
