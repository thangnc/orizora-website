// Signed delivery and a separate, SHA-bound approval command for npm run agent.
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { ROOT } from '../paths.mjs';
import { command, git } from './commands.mjs';
import { gate, policy } from './policy.mjs';
import { prBody, safeText } from './reports.mjs';

export function assertSource() {
  const url = git(ROOT,'remote','get-url','origin');
  if (![ 'git@github.com:', 'https://github.com/', 'ssh://git@github.com/' ].some(prefix =>
    [prefix+policy.repo,prefix+policy.repo+'.git'].includes(url)) ||
    git(ROOT,'remote','get-url','--push','origin') !== url) throw Error('Check the origin URL');
  if (git(ROOT,'rev-parse','--absolute-git-dir') !== git(ROOT,'rev-parse','--path-format=absolute','--git-common-dir') ||
      git(ROOT,'branch','--show-current')!=='main' || git(ROOT,'status','--porcelain'))
    throw Error('Start from a clean main checkout');
  if (git(ROOT,'config','--get','commit.gpgsign')!=='true' ||
      resolve(ROOT,git(ROOT,'config','--get','core.hooksPath'))!==join(ROOT,'.githooks') ||
      !(lstatSync(join(ROOT,'.githooks/pre-push')).mode & 0o111))
    throw Error('Enable signing and project hooks');
}

export function assertCheckout(job) {
  const dir = join(ROOT,'.worktrees',job.name);
  if (realpathSync(dir)!==dir || git(dir,'rev-parse','--show-toplevel')!==dir ||
      git(dir,'rev-parse','--path-format=absolute','--git-common-dir')!==git(ROOT,'rev-parse','--absolute-git-dir') ||
      git(dir,'branch','--show-current')!==job.branch) throw Error('Worktree or branch mismatch');
  if (git(dir,'rev-parse','HEAD') !== (job.sha || job.base)) throw Error('Unexpected HEAD, inspect before resuming');
  checkArtifacts(dir);
  return dir;
}

// Never follow a worker-created symlink when saving evidence or reading it for a PR.
export function checkArtifacts(dir) {
  const root=join(dir,'artifacts');
  const check = path=>{
    const entry=lstatSync(path,{throwIfNoEntry:false});
    if (!entry) return;
    if (entry.isDirectory()) {
      for (const name of readdirSync(path)) check(join(path,name));
    } else if (!entry.isFile() || entry.nlink!==1) throw Error('Unexpected evidence path');
  };
  if (lstatSync(root,{throwIfNoEntry:false})?.isSymbolicLink()) throw Error('Unexpected artifacts link');
  check(join(root,'agent'));
}

export function changes(dir,base) {
  const files = [...new Set([...git(dir,'diff','--name-only','--no-renames','-z',base).split('\0'),
    ...git(dir,'ls-files','--others','--exclude-standard','-z').split('\0')].filter(Boolean))];
  for (const path of files) {
    if (/[\r\n]|(^|\/)(\.env|\.dev\.vars|credentials|\.ssh|\.npmrc|node_modules|artifacts|test-results|\.git|\.codex|\.agents|\.aws|AGENTS\.md)|\.(pem|key|p12)$|^package(-lock)?\.json$|^tools\/|^docs\/engineering\//i.test(path) ||
        lstatSync(join(dir,path),{throwIfNoEntry:false})?.isSymbolicLink())
      throw Error('Sensitive path requires manual review: ' + path);
  }
  if (!files.length) throw Error('No implementation changes');
  return files;
}

export function sign(dir,job,report) {
  const title = safeText(report.title);
  if (/[\r\n]/.test(title)) throw Error('Invalid title');
  command('.githooks/check-pr-title',[title,job.branch],dir);
  git(dir,'fetch','origin','main');
  if (git(dir,'rev-parse','origin/main')!==job.base) throw Error('Base changed. Inspect and reconcile before signing.');
  const files = changes(dir,job.sha || job.base);
  git(dir,'--literal-pathspecs','add','--',...files);
  git(dir,'diff','--cached','--check');
  git(dir,'commit','-S','-m',title.replace(/^[^:]+: /,''),'-m',safeText(report.summary),
    '-m','Co-authored-by: Codex <noreply@openai.com>');
  const sha = git(dir,'rev-parse','HEAD');
  git(dir,'-c','gpg.ssh.allowedSignersFile='+join(ROOT,'.github/allowed_signers'),'verify-commit',sha);
  if (git(dir,'status','--porcelain'))
    throw Error('Unsigned or dirty HEAD');
  return {sha,base:git(dir,'rev-parse','origin/main'),verified:null,reviewed:null};
}

