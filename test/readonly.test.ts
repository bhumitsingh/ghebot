import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listFilesTool } from '../src/main/tools/files';
import { decide, isReadOnlyCommand } from '../src/main/tools/policy';

describe('isReadOnlyCommand', () => {
  it.each([
    'ls -la src',
    'cat package.json',
    'head -n 20 README.md',
    'wc -l src/main/*.ts',
    'grep -rn "TODO|FIXME" src',
    "rg 'a > b' src",
    'find . -name "*.ts" -type f',
    'git status',
    'git --no-pager log --oneline -20',
    'git diff HEAD~1 -- src/main/agent.ts',
    'git show HEAD:package.json',
    'git branch -a',
    'git branch --show-current',
    'git ls-files | wc -l',
    'npm ls --depth=0',
    'npm outdated',
    'npm audit',
    'git status && git diff --stat',
    'ls missing 2>/dev/null || echo none',
    'git log 2>&1 | head',
    'env',
  ])('accepts %s', (command) => {
    expect(isReadOnlyCommand(command)).toEqual({ ok: true });
  });

  it.each([
    ['echo hi > out.txt', 'redirect'],
    ['cat a >> b', 'redirect'],
    ['sort < in.txt', 'redirect'],
    ['ls | tee list.txt', 'read-only list'],
    ['echo $(rm -rf src)', 'substitution'],
    ['echo `whoami`', 'substitution'],
    ['diff <(ls a) <(ls b)', 'substitution'],
    ['sleep 100 &', 'background'],
    ['find . -name "*.tmp" -delete', 'find -delete'],
    ['find . -exec rm {} ;', 'find -exec'],
    ["sed -i 's/a/b/' file", 'read-only list'],
    ['rm -rf build', 'read-only list'],
    ['git push --force', 'git push'],
    ['git commit -am x', 'git commit'],
    ['git checkout main', 'git checkout'],
    ['git branch -D feature', 'git branch'],
    ['git branch new-branch', 'git branch'],
    ['git -c core.pager=sh log', 'git options'],
    ['git log --output=/tmp/x', '--output'],
    ['git diff --ext-diff', '--ext-diff'],
    ['npm install left-pad', 'npm install'],
    ['npm audit fix', 'audit fix'],
    ['npm run build', 'npm run'],
    ['npm', 'subcommand'],
    ['rg --pre ./evil.sh x', '--pre'],
    ['tree -o out.txt', 'tree -o'],
    ['tail -f log.txt', 'tail -f'],
    ['./ls', 'by name'],
    ['/bin/ls', 'by name'],
    ['LD_PRELOAD=x.so ls', 'environment'],
    ['env rm -rf x', 'env'],
    ['xargs rm < list', 'redirect'],
    ['ls; rm -rf src', 'read-only list'],
    ['ls \; rm x', 'backslash'],
    ['cat "unterminated', 'quotes'],
    ['   ', 'empty'],
  ])('rejects %s', (command) => {
    const verdict = isReadOnlyCommand(command);
    expect(verdict.ok).toBe(false);
  });

  it('explains why a command was rejected', () => {
    expect(isReadOnlyCommand('git push')).toEqual({ ok: false, reason: '"git push" is not a read-only git command' });
    expect(isReadOnlyCommand('echo hi > out')).toEqual({ ok: false, reason: 'redirecting input or output is not allowed' });
  });
});

