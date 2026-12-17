// Policy shared by npm run agent -- plan, run, next and watch.
export const policy = {
  repo: 'thangnc/orizora-website', project: 3, owner: 'thangnc',
  workers: 2, repairs: 2,
  required: ['branch-name/check', 'signed-commits/verify', 'ci/Website and harness'],
};

export function route(title, labels = []) {
  const text = [title, ...labels].join(' ');
  // Production and infrastructure changes need a human handoff.
  if (/\b(?:compose|record|produce|shoot|mix|master|edit)\b.*\b(?:audio|video|music|trailer|soundtrack)\b/i.test(text) ||
      /\b(?:deployment|deploy|dns|billing|credentials|production access)\b/i.test(text)) return null;
  return policy.owner;
}

// Legacy tickets use headings and prose instead of GitHub's dependency relation.
export function dependencies(body = '') {
  const references = new Set();
  let list = false;
  for (const raw of body.split('\n')) {
    const line = raw.replace(/[*`]/g,'').trim();
    if (!line) continue;
    if (/^#+\s/.test(line) || !/^(-|\d+\.)\s/.test(line)) list = false;
    const start = /^(?:#+\s*|-\s*)?(?:depends on|dependencies|blocked by|requires)\b:?\s*/i.exec(line);
    if (start) list = !line.slice(start[0].length).trim();
    if (!start && !list) continue;
    for (const match of line.matchAll(/(?:([\w.-]+\/[\w.-]+))?(?:#|\/issues\/)(\d+)/g))
      references.add((match[1] ?? policy.repo)+'#'+match[2]);
  }
  return [...references];
}

export function classify(issue) {
  const { title, labels, number } = issue;
  const owner = route(title, labels);
  const kind = title.split(/[:(]/)[0].toLowerCase();
  const kinds = { bug:'fix', fix:'fix', perf:'perf', 'tech-debt':'refactor', refactor:'refactor',
    chore:'chore', docs:'docs', test:'test', spike:'chore' };
  const type = labels.includes('bug') ? 'fix' : Object.hasOwn(kinds,kind) ? kinds[kind] : 'feat';
  const slug = title.replace(/^[^( :]+(\([^)]+\))?:\s*/, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-|-$/g, '') || 'task';
  const name = number + '-' + slug;
  const areas = labels.filter(l => l.startsWith('area:'));
  const priority = issue.priority || labels.find(l => /^P[012]$/.test(l)) || 'unranked';
  return { ...issue, owner, priority, type, name, branch: type + '/' + name,
    areas: areas.length ? areas : ['*'] };
}

export function reason(item, resume = false) {
  if (item.state !== 'OPEN' || !item.itemId || item.archived) return 'not an open board item';
  if (item.status !== (resume ? 'In progress' : 'Todo')) return 'status ' + item.status;
  if (!item.owner) return 'manual routing';
  if (item.assignees.some(a => a !== item.owner)) return 'another assignee';
  if (item.labels.some(l => /^(epic|blocked|on hold|wontfix|duplicate)$/i.test(l)) ||
      item.children || /^spike\b|^epic\b|^\w+\((ci|agent|hooks)\)|\b(hire|staffing|decide on|ship the release|publish the site|go live)\b/i.test(item.title)) return 'human planning or release';
  if (item.truncated) return 'incomplete dependency or assignment data';
  if (item.blockers.length) return 'blocked by ' + item.blockers.join(', ');
  if (item.prs.length) return 'existing pull request';
  return null;
}

export function conflict(a,b) {
  return a.includes('*') || b.includes('*') || a.some(x => b.includes(x));
}

export function schedule(items, active = [], limit = policy.workers) {
  const selected = [];
  const busy = active.slice();
  for (const item of items.slice().sort((a,b) => a.priority.localeCompare(b.priority) || a.number - b.number)) {
    if (selected.length >= limit || busy.length >= policy.workers) break;
    if (reason(item) || busy.some(j => j.number === item.number || conflict(j.areas,item.areas))) continue;
    selected.push(item);
    busy.push(item);
  }
  return selected;
}

export function gate(pr, job) {
  if (!job.verified || job.verified !== job.sha || job.reviewed !== job.sha ||
      pr.headRefOid !== job.sha || pr.baseRefOid !== job.base || pr.baseRefName !== 'main' ||
      pr.isCrossRepository || pr.headRefName !== job.branch || pr.number !== job.pr ||
      pr.state !== 'OPEN' || pr.isDraft) return 'stale evidence or unexpected PR';
  if (pr.reviewDecision === 'CHANGES_REQUESTED' || pr.reviewDecision === 'REVIEW_REQUIRED') return 'review required';
  const checks = pr.statusCheckRollup || [];
  for (const c of checks) {
    if (c.status && c.status !== 'COMPLETED' || c.state === 'PENDING') return 'pending';
    if ((c.conclusion ?? c.state) !== 'SUCCESS') return 'failed check: ' + (c.name || c.context);
  }
  if (policy.required.some(key => !checks.some(c => c.workflowName + '/' + c.name === key))) return 'pending';
  if (pr.mergeable === 'UNKNOWN' || pr.mergeStateStatus === 'UNKNOWN') return 'pending';
  return pr.mergeable === 'MERGEABLE' && pr.mergeStateStatus === 'CLEAN' ? null : 'merge blocked';
}
