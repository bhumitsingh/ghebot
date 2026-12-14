import path from 'node:path';
import { ruleFor, type AutoReviewRule } from '../../shared/autoReview';
import type { PermissionMode } from '../../shared/types';
import { isExternalTool } from '../../shared/connections';

import { BUILTIN_DENIED_PROGRAMS } from '../../shared/denylist';

export { BUILTIN_DENIED_PROGRAMS };

/** Patterns that are refused anywhere in a command. */
const BUILTIN_DENIED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\brm\s+(-[a-zA-Z]*\s+)*-[a-zA-Z]*[rR][a-zA-Z]*\s+(-[a-zA-Z]+\s+)*(\/|~|\$HOME)(\s|\/?\*?$|\/?\s)/, reason: 'recursive delete of / or the home directory' },
  { pattern: /\bdd\b[^|;&]*\bof=\/dev\//, reason: 'writing directly to a device' },
  { pattern: />\s*\/dev\/(sd|nvme|hd|disk)/, reason: 'writing directly to a disk device' },
  { pattern: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, reason: 'fork bomb' },
  { pattern: /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da|k)?sh\b/, reason: 'piping a download straight into a shell' },
  { pattern: /\bchmod\s+(-[a-zA-Z]+\s+)*[0-7]*777\s+\/(\s|$)/, reason: 'making the root directory world-writable' },
];

export type CommandVerdict = { allowed: true; programs: string[] } | { allowed: false; reason: string };

/**
 * Splits a shell command into its simple commands (on ; && || | & and newlines)
 * and returns the program name of each, skipping leading VAR=value assignments.
 * This is a guard, not a shell parser: quoting tricks are caught by the denylist
 * patterns and, ultimately, by the approval prompt.
 */
export function programsIn(command: string): string[] {
  return command
    .split(/\|\||&&|[;|&\n]/)
    .map((segment) => segment.trim().split(/\s+/).filter(Boolean))
    .map((words) => {
      // Skip VAR=value assignments and wrappers (`env`, `nohup`, ...) that run the next word as the real program.
      const wrappers = ['env', 'command', 'exec', 'nohup', 'time', 'nice'];
      let index = 0;
      while (index < words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[index]) || wrappers.includes(words[index]))) index += 1;
      const word = words[index];
      return word ? word.replace(/^.*\//, '').replace(/^["']|["']$/g, '') : '';
    })
    .filter(Boolean);
}

/** Decides whether a command may be offered for approval at all. */
export function checkCommand(command: string, extraDenylist: string[] = []): CommandVerdict {
  const programs = programsIn(command);
  const deniedPrograms = new Set([...BUILTIN_DENIED_PROGRAMS, ...extraDenylist.filter((entry) => !/\s/.test(entry))]);
  for (const program of programs) {
    const base = program.replace(/\..*$/, ''); // mkfs.ext4 -> mkfs
    if (deniedPrograms.has(program) || deniedPrograms.has(base)) {
      return { allowed: false, reason: `"${program}" is on the denylist.` };
    }
  }
  for (const { pattern, reason } of BUILTIN_DENIED_PATTERNS) {
    if (pattern.test(command)) return { allowed: false, reason: `Blocked: ${reason}.` };
  }
  for (const phrase of extraDenylist.filter((entry) => /\s/.test(entry))) {
    if (command.includes(phrase)) return { allowed: false, reason: `Contains the denied phrase "${phrase}".` };
  }
  return { allowed: true, programs };
}

/** Tools that change the machine. Read-only mode refuses them outright. */
export const MUTATING_TOOLS = new Set(['write_file', 'run_command']);

/** `grantKey` null means "Allow in this chat" is not offered: the call asks every time. */
export type PolicyDecision = { action: 'refuse'; reason: string } | { action: 'run' } | { action: 'ask'; grantKey: string | null; scopeLabel: string };

/** Who is asking. The lead agent passes nothing; sub-agents name themselves. */
export interface PolicyOptions {
  /** Bot id. Command grants are kept per agent, so one bot's "allow npm" does not cover another. */
  agent?: string;
  /** The agent may only run commands `isReadOnlyCommand` accepts, and those run without asking. */
  readOnlyCommands?: boolean;
  /** The history holds file, page or command output, which could be trying to steer the agent. */
  untrustedContentSeen?: boolean;
  /** The user's Auto-review rules. Only decide whether to ask; they never override refusals. */
  rules?: AutoReviewRule[];
  /** The workspace folder, used to turn a file path into the form rules are written in. */
  workspace?: string;
}

/**
 * Applies the permission mode, the denylist and this chat's standing grants to one tool call.
 * `grants` holds the keys the user chose "Allow for this chat" for.
 */
