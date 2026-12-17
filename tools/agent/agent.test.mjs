// npm run test:agent. Local fixtures only. No model calls, network or real issue edits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../paths.mjs';
import { classify, dependencies, gate, policy, reason, route, schedule } from './policy.mjs';
import { AppServer, checkHooks } from './app-server.mjs';
import { claim, Controller } from './controller.mjs';
import { approve, checkArtifacts, monitor } from './delivery.mjs';
import { GitHub } from './github.mjs';
import { fileBugs, prBody, safeText } from './reports.mjs';
import { State } from './state.mjs';


const ticket = (props={})=>classify({number:12,title:'feature(ui): Show the news',state:'OPEN',itemId:'ITEM',
  status:'Todo',priority:'P1',assignees:[],blockers:[],labels:['area:ui'],prs:[],...props});
const sha='a'.repeat(40);
const job = {...ticket(),pr:10,sha,base:'b'.repeat(40),verified:sha,reviewed:sha,stage:'approval'};
const green = {number:10,url:'fixture/pr/10',headRefOid:sha,baseRefOid:job.base,baseRefName:'main',headRefName:job.branch,
  state:'OPEN',isCrossRepository:false,isDraft:false,mergeable:'MERGEABLE',mergeStateStatus:'CLEAN',
  statusCheckRollup:policy.required.map(key=>{
    const [workflowName,name]=key.split('/');
    return {workflowName,name,status:'COMPLETED',conclusion:'SUCCESS'};
  })};
function database(t) {
  mkdirSync(join(ROOT,'artifacts'),{recursive:true});
  const dir=mkdtempSync(join(ROOT,'artifacts/ticket-'));
  const db=new State(dir);
  t.after(()=>{db.db.close();rmSync(dir,{recursive:true,force:true});});
  return db;
}

test('website routing uses only the verified owner and defers production work',()=>{
  assert.equal(policy.repo,'thangnc/orizora-website');
  assert.equal(route('Implement trailer playback'),'thangnc');
  for (const title of ['Compose a soundtrack','Produce a launch trailer','Change DNS','Deploy to production'])
    assert.ok(reason(ticket({title})));
});

test('priority, dependency, area and active work gates',()=>{
  const one=ticket(),two=ticket({number:3,priority:'P0'}),three=ticket({number:4,labels:['area:audio'],title:'Implement WebAudio playback'});
  assert.deepEqual(schedule([one,two,three]),[two,three]);
  assert.deepEqual(schedule([one,two,three],[two]),[three]);
  for (const patch of [{status:'Done'},{labels:['epic']},{children:1},{truncated:true},{prs:[11]},
    {blockers:['x']},{archived:true},{assignees:['someone']},{title:'chore(ci): Deploy'}]) assert.ok(reason(ticket(patch)));
  assert.deepEqual(dependencies('Depends on:\n- #175\n- thangnc/orizora-strategy#18\n\n## See #7'),
    [policy.repo+'#175','thangnc/orizora-strategy#18']);
  assert.deepEqual(dependencies('## Dependencies\n\n- https://github.com/'+policy.repo+'/issues/175'),[policy.repo+'#175']);
});

test('claim confirms the assignee and project status before handing off',()=>{
  const steps=[];
  const gh={assign:i=>{steps.push('assigned');return {...i,assignees:[policy.owner]};},
    status:(i,status)=>{steps.push(status);return {...i,status};}};
  assert.equal(claim(gh,ticket()).status,'In progress');
  assert.deepEqual(steps,['assigned','In progress']);
  assert.throws(()=>claim({...gh,status:i=>i},ticket()));
  assert.throws(()=>claim({...gh,assign:i=>({...i,itemId:'other'})},ticket()));
  assert.throws(()=>claim(gh,ticket({blockers:['#5']})));
});

test('project writes resolve the live field IDs and reject unknown fields',()=>{
  const calls=[];
  const gh=new GitHub((...a)=>calls.push(a));
  gh.project={id:'board',fields:{nodes:[{name:'Status',id:'field',options:[{name:'Done',id:'done'}]}]}};
  gh.set(ticket(),'Status','Done');
  assert.deepEqual(calls[0][1],['project','item-edit','--project-id','board','--id','ITEM','--field-id','field','--single-select-option-id','done']);
  assert.throws(()=>gh.set(ticket(),'Status','Unknown'));
});

