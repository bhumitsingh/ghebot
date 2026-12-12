import { promises as fs } from 'node:fs';
import path from 'node:path';
import { resolveInWorkspace } from './paths';
import type { AgentTool } from './types';

const MAX_READ_BYTES = 200_000;

export const readFileTool: AgentTool = {
  spec: {
    name: 'read_file',
    description: 'Read a UTF-8 text file inside the workspace. Returns at most 200 KB.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Path relative to the workspace root.' } },
      required: ['path'],
    },
  },
  requiresApproval: false,
  describe: (args) => ({ tool: 'read_file', summary: `Read ${String(args.path)}`, detail: '' }),
  async run(args, ctx) {
    const target = resolveInWorkspace(ctx.workspace, args.path);
    const stat = await fs.stat(target);
    if (!stat.isFile()) throw new Error('Not a regular file.');
    const buffer = await fs.readFile(target);
    const text = buffer.subarray(0, MAX_READ_BYTES).toString('utf8');
    return buffer.length > MAX_READ_BYTES ? `${text}\n[truncated at 200 KB]` : text;
  },
};

export const writeFileTool: AgentTool = {
  spec: {
    name: 'write_file',
    description: 'Create or overwrite a UTF-8 text file inside the workspace. The user must approve each write.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path relative to the workspace root.' },
        content: { type: 'string', description: 'Full new file content.' },
      },
      required: ['path', 'content'],
    },
  },
  requiresApproval: true,
  describe(args, ctx) {
    const target = resolveInWorkspace(ctx.workspace, args.path);
    const content = String(args.content ?? '');
    return {
      tool: 'write_file',
      summary: `Write ${path.relative(ctx.workspace, target)} (${content.length} chars)`,
      detail: content.slice(0, 4000),
    };
  },
  async run(args, ctx) {
    const target = resolveInWorkspace(ctx.workspace, args.path);
    const content = String(args.content ?? '');
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, 'utf8');
    return `Wrote ${content.length} characters to ${path.relative(ctx.workspace, target)}.`;
  },
};

const MAX_LIST_ENTRIES = 500;
const MAX_LIST_DEPTH = 3;
/** Listed but never expanded: huge, and rarely what the model is looking for. */
const UNEXPANDED_DIRS = new Set(['.git', 'node_modules']);

export const listFilesTool: AgentTool = {
  spec: {
    name: 'list_files',
    description:
      'List files and folders inside the workspace. Folders end with "/", symlinks with "@". ' +
      `Use depth to look inside subfolders (1 to ${MAX_LIST_DEPTH}). Returns at most ${MAX_LIST_ENTRIES} entries.`,
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Folder relative to the workspace root. Defaults to the root.' },
        depth: { type: 'number', description: `How many levels to list, 1 to ${MAX_LIST_DEPTH}. Defaults to 1.` },
      },
    },
  },
  requiresApproval: false,
  describe: (args) => ({ tool: 'list_files', summary: `List ${String(args.path ?? '.')}`, detail: '' }),
  async run(args, ctx) {
    const root = resolveInWorkspace(ctx.workspace, typeof args.path === 'string' && args.path.trim() ? args.path : '.');
    if (!(await fs.stat(root)).isDirectory()) throw new Error('Not a folder.');
    const depth = Math.min(MAX_LIST_DEPTH, Math.max(1, Math.floor(Number(args.depth) || 1)));
    const lines: string[] = [];
    let truncated = false;

    const walk = async (folder: string, level: number): Promise<void> => {
      const entries = await fs.readdir(folder, { withFileTypes: true });
      // Folders first, then files, each alphabetical, so output is stable.
      entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
      for (const entry of entries) {
        if (ctx.signal.aborted) return;
        if (lines.length >= MAX_LIST_ENTRIES) {
          truncated = true;
          return;
        }
        const full = path.join(folder, entry.name);
        const relative = path.relative(ctx.workspace, full);
        if (entry.isSymbolicLink()) {
          lines.push(`${relative}@`);
        } else if (entry.isDirectory()) {
          const expand = level < depth && !UNEXPANDED_DIRS.has(entry.name);
          lines.push(`${relative}/${UNEXPANDED_DIRS.has(entry.name) && level < depth ? ' (not expanded)' : ''}`);
          if (expand) await walk(full, level + 1);
        } else {
          lines.push(relative);
        }
      }
    };

    await walk(root, 1);
    if (lines.length === 0) return '(empty folder)';
    return truncated ? `${lines.join('\n')}\n[stopped at ${MAX_LIST_ENTRIES} entries]` : lines.join('\n');
  },
};

export const fileTools: AgentTool[] = [readFileTool, listFilesTool, writeFileTool];
