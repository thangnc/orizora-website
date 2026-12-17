// Process helpers for the ticket controller. Never invoke a shell with ticket text.
import { spawnSync } from 'node:child_process';
import { ROOT } from '../paths.mjs';

export function command(program, args, cwd = ROOT, input, env = process.env) {
  const result = spawnSync(program, args, { cwd, encoding: 'utf8', input, env, maxBuffer: 32 << 20,
    timeout: 120_000, stdio: ['pipe', 'pipe', 'pipe'] });
  if (result.error || result.status !== 0) {
    // Avoid echoing command arguments, credentials, ticket text or signer details.
    const detail = result.stderr?.match(/(?:HTTP \d+|Could not resolve host|Could not resolve to a node|Cannot query field '\w+'|Could not resolve to a Repository|Resource not accessible|rate limit exceeded|authentication required|Could not resolve to a Project|error connecting to api.github.com)/i);
    throw new Error(program + ' ' + args[0] + ' failed (' + (result.error?.code || result.status) +
      ')' + (detail ? ' ' + detail[0] : ''));
  }
  return result.stdout.trimEnd();
}

export const git = (cwd, ...args) => command('git',args,cwd);
