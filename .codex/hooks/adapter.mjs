// Preflight edits, then check the resulting files without running project scripts.
// Never evaluate the incoming command or echo the event (it can contain secrets).
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateFile } from '../../tools/check-site.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0' };

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function checkout(cwd) {
  return realpathSync(git(cwd, 'rev-parse', '--show-toplevel').trimEnd());
}

function requireTask(cwd) {
  const [dir,common] = git(root,'rev-parse','--path-format=absolute','--git-dir','--git-common-dir').trimEnd().split('\n');
  if (dir===common) throw Error('Use a linked worktree for edits. The main checkout is read-only.');
  const branch = git(root,'branch','--show-current').trim();
  if (!branch || branch==='main') throw Error('Use a named task branch');
  try { execFileSync(join(root,'.githooks/check-branch-name'),[branch],{cwd,stdio:'pipe'}); }
  catch { throw Error('Invalid task branch or missing branch checker'); }
}

// Patch headers are unprefixed. Hunk content, even a literal "*** Delete File:",
// has a leading space, plus or minus. A move affects both source and destination.
function patchPaths(command) {
  const paths = [];
  const lines = command.trim().split(/\r?\n/);
  if (lines.shift() !== '*** Begin Patch' || lines.pop() !== '*** End Patch') {
    throw new Error('Unrecognized patch envelope');
  }
  for (const line of lines) {
    if (!line.startsWith('*** ') || line === '*** End of File') continue;
    const match = /^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/.exec(line);
    if (!match || !match[1].trim() || match[1] !== match[1].trim()) {
      throw new Error('Ambiguous patch header');
    }
    paths.push(match[1]);
  }
  if (!paths.length) throw new Error('No patch targets');
  return paths;
}

function checkedPath(cwd, path) {
  const file = resolve(cwd, path);
  const parts = relative(root, file).split(sep);
  if (!parts[0] || path.split(sep).includes('..') || parts[0] === '..' || parts.includes('.git') || /[\r\n\0]/.test(path)) {
    throw new Error('Keep edits in this checkout and outside Git metadata');
  }
  // Avoid resolving through an ignored symlink into a different checkout.
  let parent = root;
  for (const part of parts) {
    const target = join(parent, part);
    const entry = lstatSync(target, { throwIfNoEntry: false });
    if (!entry) break;
    if (entry.isSymbolicLink()) throw new Error('Edit the canonical file, not a symlink');
    if (entry.isDirectory()) parent = target;
  }
  if (checkout(parent) !== root) throw new Error('Open the target worktree as the workspace first');
  return file;
}

function guardShell(cwd, command) {
  if (/\s--no-(?:verify|gpg-sign)\b|commit\.gpgsign=false|core\.hooksPath=|GIT_(?:WORK_TREE|DIR|CONFIG|INDEX_FILE)=/i.test(command))
    throw Error('Keep Git hooks, checkout and signing enabled');
  const mutation = /\bgit\s+(?:[^\n;&|]*\s)?(?:add|am|apply|checkout|cherry-pick|clean|commit|merge|mv|pull|push|rebase|reset|restore|revert|rm|stash|switch|update-ref|worktree\s+(?:add|remove|move|prune))(?=\s|$)/;
  const publishing = /\bgh\s+(?:pr|issue)\s+(?:create|edit|close|merge|comment)\b/;
  if (mutation.test(command) || publishing.test(command) || /\bgit\s+branch\s+(?!-+(?:show-current|list|all|verbose|v+|a)\b)/.test(command)) {
    if (/\bgit\s+-|\bcd\s|[;&|\n]/.test(command) || cwd!==root)
      throw Error('Run Git changes separately at the task root');
    requireTask(cwd);
  }
  if (/(?:^|[;&|\s])(?:tee|touch|mv|cp|rm|truncate|apply_patch|sed\s+-i)\s|>{1,2}\s*(?![>&\s]|\/dev\/null)/.test(command))
    requireTask(cwd);
}

function dirtyPaths() {
  return git(root, 'status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all')
    .split('\0').filter(Boolean).map(row => row.slice(3));
}

function validate(files) {
  const errors = [];
  for (const file of files) {
    const path = relative(root,file);
    try { validateFile(root,path); }
    catch (error) { errors.push(path+' — '+error.message); }
  }
  if (errors.length) throw Error(errors.join('\n'));
}

function run(event) {
  const cwd = realpathSync(event.cwd);
  if (checkout(cwd) !== root) throw new Error('Hook and session belong to different checkouts');
  const pre = event.hook_event_name === 'PreToolUse';
  if (!pre && event.hook_event_name !== 'PostToolUse') throw new Error('Unexpected hook event');
  const command = event.tool_input?.command;
  if (typeof command !== 'string' || !command.trim()) throw new Error('Missing tool command');
  if (event.tool_name === 'Bash') {
    if (pre) return guardShell(cwd, command);
    try {
      validate(dirtyPaths().map(path => checkedPath(root, path)));
    } catch (error) {
      // A blocking PostToolUse replaces stdout. Keep the output of inspection
      // commands available so the agent can diagnose an existing failure.
      if (!/^(?:cat|rg|grep|head|tail|ls|git (?:status|diff|log|show))\b[^;&|<>\n]*$/.test(command)) throw error;
      console.log(JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: error.message },
      }));
    }
    return;
  }
  if (event.tool_name !== 'apply_patch') throw new Error('Unexpected tool name');
  const files = new Set(patchPaths(command).map(path => checkedPath(cwd, path)));
  if (pre) {
    for (const file of files) {
      const path = relative(root,file);
      if (/^(?:\.worktrees|node_modules|\.aws)(?:\/|$)|(?:^|\/)(?:\.env(?!\.example$)|\.dev\.vars|\.ssh|credentials\.json)|\.(pem|key|p12)$/i.test(path))
        throw Error('Protected path');
      if (!path.startsWith('artifacts/')) requireTask(cwd);
    }
  } else validate(files);
}

try {
  const input = readFileSync(0, 'utf8');
  let event;
  try { event = JSON.parse(input); } catch { throw new Error('Invalid hook JSON'); }
  run(event);
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
