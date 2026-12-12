import path from 'node:path';

/**
 * Resolves a model-supplied path against the workspace and rejects anything
 * that escapes it. This is the only way tools touch the filesystem.
 */
export function resolveInWorkspace(workspace: string, requested: unknown): string {
  if (typeof requested !== 'string' || requested.trim() === '') {
    throw new Error('A non-empty "path" argument is required.');
  }
  const root = path.resolve(workspace);
  const target = path.resolve(root, requested);
  const relative = path.relative(root, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Path "${requested}" is outside the workspace.`);
  }
  return target;
}