test('state persists and serializes workers, bug filing and merge leases',async t=>{
  const db=database(t);
  const other=new State(join(db.db.location(),'..'));
  t.after(()=>other.db.close());
  db.save({...job},'created');
  assert.equal(other.get(12).stage,'created');
  assert.equal(other.history(12).length,1);
  db.pause(true);
  assert.ok(other.paused);
  await db.locked('ticket:12',async()=>{
    assert.equal(other.acquire('ticket:12',['area:audio']),false);
    assert.equal(other.acquire('ticket:13',['area:ui']),false);
    assert.equal(other.acquire('ticket:14',['area:core']),true);
    assert.equal(other.acquire('ticket:15',['area:home']),false);
  },['area:ui']);
  for (const key of ['bugs','merge']) await db.locked(key,()=>assert.equal(other.acquire(key),false));
});

test('merge gate fails closed on missing, skipped, failing and stale checks',()=>{
  assert.equal(gate(green,job),null);
  for (const change of [{headRefOid:'new'},{baseRefOid:'new'},{isCrossRepository:true},{isDraft:true},
    {reviewDecision:'CHANGES_REQUESTED'},{state:'CLOSED'},{mergeable:'CONFLICTING'},{statusCheckRollup:[]},
    {statusCheckRollup:[...green.statusCheckRollup,{status:'COMPLETED',conclusion:'SKIPPED'}]},
    {statusCheckRollup:[...green.statusCheckRollup,{state:'FAILURE'}]}]) assert.ok(gate({...green,...change},job));
  assert.ok(gate(green,{...job,reviewed:'stale'}));
});

test('PR preparation checks template, title, issue reference and verification results',()=>{
  const report={title:'feat(ui): Show the news',body:['Why','What changed','Testing','Risk','Reviewer notes']
    .map(section=>'## '+section+'\n\nExplanation.').join('\n\n')};
  const body=prBody({...job,checks:['verification']},report,ROOT);
  assert.ok(body.startsWith('Fixes #12\n'));
  assert.ok(body.includes('Passed verification'));
  assert.ok(body.includes(sha));
  assert.throws(()=>prBody(job,{...report,title:'fix: Show the news'},ROOT));
  assert.throws(()=>prBody(job,{...report,body:'## Why\n'},ROOT),/Missing PR section/);
});

test('a changed assignment or red CI after the approval prompt blocks merge',async t=>{
  const db=database(t);
  db.save({...job},'approval');
  let assignees=[policy.owner,'another'];
  const gh={pr:()=>green,issue:()=>ticket({status:'In progress',assignees})};
  await assert.rejects(approve(gh,db,{...job},sha),/Issue changed/);
  assignees=[policy.owner];
  gh.pr=()=>({...green,statusCheckRollup:[{state:'FAILURE',context:'red'}]});
  await assert.rejects(approve(gh,db,{...job},sha),/failed check/);
  assert.equal(db.get(12).stage,'approval');
  db.save({...job},'done');
  await assert.rejects(approve(gh,db,{...job},sha),/no longer current/);
});

test('publication artifacts cannot redirect controller writes',t=>{
  const dir=join(database(t).db.location(),'..');
  const out=join(dir,'artifacts/agent');
  mkdirSync(out,{recursive:true});
  checkArtifacts(dir);
  symlinkSync(join(dir,'runs.sqlite'),join(out,'report.json'));
  assert.throws(()=>checkArtifacts(dir),/evidence path/);
});

test('only an exact human approval merges, confirms closure, then marks Done',async t=>{
  const db=database(t);
  const record={...job};
  const calls=[];
  const gh={pr:()=>calls.includes('merge')?{...green,state:'MERGED',mergeCommit:{oid:'abc'}}:green,
    issue:()=>ticket({status:'In progress',assignees:[policy.owner],state:calls.includes('merge')?'CLOSED':'OPEN'}),
    merge:j=>{assert.equal(j.sha,sha);calls.push('merge');},status:(_,s)=>calls.push(s)};
  await monitor(gh,db,record);
  assert.deepEqual(calls,[]);
  await assert.rejects(()=>approve(gh,db,record,'wrong'));
  await approve(gh,db,record,sha,()=>calls.push('clean'));
  assert.deepEqual(calls,['merge','Done','clean']);
  assert.equal(db.get(12).stage,'done');
  await assert.rejects(()=>approve(gh,db,record,sha));
});

