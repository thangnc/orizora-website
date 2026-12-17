// Small, dependency-free checks for source files. Rendering still needs a browser.
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './paths.mjs';
import { git } from './agent/commands.mjs';

export function validateFile(dir, path) {
  if (/(^|\/)(\.env(?!\.example$)|\.dev\.vars|\.aws\/|\.ssh\/|\.npmrc$|credentials\.json$)|\.(pem|p12|key)$/i.test(path))
    throw Error('Private configuration must stay outside source control');
  const file = join(dir,path);
  const entry = lstatSync(file,{throwIfNoEntry:false});
  if (!entry) return;
  if (!entry.isFile()) throw Error('Expected a regular file');
  if (!/\.(?:json|[cm]?js|html?|css|tsx?|jsx|md|ya?ml|toml|svg|txt|example|sh)$/i.test(path)) return;
  const text = readFileSync(file,'utf8');
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:github_pat_|gh[pousr]_)[\w]{25,}/.test(text))
    throw Error('Possible credential in source');
  if (/\.json$/i.test(path)) {
    try { JSON.parse(text); } catch { throw Error('Invalid JSON'); }
  }
  if (/\.[cm]?js$/i.test(path) && spawnSync(process.execPath,['--check',file],{cwd:dir}).status!==0)
    throw Error('JavaScript syntax check failed');
  if (/\.html?$/i.test(path)) {
    const html = text.replace(/<!--[\s\S]*?-->/g,'');
    if (!/<html\b[^>]*\slang\s*=\s*["'][^"']+["']/i.test(html) ||
        !/<title\b[^>]*>\s*[^<\s][^<]*<\/title>/i.test(html) ||
        !/<meta\b[^>]*\sname\s*=\s*["']viewport["']/i.test(html))
      throw Error('Include document language, title and viewport');
    for (const tag of html.match(/<img\b[^>]*>/gi) || [])
      if (!/\salt\s*=\s*["']/i.test(tag)) throw Error('Image missing alt attribute');
  }
}

export function runTests(dir, tests) {
  return spawnSync(process.execPath,['--permission','--allow-fs-read='+dir,'--test',
    '--experimental-test-isolation=none','--test-reporter=tap',...tests],{
    cwd:dir,encoding:'utf8',timeout:60000,env:{PATH:process.env.PATH},
  });
}

export function checkSite(dir) {
  const paths = git(dir,'ls-files','--cached','--others','--exclude-standard','-z').split('\0').filter(Boolean);
  const tests = [];
  for (const path of paths) {
    try { validateFile(dir,path); }
    catch (error) { throw Error('Verification failed: '+path+' — '+error.message); }
    if (/^tests\/.*\.test\.mjs$/.test(path) && lstatSync(join(dir,path),{throwIfNoEntry:false})) tests.push(path);
  }
  if (tests.length && runTests(dir,tests).status!==0) throw Error('Verification failed: website tests');
  console.log('Checked',paths.length,'paths,',paths.filter(p=>/\.html?$/.test(p)).length,'HTML documents and',tests.length,'website test files.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkSite(ROOT);
