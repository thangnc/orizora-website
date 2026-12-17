// Always run the controller's trusted checks against the worker checkout.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from './commands.mjs';
import { checkSite, runTests } from '../check-site.mjs';

export async function verify(dir, job, files, state, {red=false}={}) {
  if (job.bug) {
    const spec = job.bug.spec;
    const digest = createHash('sha256').update(readFileSync(join(dir,spec))).digest('hex');
    if (red) {
      if (git(dir,'ls-tree','--name-only',job.base,'--',spec)) throw Error('Use a new regression file');
      const result = runTests(dir,[spec]);
      if (result.status!==1 || !result.stdout.includes('ERR_ASSERTION'))
        throw Error('Expected a failing assertion before the fix');
      return digest;
    }
    if (job.bug.digest!==digest) throw Error('Regression changed after red proof');
  }
  git(dir,'diff','--check',job.base);
  checkSite(dir);
  const checks = ['git diff --check','npm run check:site'];
  if (job.bug) checks.push('red then green: '+job.bug.spec);
  return checks;
}