export function decide(
  tool: string,
  args: Record<string, unknown>,
  mode: PermissionMode,
  denylist: string[],
  grants: ReadonlySet<string>,
  requiresApproval: boolean,
  options: PolicyOptions = {},
): PolicyDecision {
  if (!requiresApproval) return { action: 'run' };
  // Connection tools reach outside the workspace, so read-only mode refuses them too.
  if (mode === 'read-only' && (MUTATING_TOOLS.has(tool) || isExternalTool(tool))) {
    return { action: 'refuse', reason: 'The workspace is in read-only mode. Ask the user to change the permission mode in Settings.' };
  }

  if (tool === 'run_command') {
    const command = String(args.command ?? '');
    const verdict = checkCommand(command, denylist);
    if (!verdict.allowed) return { action: 'refuse', reason: verdict.reason };
    if (options.readOnlyCommands) {
      const readOnly = isReadOnlyCommand(command);
      return readOnly.ok ? { action: 'run' } : { action: 'refuse', reason: `Only read-only commands are allowed for this agent: ${readOnly.reason}` };
    }
    const reviewed = ruleFor(options.rules ?? [], 'run_command', { programs: verdict.programs });
    if (reviewed === 'allow') return { action: 'run' };
    // "Ask first" asks every time, so there is no chat grant to offer.
    if (reviewed === 'ask') return { action: 'ask', grantKey: null, scopeLabel: '' };
    // A chat grant covers one program. A command qualifies only if every program in it is granted.
    const prefix = options.agent ? `${options.agent}:` : '';
    const keys = verdict.programs.map((program) => `${prefix}run_command:${program}`);
    if (keys.length > 0 && keys.every((key) => grants.has(key))) return { action: 'run' };
    const first = verdict.programs[0] ?? 'this';
    return {
      action: 'ask',
      grantKey: `${prefix}run_command:${first}`,
      scopeLabel: verdict.programs.length > 1 ? `commands starting with ${first} (others still ask)` : `the ${first} command`,
    };
  }

  // Identity changes run without asking while the chat holds only the user's own words.
  // Once outside text is in the history, it might be what asked for the change, so ask.
  if (tool === 'update_identity') {
    if (!options.untrustedContentSeen || grants.has(tool)) return { action: 'run' };
    return { action: 'ask', grantKey: tool, scopeLabel: 'identity changes' };
  }

  if (tool === 'write_file') {
    const relative = workspaceRelative(options.workspace, args.path);
    const reviewed = ruleFor(options.rules ?? [], 'write_file', { path: relative });
    if (reviewed === 'allow') return { action: 'run' };
    if (reviewed === 'ask' && relative !== undefined) {
      // The grant covers this one file only, never the general write_file grant.
      const key = fileGrantKey(relative);
      if (grants.has(key)) return { action: 'run' };
      return { action: 'ask', grantKey: key, scopeLabel: 'this file' };
    }
  }

  // File-write grants are shared by every agent in the chat (spec decision D6).
  if (tool === 'write_file' && mode === 'auto-edit') return { action: 'run' };
  // Connection tools reach outside services with arguments the model wrote, so every call asks.
  if (isExternalTool(tool)) return { action: 'ask', grantKey: null, scopeLabel: '' };
  if (grants.has(tool)) return { action: 'run' };
  return { action: 'ask', grantKey: tool, scopeLabel: tool === 'write_file' ? 'all file writes' : `all ${tool} calls` };
}

