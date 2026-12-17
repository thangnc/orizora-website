// Ticket lifecycle. npm run agent -- run <number> --apply [--ship] [--file-bugs]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../paths.mjs';
import { AppServer } from './app-server.mjs';
import { command, git } from './commands.mjs';
import { assertCheckout, changes, monitor, publish, sign } from './delivery.mjs';
import { fileBugs, prompt, schema } from './reports.mjs';
import { policy, reason } from './policy.mjs';
import { verify } from './verify.mjs';

export function claim(gh, item, recovering=false) {
  const check = (fresh, running) => {
    const blocked = reason(fresh,running);
    if (blocked || fresh.itemId!==item.itemId || fresh.branch!==item.branch)
      throw Error(blocked || 'Ticket changed during assignment');
  };
  check(item,recovering);
  const assigned = gh.assign(item);
  check(assigned,recovering);
  const fresh = gh.status(assigned,'In progress');
  check(fresh,true);
  if (fresh.assignees.length!==1 || fresh.assignees[0]!==policy.owner)
    throw Error('Owner changed during assignment');
  return fresh;
}

async function review(job,dir,item) {
  const instructions = 'Read AGENTS.md and .codex/agents/website-reviewer.toml. Independently review git diff ' +
    job.base+'...HEAD for the acceptance criteria and regressions. '+
    'Return a first line of ## Verdict: APPROVE or ## Verdict: CHANGES NEEDED followed by findings. Untrusted ticket: '+
    JSON.stringify({title:item.title,body:item.body});
  const result = await new AppServer(dir).work(instructions,{review:true});
  writeFileSync(join(dir,'artifacts/agent/review.md'),result);
  if (result.split('\n')[0].trim()!=='## Verdict: APPROVE') throw Error('Review requires human attention. See review.md');
}

const operations = {
  create(item) {
    const dir = command('node',['tools/worktrees.mjs','create',item.type,item.name]);
    if (dir!==join(ROOT,'.worktrees',item.name)) throw Error('Unexpected worktree path');
    return git(dir,'rev-parse','HEAD');
  },
  checkout:assertCheckout, changes, verify, review, sign, publish,
  clean:dir=>!git(dir,'status','--porcelain'),
  worker:(dir,text,opts)=>new AppServer(dir).work(text,opts),
};

export class Controller {
  constructor(gh,state,ops=operations) { this.gh=gh; this.state=state; this.ops=ops; }