export function publish(gh,state,job,dir) {
  const issue=gh.issue(job.number);
  if (issue.itemId!==job.itemId || issue.branch!==job.branch || issue.state!=='OPEN' ||
      issue.archived || issue.status!=='In progress' || issue.owner!==policy.owner ||
      issue.assignees.length!==1 || issue.assignees[0]!==policy.owner || issue.truncated ||
      issue.blockers.length || issue.prs.some(n=>n!==job.pr && !job.opening))
    throw Error('Ticket changed before publication');
  if (job.sha!==job.verified || job.sha!==job.reviewed || git(dir,'status','--porcelain') ||
      git(dir,'rev-parse','HEAD')!==job.sha) throw Error('Stale local verification');
  const draft = join(dir,'artifacts/agent/pr.md');
  const report = JSON.parse(readFileSync(join(dir,'artifacts/agent/report.json'),'utf8'));
  const body = prBody(job,report);
  mkdirSync(join(dir,'artifacts/agent'),{recursive:true});
  writeFileSync(draft,body);
  console.log(report.title + '\n' + body);
  const prior = gh.findPR(job.branch);
  if (prior && prior!==job.pr && !job.opening) throw Error('An unexpected pull request exists');
  if (prior) {
    const pr = gh.pr(prior);
    if (pr.state!=='OPEN' || pr.isCrossRepository || pr.headRefName!==job.branch ||
        pr.baseRefName!=='main' || (pr.headRefOid!==job.pushed && pr.headRefOid!==job.sha) ||
        !pr.body.includes('Fixes #'+job.number+'\n')) throw Error('Unexpected PR identity');
  }
  git(dir,'push','-u','origin',job.branch);
  state.save(job,'pushed',{pushed:job.sha,opening:true});
  const number = prior || gh.open(job.branch,report.title,draft);
  if (!number) throw Error('Could not confirm PR creation');
  const pr = gh.pr(number);
  if (pr.headRefOid!==job.sha) throw Error('Remote HEAD differs from tested commit');
  if (prior && pr.body.trim()!==body.trim()) {
    if (!job.previousBody || pr.body.trim()!==job.previousBody.trim()) throw Error('Preserve manually edited PR description');
    gh.gh('pr','edit',String(number),'--body-file',draft,'--title',report.title);
  }
  state.save(job,'ci',{pr:number,opening:false,previousBody:body});
  console.log(pr.url);
}

export async function monitor(gh,state,job) {
  for (let i=0;i<240;i++) {
    const pr = gh.pr(job.pr);
    const problem = gate(pr,job);
    if (!problem) {
      state.save(job,'approval');
      console.log('Human approval required',pr.url,job.sha);
      return;
    }
    if (problem.startsWith('failed check:')) {
      state.save(job,'ci-failed',{failure:problem});
      throw Error(problem);
    }
    if (problem!=='pending') throw Error(problem);
    await sleep(10_000);
  }
  throw Error('Timed out waiting for required checks. Resume to check again.');
}

export async function approve(gh,state,job,sha,cleanup = cleanupWorktree) {
  if (!job || !['approval','merging','merged'].includes(job.stage) || !/^[a-f0-9]{40}$/.test(sha) ||
      job.sha!==sha) throw Error('Approval must name the tested SHA of a ready job');
  return state.locked('merge',async ()=>{
    const current=state.get(job.number);
    if (!current || current.sha!==sha || current.stage!==job.stage || current.pr!==job.pr)
      throw Error('Approval is no longer current');
    let pr = gh.pr(job.pr);
    if (pr.state!=='MERGED') {
      const issue = gh.issue(job.number);
      if (issue.status!=='In progress' || issue.state!=='OPEN' || issue.blockers.length ||
          issue.itemId!==job.itemId || issue.owner!==policy.owner || issue.assignees.length!==1 ||
          !issue.assignees.includes(policy.owner) || issue.branch!==job.branch ||
          issue.truncated || issue.archived) throw Error('Issue changed before approval');
      const problem = gate(pr,job);
      if (problem) throw Error(problem);
      state.save(job,'merging');
      gh.merge(job);
      pr = gh.pr(job.pr);
    }
    if (pr.state!=='MERGED' || pr.baseRefName!=='main' || pr.headRefOid!==sha || !pr.mergeCommit?.oid)
      throw Error('Merge not confirmed');
    state.save(job,'merged',{merge:pr.mergeCommit.oid});
    const issue = gh.issue(job.number);
    if (issue.state!=='CLOSED' || issue.itemId!==job.itemId) throw Error('Confirm issue closure before marking Done');
    gh.status(issue,'Done');
    state.save(job,'done');
    try { cleanup(job); }
    catch { console.log('Worktree retained for local evidence or manual cleanup:',job.name); }
  });
}

function cleanupWorktree(job) {
  if (!existsSync(join(ROOT,'.worktrees',job.name))) return;
  const dir=assertCheckout(job);
  if (git(dir,'status','--porcelain')) throw Error('Keep local changes');
  const out=join(dir,'artifacts/agent');
  const known=['options.md','report.json','review.md','pr.md'];
  if (existsSync(out) && readdirSync(out).every(f=>known.includes(f) && lstatSync(join(out,f)).isFile())) {
    const archive=join(ROOT,'artifacts/agent/archive',job.name+'-'+job.sha);
    mkdirSync(archive,{recursive:true});
    if (realpathSync(archive)!==archive || existsSync(join(archive,'agent'))) throw Error('Archive conflict');
    renameSync(out,join(archive,'agent'));
    console.log('Controller reports preserved in',archive);
  }
  command('node',['tools/worktrees.mjs','remove',job.name]);
}
