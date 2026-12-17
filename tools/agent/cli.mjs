// npm run agent -- plan [number] | run <number> --apply [--ship] | status
// See docs/engineering/runbooks/ticket-automation.md for other commands.
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import { ROOT } from '../paths.mjs';
import { AppServer } from './app-server.mjs';
import { Controller } from './controller.mjs';
import { GitHub } from './github.mjs';
import { State } from './state.mjs';
import { approve, assertSource } from './delivery.mjs';
import { policy, reason, schedule } from './policy.mjs';

const help = [
  'npm run agent -- plan [issue] | doctor | status [issue]',
  'npm run agent -- run <issue> --apply [--ship] [--file-bugs]',
  'npm run agent -- resume <issue> --apply [--answer text] [--ship] [--file-bugs]',
  'npm run agent -- route <issue> --apply',
  'npm run agent -- route-all --apply',
  'npm run agent -- next|watch --apply [--workers 1|2] [--priority P0|P1|P2] [--ship] [--file-bugs]',
  'npm run agent -- pause|unpause --apply',
  'npm run agent -- approve <issue> <tested-sha> --apply',
].join('\n');

async function probeWorkers() {
  for (const review of [true,false]) {
    const app = new AppServer(ROOT);
    try { console.log('App Server and project hooks ready',await app.start({probe:true,review})); }
    finally { app.close(); }
  }
}

async function main() {
  const {positionals,values} = parseArgs({allowPositionals:true,options:{
    apply:{type:'boolean'},ship:{type:'boolean'},'file-bugs':{type:'boolean'},answer:{type:'string'},
    workers:{type:'string'},priority:{type:'string'},help:{type:'boolean'},
  }});
  if (values.help) return console.log(help);
  const [action='plan',raw,sha] = positionals;
  const n = Number(raw);
  if ((raw!==undefined && (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(n))) ||
      (['approve','run','resume','route'].includes(action) && !raw) ||
      (['pause','unpause','watch','next','doctor','route-all'].includes(action) && raw) ||
      (action==='approve' ? positionals.length!==3 : positionals.length>2) ||
      (values.priority && !/^P[012]$/.test(values.priority)) ||
      (values.workers && !['1','2'].includes(values.workers))) throw Error(help);
  if (action==='doctor') {
    await probeWorkers();
    const gh = new GitHub().connect();
    console.log(gh.project.title,'Assignable owner:',policy.owner);
    return;
  }
  if (action==='plan') {
    const gh = new GitHub().connect();
    const items = raw ? [gh.issue(n)] : gh.list();
    if (!items.length) console.log('No open website tickets on ORIZORA Project 3.');
    const selected = schedule(items);
    for (const item of items) console.log('#'+item.number,item.priority,item.owner??'manual',reason(item) ??
      (selected.includes(item)?'next':'queued'),JSON.stringify(item.title));
    return;
  }
  if (action!=='status' && !values.apply) throw Error('No changes made. Preview with plan or explicitly pass --apply.');
  if (action!=='status') assertSource();
  // Catch setup problems before claiming any real work on the board.
  if (['run','next','watch'].includes(action)) await probeWorkers();
  const state = new State(join(ROOT,'artifacts/agent'));
  if (action==='status') {
    console.log(state.paused?'paused':'running');
    if (raw) console.table(state.history(n));
    else console.table(state.list().map(({number,stage,sha,pr})=>({number,stage,sha,pr})));
    return;
  }
  if (['pause','unpause'].includes(action)) return state.pause(action==='pause');
  const gh = new GitHub().connect();
  if (action==='approve') return approve(gh,state,state.get(n),sha);
  if (action==='route-all') {
    for (const row of gh.list()) {
      if (!row.owner || row.truncated || row.assignees.length) continue;
      const item = gh.issue(row.number);
      if (item.state!=='OPEN' || item.itemId!==row.itemId || item.archived ||
          item.owner!==row.owner || item.assignees.length) continue;
      console.log('Assigned #'+item.number,gh.assign(item).owner);
    }
    return;
  }
  if (action==='route') {
    const item = gh.issue(n);
    if (item.state!=='OPEN' || !item.itemId || item.archived) throw Error('Not an open project ticket');
    console.log('Assigned #'+n,gh.assign(item).owner);
    return;
  }
  const controller = new Controller(gh,state);
  const opts = {ship:values.ship,fileBugs:values['file-bugs'],answer:values.answer,resume:action==='resume'};
  if (action==='run' || action==='resume') return controller.run(n,opts);
  if (!['next','watch'].includes(action)) throw Error(help);
  do {
    if (!state.paused) {
      const items = gh.list().filter(i=>!state.get(i.number) && (!values.priority || i.priority===values.priority));
      const selected = schedule(items,state.active(),Number(values.workers || (action==='next'?1:policy.workers)));
      const results = await Promise.allSettled(selected.map(i=>controller.run(i.number,opts)));
      for (const [i,result] of results.entries()) if (result.status==='rejected') {
        console.error('#'+selected[i].number,result.reason.message);
        if (action==='next') process.exitCode=1;
      }
      if (!selected.length && action==='next') console.log('No eligible tickets');
    }
    if (action==='watch') await sleep(60_000);
  } while (action==='watch');
}

main().catch(error=>{console.error(error.message); process.exitCode=1;});