test('unexpected local state and missing grants never publish',()=>{
  for (const text of ['@someone','Fixes #32','<!-- hidden -->']) assert.throws(()=>safeText(text));
  for (const action of ['run','approve','next','watch','resume','route','route-all']) {
    const r=spawnSync(process.execPath,['tools/agent/cli.mjs',action,...(['next','watch','route-all'].includes(action)?[]:['12']),...(action==='approve'?[sha]:[])],{encoding:'utf8'});
    assert.equal(r.status,1);
    assert.match(r.stderr,/--apply/);
  }
});

test('confirmed bugs are deduplicated and assigned to the website owner',()=>{
  const bug={title:'bug(audio): Music stops during the credits',priority:'P1',
    body:'**Build:** example\n**Reproducibility:** 3/3\n'+
    readFileSync(join(ROOT,'.github/ISSUE_TEMPLATE/bug.md'),'utf8').match(/^## .+$/gm).map(h=>h+'\n\nExample evidence.\n').join('\n')};
  let created=0;
  const gh={project:{title:'ORIZORA'},gh:(_,action,...args)=>{
    if (action==='list') return created?JSON.stringify([{number:9,title:bug.title,body:'existing'}]):'[]';
    assert.equal(args[args.indexOf('--assignee')+1],policy.owner);
    created++;return 'https://github.com/'+policy.repo+'/issues/9';
  },issue:()=>ticket({title:bug.title,number:9,url:'https://github.com/'+policy.repo+'/issues/9'}),assign:i=>i,set:()=>{}};
  fileBugs(gh,job,[bug,bug]);
  assert.equal(created,1);
});

const hooks = {data:[{cwd:ROOT,errors:[],hooks:Object.entries(JSON.parse(readFileSync(join(ROOT,'.codex/hooks.json'))).hooks)
  .map(([event,[g]])=>({eventName:event[0].toLowerCase()+event.slice(1),enabled:true,trustStatus:'trusted',matcher:g.matcher,command:g.hooks[0].command}))}]};
test('missing or untrusted project hooks stop dispatch',()=>{
  const bad=structuredClone(hooks);
  bad.data[0].hooks[0].trustStatus='modified';
  assert.throws(()=>checkHooks(ROOT,bad));
  assert.throws(()=>checkHooks(ROOT,{data:[]}));
});

function fakeServer(messages,{approval=false,servers=[]}={}) {
  const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),kill(){this.killed=true;}});
  const send=data=>child.stdout.write(JSON.stringify(data)+'\n');
  child.stdin.on('data',chunk=>{
    const msg=JSON.parse(chunk);
    messages.push(msg);
    if (!msg.method || !msg.id) return;
    const result=msg.method==='hooks/list'?hooks:msg.method.startsWith('thread/')?
      {cwd:ROOT,sandbox:{type:msg.params.sandbox==='read-only'?'readOnly':'workspaceWrite'},thread:{id:'t'}}:
      msg.method==='mcpServerStatus/list'?{data:servers}:{};
    send({id:msg.id,result});
    if (msg.method==='turn/start') {
      if (approval) return send({method:'item/permissions/requestApproval',id:99,params:{}});
      send({method:'item/completed',params:{threadId:'t',item:{type:'agentMessage',text:'answer'}}});
      send({method:'turn/completed',params:{threadId:'t',turn:{status:'completed'}}});
    }
  });
  return child;
}
test('App Server launches with a process-local empty MCP map',async()=>{
  const app=new AppServer(ROOT,(command,args)=>{
    assert.equal(command,'codex');
    assert.deepEqual(args,['app-server','--listen','stdio://','-c','mcp_servers={}']);
    return fakeServer([]);
  });
  assert.equal(await app.work('task'),'answer');
});
test('App Server rejects exposed MCP tools before starting a turn',async()=>{
  const messages=[];
  const servers=[{name:'external',tools:{lookup:{}}}];
  const app=new AppServer(ROOT,()=>fakeServer(messages,{servers}));
  await assert.rejects(app.work('task'),/external MCP tools: external/);
  assert.ok(!messages.some(m=>m.method==='turn/start'));
});
test('stdio protocol resumes a worker and starts independent read-only reviews',async()=>{
  for (const review of [false,true]) {
    const messages=[];
    const app=new AppServer(ROOT,()=>fakeServer(messages));
    assert.equal(await app.work('task',{review,threadId:'t'}),'answer');
    const start=messages.find(m=>m.method?.startsWith('thread/'));
    assert.equal(start.method,review?'thread/start':'thread/resume');
    const policy=messages.find(m=>m.method==='turn/start').params.sandboxPolicy;
    assert.equal(policy.type,review?'readOnly':'workspaceWrite');
    assert.equal(policy.networkAccess,false);
  }
});
test('worker permission requests are never automatically approved',async()=>{
  const messages=[];
  const app=new AppServer(ROOT,()=>fakeServer(messages,{approval:true}));
  await assert.rejects(app.work('task'),/Human input required/);
  assert.ok(messages.some(m=>m.id===99 && m.error));
});

