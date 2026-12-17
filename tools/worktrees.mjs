// Manage one isolated checkout per task from the main clone.
import { execFileSync } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './paths.mjs';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trimEnd();
const stat = path => lstatSync(path, { throwIfNoEntry: false });
const common = git(ROOT, 'rev-parse', '--path-format=absolute', '--git-common-dir');
const main = dirname(common);
const pool = join(main, '.worktrees');
const base = 'refs/remotes/origin/main';

function taskPath(name) {
  if (typeof name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
    throw new Error('Expected a ticket number and kebab-case slug, or a slug for unticketed work.');
  }
  const parent = stat(pool);
  if (parent && !parent.isDirectory()) throw new Error('Expected a real .worktrees directory.');
  return join(pool, name);
}

function refresh() {
  git(main, 'fetch', '--quiet', 'origin', 'refs/heads/main:' + base);
}

function create(name, type) {
  const dir = taskPath(name);
  if (stat(dir)) throw new Error('Worktree path already exists: ' + dir);
  const branch = type + '/' + name;
  execFileSync(join(main, '.githooks/check-branch-name'), [branch]);
  refresh();
  git(main, 'worktree', 'add', '--quiet', '--no-track', '-b', branch, dir, base);
  console.log(dir);
}

// Git would silently discard ignored evidence, local settings and secrets.
function hasLocalFiles(dir) {
  return git(dir, 'status', '--porcelain', '--ignored', '--untracked-files=normal') !== '';
}

function remove(dir) {
  const name = basename(dir);
  if (dir !== taskPath(name) || !stat(dir)?.isDirectory() || realpathSync(dir) !== dir ||
      git(dir, 'rev-parse', '--show-toplevel') !== dir ||
      git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir') !== common) {
    throw new Error('Expected a linked checkout of this repository directly inside .worktrees.');
  }
  const branch = git(dir, 'branch', '--show-current');
  if (!branch.endsWith('/' + name)) throw new Error('Unexpected worktree branch');
  execFileSync(join(main, '.githooks/check-branch-name'), [branch]);
  if (hasLocalFiles(dir)) {
    throw new Error('Preserve local changes and ignored files before removing ' + dir);
  }
  refresh();
  if (git(dir, 'rev-list', '--max-count=1', base + '..HEAD')) {
    throw new Error('Keeping worktree because origin/main does not contain ' + branch);
  }
  git(main, 'worktree', 'remove', dir);
}

function run(args) {
  if (ROOT !== main) throw new Error('Manage task worktrees from the main checkout.');
  const [action, arg, name] = args;
  if (args.length === 3 && action === 'create') return create(name, arg);
  if (args.length === 2 && action === 'remove') return remove(taskPath(arg));
  throw new Error('Usage: node tools/worktrees.mjs create <type> <name> | remove <name>');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
