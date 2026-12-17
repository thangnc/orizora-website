import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './paths.mjs';
import { verify } from './agent/verify.mjs';
import { changes } from './agent/delivery.mjs';

function fixture(t) {
  mkdirSync(join(ROOT,'artifacts'),{recursive:true});
  const dir = mkdtempSync(join(ROOT,'artifacts/website fixture '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const git = (...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8'}).trim();
  git('init','-q','--initial-branch=main');
  git('config','user.name','Fixture');
  git('config','user.email','fixture@example.org');
  git('config','commit.gpgsign','false');
  for (const file of ['.gitignore','.githooks','tools/worktrees.mjs','tools/paths.mjs'])
    cpSync(join(ROOT,file),join(dir,file),{recursive:true});
  git('add','.');
  git('commit','-qm','Initial fixture');
  git('remote','add','origin','.');
  const cli = (...args)=>execFileSync(process.execPath,['tools/worktrees.mjs',...args],{cwd:dir,encoding:'utf8',stdio:'pipe'}).trim();
  return {dir,git,cli};
}

test('worktree creation and removal preserve unmerged, ignored and local files',t=>{
  const {dir,git,cli}=fixture(t);
  const name='12-home-page';
  assert.throws(()=>cli('create','fix','../escape'));
  assert.throws(()=>cli('create','invalid',name));
  const pool=join(dir,'.worktrees');
  symlinkSync(dir,pool);
  assert.throws(()=>cli('create','fix',name));
  rmSync(pool);
  const worker=cli('create','fix',name);
  assert.equal(worker,join(pool,name));
  assert.equal(git('-C',worker,'branch','--show-current'),'fix/'+name);
  assert.equal(git('-C',worker,'rev-parse','HEAD'),git('rev-parse','origin/main'));
  assert.throws(()=>cli('create','feat',name));
  for (const file of ['local','.env']) {
    writeFileSync(join(worker,file),'keep');
    assert.throws(()=>cli('remove',name));
    assert.ok(existsSync(join(worker,file)));
    rmSync(join(worker,file));
  }
  git('-C',worker,'commit','-qm','Local work','--allow-empty');
  assert.throws(()=>cli('remove',name));
  git('merge','--ff-only','fix/'+name);
  cli('remove',name);
  assert.ok(!existsSync(worker));
  assert.equal(git('rev-parse','fix/'+name),git('rev-parse','main'));
});

test('pre-push rejects unsigned commits and invalid remote branch names',t=>{
  const {dir,git}=fixture(t);
  for (const branch of ['bad','fix/home']) {
    const input='HEAD '+git('rev-parse','HEAD')+' refs/heads/'+branch+' '+'0'.repeat(40)+'\n';
    const result=spawnSync('.githooks/pre-push',[],{cwd:dir,input,encoding:'utf8'});
    assert.equal(result.status,1);
    assert.match(result.stderr,branch==='bad'?/naming convention/:/not signed/);
  }
});

test('red proof rejects syntax errors and requires the same regression to pass',async t=>{
  const {dir,git}=fixture(t);
  mkdirSync(join(dir,'tests'));
  const spec='tests/nav.test.mjs';
  const job={base:git('rev-parse','HEAD'),bug:{spec}};
  const red=()=>verify(dir,job,[],null,{red:true});
  writeFileSync(join(dir,spec),'invalid syntax');
  await assert.rejects(red(),/failing assertion/);
  writeFileSync(join(dir,spec),`import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
test('navigation exists',()=>assert.ok(existsSync('nav.js')));`);
  job.bug.digest=await red();
  await assert.rejects(verify(dir,job),/website tests/);
  writeFileSync(join(dir,'nav.js'),'export const nav = true;');
  await verify(dir,job);
  writeFileSync(join(dir,spec),'');
  await assert.rejects(verify(dir,job),/Regression changed/);
  writeFileSync(join(dir,'AGENTS.md'),'changed');
  assert.throws(()=>changes(dir,job.base),/manual review/);
});