test('ticket lifecycle resumes a failed verification without a second claim or duplicate PR',async t=>{
  const db=database(t), dir=join(db.db.location(),'..'), calls=[];
  let item=ticket(), merged=false;
  const gh={
    issue:()=>item,findPR:()=>null,
    assign:i=>{calls.push('assign');return item={...i,assignees:[policy.owner]};},
    status:(i,status)=>{calls.push(status);return item={...i,status};},
    pr:()=>merged?{...green,state:'MERGED',mergeCommit:{oid:'merge'}}:green,
    merge:()=>{calls.push('merge');merged=true;item={...item,state:'CLOSED'};},
  };
  const ops={
    create:()=>{calls.push('create');return job.base;},
    checkout:()=>dir, clean:()=>true, changes:()=>['docs/guide.md'],
    async worker(_,text,{onThread}) {
      calls.push('implement');onThread('thread');
      assert.match(text,/Show the news/);
      return {outcome:'ready',bugs:[]};
    },
    sign:()=>{calls.push('sign');return {sha};},
    async verify(){
      if (!calls.includes('interruption')) {
        calls.push('interruption');
        throw Error('Interrupted');
      }
      calls.push('verify');return ['test'];
    },
    async review(){calls.push('review');},
    publish:(_,state,j)=>{calls.push('publish');state.save(j,'ci',{pr:10});},
  };
  const c=new Controller(gh,db,ops);
  await assert.rejects(c.run(12,{ship:true}),/Interrupted/);
  assert.equal(db.get(12).stage,'signed');
  await assert.rejects(c.run(12,{ship:true}),/already recorded/);
  await c.run(12,{resume:true,ship:true});
  assert.equal(db.get(12).stage,'approval');
  await approve(gh,db,db.get(12),sha,()=>calls.push('cleanup'));
  assert.deepEqual(calls,['assign','In progress','create','implement','sign','interruption','verify',
    'review','publish','merge','Done','cleanup']);
});

test('bug work reproduces, stops for a human choice, proves red and only then implements',async t=>{
  const db=database(t), dir=join(db.db.location(),'..'), calls=[];
  const spec='tests/sample.test.mjs';
  const paths=[];
  let item=ticket({title:'bug(nav): Menu closes'});
  const gh={issue:()=>item,findPR:()=>null,assign:i=>item={...i,assignees:[policy.owner]},
    status:(i,status)=>item={...i,status}};
  const ops={
    create:()=>job.base,checkout:()=>dir,clean:()=>!paths.length,changes:()=>paths,
    worker:async(_,text)=>{
      const outcome=['options','regression','ready'][calls.filter(c=>c.startsWith('worker')).length];
      calls.push('worker '+outcome);
      if (outcome==='regression') {
        assert.match(text,/Option A/);
        paths.push(spec);
      }
      return {outcome,summary:'Options',spec,bugs:[]};
    },
    verify:async(_dir,_job,_paths,_db,opts)=>{
      calls.push(opts?.red?'red':'green');
      return [];
    },
  };
  const c=new Controller(gh,db,ops);
  await c.run(12,{});
  assert.equal(db.get(12).stage,'choice');
  await assert.rejects(c.run(12,{resume:true}),/human RCA choice/);
  await c.run(12,{resume:true,answer:'Option A'});
  assert.equal(db.get(12).stage,'local');
  assert.deepEqual(calls,['worker options','worker regression','red','worker ready','green']);
});