/** A path as the Auto-review rules write it: relative, with forward slashes. Unknown inputs give undefined. */
function workspaceRelative(workspace: string | undefined, requested: unknown): string | undefined {
  if (typeof requested !== 'string' || !requested.trim()) return undefined;
  const normalised = requested.split('\\').join('/').replace(/^\.\//, '');
  if (!workspace) return normalised;
  const relative = path.relative(path.resolve(workspace), path.resolve(workspace, normalised)).split(path.sep).join('/');
  return relative.startsWith('..') || path.isAbsolute(relative) ? undefined : relative;
}

/** The chat grant for one file an "Ask first" rule matched. */
export function fileGrantKey(relativePath: string): string {
  return `write_file:file:${relativePath}`;
}

// ---------- Read-only command check ----------

export type ReadOnlyVerdict = { ok: true } | { ok: false; reason: string };

/**
 * Programs that only read, and the arguments that would make them write or run something else.
 * `null` means no extra arguments are banned.
 */
const READ_ONLY_PROGRAMS: Record<string, RegExp | null> = {
  ls: null,
  cat: null,
  head: null,
  tail: /^(-f|-F|--follow)/,
  wc: null,
  file: null,
  stat: null,
  du: null,
  pwd: null,
  echo: null,
  grep: null,
  rg: /^--pre(=|$)/,
  find: /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/,
  tree: /^(-o|--output)/,
  diff: null,
  which: null,
};

/** git subcommands that only read, and arguments that would make them write or run something. */
const READ_ONLY_GIT: Record<string, RegExp | null> = {
  status: null,
  log: /^--output(=|$)|^--ext-diff$/,
  diff: /^--output(=|$)|^--ext-diff$/,
  show: /^--output(=|$)|^--ext-diff$/,
  blame: null,
  'rev-parse': null,
  'ls-files': null,
  grep: /^(-O|--open-files-in-pager)/,
};

/** Splits a command on shell operators outside quotes. Returns null if it uses a construct we refuse. */
function splitCommand(command: string): { segments: string[][] } | { reason: string } {
  if (/\$\(|`|<\(|>\(/.test(command)) return { reason: 'command substitution is not allowed' };
  // Discarding output is harmless; strip these before looking for other redirects.
  const text = command.replace(/\s(?:[12]|&)?>\s*\/dev\/null\b/g, ' ').replace(/\s2>&1\b/g, ' ');

  const segments: string[][] = [];
  let words: string[] = [];
  let word = '';
  let quote: '"' | "'" | null = null;
  let hasWord = false;
  const endWord = () => {
    if (hasWord) words.push(word);
    word = '';
    hasWord = false;
  };
  const endSegment = () => {
    endWord();
    if (words.length) segments.push(words);
    words = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote) {
      if (char === quote) quote = null;
      else word += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      hasWord = true;
    } else if (char === '\\') {
      return { reason: 'backslash escapes are not allowed' };
    } else if (char === '>' || char === '<') {
      return { reason: 'redirecting input or output is not allowed' };
    } else if (char === '&') {
      if (text[i + 1] !== '&') return { reason: 'running commands in the background is not allowed' };
      i += 1;
      endSegment();
    } else if (char === '|' || char === ';' || char === '\n') {
      if (char === '|' && text[i + 1] === '|') i += 1;
      endSegment();
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      word += char;
      hasWord = true;
    }
  }
  if (quote) return { reason: 'unbalanced quotes' };
  endSegment();
  return { segments };
}

function checkSegment(words: string[]): ReadOnlyVerdict {
  const [program, ...args] = words;
  if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(program)) return { ok: false, reason: 'setting environment variables is not allowed' };
  if (program.includes('/')) return { ok: false, reason: `run "${program.replace(/^.*\//, '')}" by name, not by path` };

  if (program === 'env') return args.length === 0 ? { ok: true } : { ok: false, reason: '"env" may only be run without arguments' };

  if (program === 'git') {
    const [sub, ...rest] = args.filter((arg) => arg !== '--no-pager');
    if (!sub || sub.startsWith('-')) return { ok: false, reason: 'git options before the subcommand are not allowed' };
    if (sub === 'branch') {
      const listing = rest.every((arg) => /^(-a|-r|-v|-vv|--all|--remotes|--list|--show-current|--merged|--no-merged|--contains|--sort=.*|--format=.*)$/.test(arg));
      return listing ? { ok: true } : { ok: false, reason: '"git branch" may only list branches' };
    }
    if (!(sub in READ_ONLY_GIT)) return { ok: false, reason: `"git ${sub}" is not a read-only git command` };
    const banned = READ_ONLY_GIT[sub];
    const bad = banned && rest.find((arg) => banned.test(arg));
    return bad ? { ok: false, reason: `"git ${sub} ${bad}" can write files or run programs` } : { ok: true };
  }

  if (program === 'npm') {
    const [sub, ...rest] = args;
    if (sub === 'ls' || sub === 'list' || sub === 'outdated' || sub === 'view' || sub === 'info') return { ok: true };
    if (sub === 'audit') return rest.includes('fix') ? { ok: false, reason: '"npm audit fix" changes files' } : { ok: true };
    return { ok: false, reason: sub ? `"npm ${sub}" is not a read-only npm command` : '"npm" needs a read-only subcommand' };
  }

  if (!(program in READ_ONLY_PROGRAMS)) return { ok: false, reason: `"${program}" is not on the read-only list` };
  const banned = READ_ONLY_PROGRAMS[program];
  const bad = banned && args.find((arg) => banned.test(arg));
  return bad ? { ok: false, reason: `"${program} ${bad}" can write files, run programs, or never finish` } : { ok: true };
}

/**
 * Decides whether a command only reads. Rules only, no model: it fails closed, so anything
 * it does not understand is rejected. It narrows what an agent may run; it never overrides
 * the denylist or read-only mode, which `decide()` applies first.
 *
 * It judges the command, not the repository: a hostile repo's own git config can still run
 * programs during `git status`. Per-bot sandboxes (spec Phase 2) cover that.
 */
export function isReadOnlyCommand(command: string): ReadOnlyVerdict {
  if (!command.trim()) return { ok: false, reason: 'the command is empty' };
  const split = splitCommand(command);
  if ('reason' in split) return { ok: false, reason: split.reason };
  for (const words of split.segments) {
    const verdict = checkSegment(words);
    if (!verdict.ok) return verdict;
  }
  return { ok: true };
}
