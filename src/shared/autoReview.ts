/**
 * Auto-review rules: the user's own "Always allow" and "Ask first" rules for actions.
 * They only decide whether an action asks for approval. Deny rules, the denylist and
 * read-only mode still come first, and "Ask first" wins over "Always allow".
 */
export type AutoReviewTool = 'run_command' | 'write_file';
export type AutoReviewAction = 'allow' | 'ask';

export interface AutoReviewRule {
  id: string;
  tool: AutoReviewTool;
  /**
   * run_command: a program name (e.g. `npm`).
   * write_file: a path inside the workspace; a trailing `*` matches a prefix (e.g. `docs/*`).
   */
  pattern: string;
  action: AutoReviewAction;
}

export const AUTO_REVIEW_TOOLS: readonly AutoReviewTool[] = ['run_command', 'write_file'];
export const MAX_AUTO_REVIEW_RULES = 50;
export const MAX_RULE_PATTERN_LENGTH = 200;

export const AUTO_REVIEW_LABELS: Record<AutoReviewTool, string> = {
  run_command: 'Shell command',
  write_file: 'Write file',
};

const isTool = (value: unknown): value is AutoReviewTool => typeof value === 'string' && (AUTO_REVIEW_TOOLS as readonly string[]).includes(value);

/**
 * Why a rule cannot be saved, or null when it is fine. A shell rule names one program, so a
 * pattern with a space or slash could never match and would otherwise be dropped silently.
 */
export function ruleProblem(rule: Pick<AutoReviewRule, 'tool' | 'pattern'>): string | null {
  const pattern = rule.pattern.trim();
  if (rule.tool !== 'run_command' || !pattern) return null;
  if (/\s/.test(pattern)) return `"${pattern}" has a space. A shell rule matches one program name, like npm; it can't match arguments.`;
  if (/[/\\]/.test(pattern)) return `"${pattern}" has a slash. Use the program name alone, like python3, not a path.`;
  return null;
}

/** Keeps only well-formed rules, without duplicates, up to the cap. */
export function cleanRules(value: unknown): AutoReviewRule[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const rules: AutoReviewRule[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    if (!isTool(raw.tool) || (raw.action !== 'allow' && raw.action !== 'ask')) continue;
    const pattern = typeof raw.pattern === 'string' ? raw.pattern.trim().slice(0, MAX_RULE_PATTERN_LENGTH) : '';
    if (!pattern) continue;
    // A shell rule names one program, so it can't be confused with arguments.
    if (ruleProblem({ tool: raw.tool, pattern })) continue;
    const key = `${raw.tool}|${raw.action}|${pattern}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rules.push({ id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : key, tool: raw.tool, pattern, action: raw.action });
    if (rules.length >= MAX_AUTO_REVIEW_RULES) break;
  }
  return rules;
}

/** The patterns that count as a match for a path inside the workspace. */
export function pathMatches(pattern: string, relativePath: string): boolean {
  const normalised = relativePath.split('\\').join('/');
  if (pattern.endsWith('*')) return normalised.startsWith(pattern.slice(0, -1));
  return normalised === pattern;
}

/**
 * The action a rule set gives for one tool call, if any. `programs` is the program list for
 * shell commands (every program must match a rule) and `path` is the workspace-relative path. "Ask first" beats "Always allow" when both match.
 */
export function ruleFor(
  rules: readonly AutoReviewRule[],
  tool: AutoReviewTool,
  target: { programs?: string[]; path?: string },
): AutoReviewAction | undefined {
  const matching = rules.filter((rule) => rule.tool === tool && matchesTarget(rule, tool, target));
  if (matching.some((rule) => rule.action === 'ask')) return 'ask';
  if (matching.some((rule) => rule.action === 'allow')) {
    // A shell command is allowed only when every program in it is covered by an allow rule.
    if (tool === 'run_command') {
      const programs = target.programs ?? [];
      const allowed = programs.length > 0 && programs.every((program) => rules.some((rule) => rule.tool === tool && rule.action === 'allow' && rule.pattern === program));
      return allowed ? 'allow' : undefined;
    }
    return 'allow';
  }
  return undefined;
}

function matchesTarget(rule: AutoReviewRule, tool: AutoReviewTool, target: { programs?: string[]; path?: string }): boolean {
  if (tool === 'run_command') return (target.programs ?? []).includes(rule.pattern);
  return target.path !== undefined && pathMatches(rule.pattern, target.path);
}
