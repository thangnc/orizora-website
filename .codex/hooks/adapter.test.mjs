// Run with node --test .codex/hooks/adapter.test.mjs. Requires Git 2.42+,
// a POSIX shell and Node. Test payloads are data and are never executed.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const hooks = JSON.parse(readFileSync(join(root, '.codex/hooks.json'))).hooks;
const artifacts = join(root, 'artifacts');
mkdirSync(artifacts, { recursive: true });
const fixture = mkdtempSync(join(artifacts, 'codex hooks '));
after(() => rmSync(fixture, { recursive: true, force: true }));
const main = join(fixture, 'main');
const linked = join(fixture, 'linked');
const invalid = join(fixture, 'invalid');
const git = (...args) => execFileSync('git', args, { cwd: fixture, stdio: 'pipe' });

function write(file, content) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, { mode: 0o755 });
}

git('init', '-q', '--initial-branch=main', main);
for (const [dir, branch] of [[linked, 'fix/sample'], [invalid, 'worktree-sample']]) {
  git('-C', main, 'worktree', 'add', '--orphan', '-b', branch, dir);
}
for (const dir of [main, linked, invalid]) {
  for (const path of ['.githooks', '.codex/hooks/adapter.mjs', 'tools/check-site.mjs','tools/agent/commands.mjs', 'tools/paths.mjs']) {
    cpSync(join(root, path), join(dir, path), { recursive: true });
  }
  write(join(dir, '.gitignore'), 'artifacts/\nnode_modules/\n');
}

function invoke(cwd, event, tool, command, expected = 0) {
  const [{ matcher, hooks: [handler] }] = hooks[event];
  assert.match(tool, new RegExp(matcher));
  const input = JSON.stringify({ cwd, hook_event_name: event, tool_name: tool, tool_input: { command } });
  const result = spawnSync('sh', ['-c', handler.command], { cwd, input, encoding: 'utf8' });
  assert.equal(result.status, expected, result.stderr || 'unexpected hook result');
  return result.stderr;
}

const patch = headers => '*** Begin Patch\n' + headers + '\n*** End Patch';
const pre = (cwd, headers, status) => invoke(cwd, 'PreToolUse', 'apply_patch', patch(headers), status);
const bash = (cwd, command, status) => invoke(cwd, 'PreToolUse', 'Bash', command, status);
const post = (cwd, headers, status) => invoke(cwd, 'PostToolUse', 'apply_patch', patch(headers), status);

test('main checkout refuses a mixed patch even when its first file is ignored', () => {
  pre(main, '*** Add File: artifacts/log.txt\n+log');
  assert.match(pre(main, '*** Add File: artifacts/log.txt\n+log\n*** Delete File: guide.md', 2), /main checkout/);
  pre(main, '*** Update File: artifacts/log.txt\n*** Move to: guide.md', 2);
  pre(linked, '*** Add File: guide.md\n+*** Delete File: not-a-header');
});

test('reject malformed, outside, symlink and Git metadata targets', t => {
  symlinkSync(main, join(linked, 'outside'));
  t.after(()=>rmSync(join(linked,'outside')));
  for (const path of ['../main/x', join(main, 'x'), 'outside/x', '.git/config', '.env.local', '.aws/config', 'secrets.key']) {
    pre(linked, '*** Add File: ' + path + '\n+x', 2);
  }
  invoke(linked, 'PreToolUse', 'apply_patch', 'unknown', 2);
  invoke(linked, 'PreToolUse', 'apply_patch', patch('*** Unknown: x'), 2);
});

test('shared Git guards run before Bash and recognize the checkout', () => {
  bash(main, 'git status --short');
  bash(main, 'git --no-optional-locks status --short --branch');
  bash(main, 'git switch main', 2);
  bash(main, 'echo text > guide.md', 2);
  bash(linked, 'git -C "' + main + '" add guide.md', 2);
  bash(linked, 'git commit -m sample');
  bash(linked, 'git commit --no-verify', 2);
  bash(linked, 'git -c commit.gpgsign=false commit', 2);
  bash(linked, 'git push origin HEAD && git status', 2);
  for (const command of ['git commit', 'git push', 'gh pr create']) {
    assert.match(bash(invalid, command, 2), /branch|Branch/);
  }
});

test('post hooks check patch moves, deletes, dirty shell output and never print secrets', () => {
  write(join(linked,'public/index.html'), '<html><img src="photo"></html>');
  write(join(linked,'public/data.json'), '{"hidden": "do not echo",');
  const result = post(join(linked,'public'), '*** Update File: index.html\n*** Update File: old.json\n*** Move to: data.json', 2);
  assert.match(result,/title/);
  assert.match(result,/Invalid JSON/);
  assert.doesNotMatch(result,/do not echo/);
  post(linked,'*** Delete File: old.json');
  assert.match(invoke(linked,'PostToolUse','Bash','example',2),/Invalid JSON/);
  invoke(linked,'PostToolUse','Bash','git status');
  write(join(linked,'public/data.json'),'{}');
  const page = '<html lang="en"><title>Home</title><meta name="viewport" content="width=device-width"><img src="photo"';
  write(join(linked,'public/index.html'),page+'>');
  assert.match(post(linked,'*** Update File: public/index.html',2),/alt/);
  write(join(linked,'public/index.html'),page+' alt="">');
  invoke(linked,'PostToolUse','Bash','example');
});