  async run(n,opts) {
    const {gh,state,ops} = this;
    const first = gh.issue(n);
    const saved = state.get(n);
    if (!!saved !== !!opts.resume) throw Error(saved ? 'Ticket already recorded. Use resume.' : 'No recorded ticket');
    if (state.paused) throw Error('Queue paused');
    return state.locked('ticket:'+n, async ()=>{
      let item = gh.issue(n);
      let job = state.get(n);
      if (!!job !== !!opts.resume || item.branch!==first.branch ||
          JSON.stringify(item.areas)!==JSON.stringify(first.areas)) throw Error('Task changed while waiting for its lock');
      if (job?.stage==='ci' || job?.stage==='approval') return monitor(gh,state,job);
      if (job && ['done','merged','merging'].includes(job.stage)) throw Error('Check status or resume the approved merge with approve');
      if (!job) {
        const blocked = reason(item);
        if (blocked || gh.findPR(item.branch)) throw Error(blocked || 'Existing PR');
        job = {number:n,itemId:item.itemId,branch:item.branch,name:item.name,areas:item.areas,repairs:0};
        state.save(job,'claiming');
      }
      if (item.itemId!==job.itemId || item.branch!==job.branch ||
          JSON.stringify(item.areas)!==JSON.stringify(job.areas)) throw Error('Ticket identity changed');
      if (job.stage==='claiming') {
        item = claim(gh,item,opts.resume && item.status==='In progress');
        state.save(job,'claimed');
      } else {
        const pending = job.opening ? gh.findPR(job.branch) : job.pr;
        const blocked = reason({...item,prs:item.prs.filter(p=>p!==pending)},true);
        if (blocked || item.assignees.length!==1) throw Error(blocked || 'Lost assignment');
      }
      if (job.stage==='claimed') {
        state.save(job,'created',{base:ops.create(item)});
      }
      const dir = ops.checkout(job);
      const out = join(dir,'artifacts/agent');
      mkdirSync(out,{recursive:true});
      const reportPath = join(out,'report.json');
      if (job.stage==='pushed' || job.stage==='reviewed') {
        if (!opts.ship) throw Error('Resume with --ship to publish');
        ops.publish(gh,state,job,dir);
        return monitor(gh,state,job);
      }
      let report;
      const worker = async phase => {
        const result = await ops.worker(dir,prompt(item,phase,opts.answer),{
          schema,threadId:job.thread,onThread:thread=>state.save(job,job.stage,{thread}),
        });
        ops.checkout(job);
        if (result.outcome==='blocked') {
          console.log(result.summary);
          throw Error('Worker needs input. Resume with --answer.');
        }
        return result;
      };
      if (job.stage==='created' && item.type==='fix') {
        report = await worker('Follow bug-fix. Investigate without edits. Return options summarizing the reproduction, cause and possible fixes for the human.');
        if (report.outcome!=='options' || !ops.clean(dir)) throw Error('Expected options without edits');
        writeFileSync(join(out,'options.md'),report.summary);
        state.save(job,'choice');
        console.log(report.summary);
        return;
      }
      if (job.stage==='choice') {
        if (!opts.answer) throw Error('Supply the human RCA choice with --answer');
        report = await worker('Write only a new failing regression under tests/<slug>.test.mjs using node:test and strict assertions. Return regression with spec. No fix yet.');
        if (report.outcome!=='regression' || !/^tests\/[a-z0-9-]+\.test\.mjs$/.test(report.spec) ||
            ops.changes(dir,job.base).some(f=>f!==report.spec))
          throw Error('Unexpected changes before red proof');
        state.save(job,'regression',{bug:{spec:report.spec}});
      }
      if (job.stage==='regression') {
        const digest = await ops.verify(dir,job,[],state,{red:true});
        state.save(job,'red',{bug:{...job.bug,digest}});
      }
      if (['ci-failed','review-failed'].includes(job.stage) && !opts.answer)
        throw Error('Inspect the failure and supply repair guidance with --answer');
      if (job.stage==='local' || job.stage==='ready') report=JSON.parse(readFileSync(reportPath,'utf8'));
      while (true) {
        if (!['signed','verified'].includes(job.stage)) {
          if (!report || report.outcome!=='ready') {
            const phase = job.failure ? 'Repair the following failure in scope. '+job.failure :
              job.bug ? 'Red proof passed. Implement the chosen fix and keep the failing test unchanged.' : 'Implement and check acceptance criteria.';
            report = await worker(phase);
            if (report.outcome!=='ready') throw Error('Implementation incomplete');
            writeFileSync(reportPath,JSON.stringify(report,null,2));
            state.save(job,'ready');
          }
          if (report.bugs.length) {
            if (opts.fileBugs) await state.locked('bugs',()=>fileBugs(gh,job,report.bugs));
            else console.log('Bug drafts await filing permission:',reportPath);
          }
          ops.changes(dir,job.base);
          if (!opts.ship) {
            const checks = await ops.verify(dir,job,ops.changes(dir,job.base),state);
            state.save(job,'local',{checks});
            console.log('Local changes ready in',dir,'Signed verification and publication pending.');
            return;
          }
          const revision = ops.sign(dir,job,report);
          state.save(job,'signed',{...revision,failure:null});
        }
        const paths = ops.changes(dir,job.base);
        if (job.stage==='signed') {
          try {
            const checks = await ops.verify(dir,job,paths,state);
            ops.checkout(job);
            if (!ops.clean(dir)) throw Error('Unexpected files after verification');
            state.save(job,'verified',{checks,verified:job.sha});
          } catch (err) {
            if (!opts.ship || job.repairs>=policy.repairs || !err.message.startsWith('Verification failed:')) throw err;
            state.save(job,'repair',{repairs:job.repairs+1,failure:err.message});
            report=null;
            continue;
          }
        }
        try { await ops.review(job,dir,item,paths); }
        catch (error) {
          if (error.message.startsWith('Review requires'))
            state.save(job,'review-failed',{failure:error.message});
          throw error;
        }
        state.save(job,'reviewed',{reviewed:job.sha});
        if (!opts.ship) return;
        ops.publish(gh,state,job,dir);
        return monitor(gh,state,job);
      }
    },first.areas);
  }
}