describe('decide with agent options', () => {
  const run = (command: string) => ({ command });

  it('runs read-only commands without asking for a read-only agent', () => {
    expect(decide('run_command', run('git log -5'), 'ask', [], new Set(), true, { agent: 'reviewer', readOnlyCommands: true })).toEqual({ action: 'run' });
  });

  it('refuses other commands for a read-only agent, even with a grant', () => {
    const decision = decide('run_command', run('npm install x'), 'ask', [], new Set(['reviewer:run_command:npm', 'run_command:npm']), true, {
      agent: 'reviewer',
      readOnlyCommands: true,
    });
    expect(decision).toMatchObject({ action: 'refuse' });
    expect(decision.action === 'refuse' && decision.reason).toContain('read-only commands');
  });

  it('still applies the denylist and read-only mode first', () => {
    expect(decide('run_command', run('ls'), 'ask', ['ls'], new Set(), true, { readOnlyCommands: true })).toMatchObject({ action: 'refuse', reason: '"ls" is on the denylist.' });
    expect(decide('run_command', run('ls'), 'read-only', [], new Set(), true, { readOnlyCommands: true })).toMatchObject({ action: 'refuse' });
  });

  it('keys command grants per agent', () => {
    const asked = decide('run_command', run('npm test'), 'ask', [], new Set(), true, { agent: 'coder' });
    expect(asked).toMatchObject({ action: 'ask', grantKey: 'coder:run_command:npm' });
    // The coder's grant does not cover the lead or another bot...
    const grants = new Set(['coder:run_command:npm']);
    expect(decide('run_command', run('npm publish'), 'ask', [], grants, true)).toMatchObject({ action: 'ask' });
    expect(decide('run_command', run('npm publish'), 'ask', [], grants, true, { agent: 'researcher' })).toMatchObject({ action: 'ask' });
    // ...but does cover the coder.
    expect(decide('run_command', run('npm test'), 'ask', [], grants, true, { agent: 'coder' })).toEqual({ action: 'run' });
  });

  it('keeps the lead on the old grant keys', () => {
    expect(decide('run_command', run('npm test'), 'ask', [], new Set(), true)).toMatchObject({ grantKey: 'run_command:npm' });
  });

  it('shares file-write grants across agents', () => {
    expect(decide('write_file', { path: 'a', content: '' }, 'ask', [], new Set(['write_file']), true, { agent: 'coder' })).toEqual({ action: 'run' });
  });
});

describe('list_files', () => {
  const ctx = (workspace: string) => ({ workspace, signal: new AbortController().signal, exec: async () => '' });

  async function workspace() {
    const root = await mkdtemp(path.join(os.tmpdir(), 'list-files-'));
    await mkdir(path.join(root, 'src/deep/deeper/deepest'), { recursive: true });
    await mkdir(path.join(root, 'node_modules/pkg'), { recursive: true });
    await writeFile(path.join(root, 'README.md'), '');
    await writeFile(path.join(root, 'src/a.ts'), '');
    await writeFile(path.join(root, 'src/deep/deeper/deepest/z.ts'), '');
    await writeFile(path.join(root, 'node_modules/pkg/index.js'), '');
    await symlink('/etc', path.join(root, 'link'));
    return root;
  }

  it('lists one level, folders first, marking folders and symlinks', async () => {
    const root = await workspace();
    expect(await listFilesTool.run({}, ctx(root))).toBe(['node_modules/', 'src/', 'link@', 'README.md'].join('\n'));
  });

  it('goes deeper on request, but not into node_modules or past depth 3', async () => {
    const root = await workspace();
    const output = await listFilesTool.run({ depth: 10 }, ctx(root));
    expect(output).toContain('src/deep/deeper/');
    expect(output).toContain('node_modules/ (not expanded)');
    expect(output).not.toContain('pkg');
    expect(output).not.toContain('deepest');
  });

  it('lists a subfolder relative to the workspace', async () => {
    const root = await workspace();
    expect(await listFilesTool.run({ path: 'src' }, ctx(root))).toBe(['src/deep/', 'src/a.ts'].join('\n'));
  });

  it('refuses paths outside the workspace and does not follow symlinks', async () => {
    const root = await workspace();
    await expect(listFilesTool.run({ path: '..' }, ctx(root))).rejects.toThrow('outside the workspace');
    expect(await listFilesTool.run({ depth: 3 }, ctx(root))).not.toContain('passwd');
  });

  it('caps output', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'list-many-'));
    await Promise.all(Array.from({ length: 520 }, (_, i) => writeFile(path.join(root, `f${String(i).padStart(3, '0')}`), '')));
    const output = String(await listFilesTool.run({}, ctx(root)));
    expect(output.split('\n')).toHaveLength(501);
    expect(output).toContain('[stopped at 500 entries]');
  });

  it('needs no approval', () => {
    expect(listFilesTool.requiresApproval).toBe(false);
  });
});
