// Persistent run journal and cross-process leases for npm run agent.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { conflict, policy } from './policy.mjs';

export class State {
  constructor(dir) {
    mkdirSync(dir,{recursive:true});
    this.db = new DatabaseSync(join(dir,'runs.sqlite'));
    this.db.exec(`PRAGMA busy_timeout=10000;
      CREATE TABLE IF NOT EXISTS jobs(number INTEGER PRIMARY KEY, data TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, time TEXT DEFAULT CURRENT_TIMESTAMP,
        number INTEGER, stage TEXT, sha TEXT);
      CREATE TABLE IF NOT EXISTS locks(name TEXT PRIMARY KEY, pid INTEGER, areas TEXT);
      CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);`);
  }
  get(n) { return JSON.parse(this.db.prepare('SELECT data FROM jobs WHERE number=?').get(n)?.data ?? 'null'); }
  list() { return this.db.prepare('SELECT data FROM jobs ORDER BY number').all().map(r=>JSON.parse(r.data)); }
  history(n) { return this.db.prepare('SELECT time,stage,sha FROM events WHERE number=? ORDER BY id').all(n); }
  transaction(callback) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = callback();
      this.db.exec('COMMIT');
      return value;
    } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  save(job,stage,fields={}) {
    Object.assign(job,fields,{stage});
    this.transaction(()=>{
      this.db.prepare('INSERT OR REPLACE INTO jobs VALUES (?,?)').run(job.number,JSON.stringify(job));
      this.db.prepare('INSERT INTO events(number,stage,sha) VALUES (?,?,?)').run(job.number,stage,job.sha??null);
    });
    console.log('#' + job.number,stage,job.sha || '');
  }
  get paused() { return !!this.db.prepare("SELECT 1 FROM settings WHERE key='paused'").get(); }
  pause(flag) {
    this.db.exec(flag ? "INSERT OR REPLACE INTO settings VALUES('paused','1')" :
      "DELETE FROM settings WHERE key='paused'");
  }
  active() {
    this.reap();
    const rows = this.db.prepare("SELECT * FROM locks WHERE name LIKE 'ticket:%'").all();
    return rows.map(r=>({number:Number(r.name.split(':')[1]),areas:JSON.parse(r.areas)}));
  }
  reap() {
    for (const row of this.db.prepare('SELECT name,pid FROM locks').all()) {
      try { process.kill(row.pid,0); }
      catch (e) {
        if (e.code==='ESRCH') this.db.prepare('DELETE FROM locks WHERE name=? AND pid=?').run(row.name,row.pid);
      }
    }
  }
  acquire(key, areas) {
    return this.transaction(()=>{
      this.reap();
      if (areas) {
        const busy = this.active();
        if (busy.length >= policy.workers || busy.some(j=>conflict(j.areas,areas))) return false;
      }
      return !!this.db.prepare('INSERT OR IGNORE INTO locks VALUES(?,?,?)')
        .run(key,process.pid,JSON.stringify(areas??[])).changes;
    });
  }
  async locked(key, callback, areas) {
    while (!this.acquire(key,areas)) {
      if (areas) throw Error('Ticket, capacity or affected area is busy');
      await sleep(1000);
    }
    try { return await callback(); }
    finally { this.db.prepare('DELETE FROM locks WHERE name=? AND pid=?').run(key,process.pid); }
  }
}
