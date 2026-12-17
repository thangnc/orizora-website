// GitHub Projects v2 adapter for npm run agent. Only operate on this repository's items.
import { command } from './commands.mjs';
import { classify, dependencies, policy } from './policy.mjs';

const [owner, repo] = policy.repo.split('/');
const fields = `number title state url body
  labels(first:50){nodes{name} pageInfo{hasNextPage}}
  assignees(first:20){nodes{login} pageInfo{hasNextPage}}
  blockedBy(first:50){nodes{state number repository{nameWithOwner}} pageInfo{hasNextPage}}
  subIssuesSummary{total}
  closedByPullRequestsReferences(first:20,includeClosedPrs:false){nodes{number}}
  projectItems(first:30){nodes{id isArchived project{id}
    status:fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}}
    priority:fieldValueByName(name:"Priority"){... on ProjectV2ItemFieldSingleSelectValue{name}}}}`;
const prFields = 'number,url,body,state,baseRefName,baseRefOid,headRefName,headRefOid,isCrossRepository,isDraft,mergeable,mergeStateStatus,reviewDecision,statusCheckRollup,mergeCommit';

export class GitHub {
  constructor(exec = command) { this.exec = exec; }
  gh(...args) { return this.exec('gh', [...args, '--repo', policy.repo]); }
  query(query, variables = {}) {
    const result = JSON.parse(this.exec('gh', ['api','graphql','--input','-'], undefined,
      JSON.stringify({query, variables})));
    if (result.errors?.length || !result.data) throw Error('GitHub returned incomplete data');
    return result.data;
  }
  connect() {
    const {viewer, repository, user} = this.query(`query {
      viewer{login}
      repository(owner:"${owner}",name:"${repo}"){id projectsV2(first:30){nodes{id}}
        assignableUsers(first:100){nodes{login}}}
      user(login:"${owner}"){projectV2(number:${policy.project}){id title closed
        fields(first:50){nodes{...on ProjectV2SingleSelectField{id name options{id name}}}}}}
    }`);
    const p = user.projectV2;
    if (viewer.login !== policy.owner || !p || p.closed || p.title !== 'ORIZORA' ||
        !repository.projectsV2.nodes.some(n => n.id === p.id)) throw Error('Check the GitHub account and ORIZORA project link');
    this.project = p;
    this.users = repository.assignableUsers.nodes.map(u => u.login);
    if (!this.users.includes(policy.owner)) throw Error('Website owner is not assignable');
    for (const value of ['Todo','In progress','Done']) this.option('Status',value);
    return this;
  }
  option(field, value) {
    const f = this.project.fields.nodes.find(n => n.name === field);
    const o = f?.options.find(n => n.name === value);
    if (!o) throw Error('Unknown project option ' + field + ' ' + value);
    return [f.id, o.id];
  }
  parse(issue) {
    const board = issue.projectItems.nodes.find(it => it.project.id === this.project.id);
    const blockers = new Set(issue.blockedBy.nodes.filter(n=>n.state==='OPEN').map(n=>n.repository.nameWithOwner+'#'+n.number));
    for (const ref of dependencies(issue.body)) {
      const [repoName,ticket] = ref.split('#');
      if (![policy.repo,'thangnc/orizora-kagemichi','thangnc/orizora-kagemichi-assets','thangnc/orizora-strategy'].includes(repoName) || !ticket ||
          this.exec('gh',['api','repos/'+repoName+'/issues/'+ticket,'--jq','.state'])!=='closed') blockers.add(ref);
    }
    return classify({number:issue.number, title:issue.title, state:issue.state, url:issue.url,
      itemId:board?.id, status:board?.status?.name, priority:board?.priority?.name, archived:board?.isArchived,
      labels:issue.labels.nodes.map(n=>n.name), assignees:issue.assignees.nodes.map(n=>n.login),
      children:issue.subIssuesSummary.total, prs:issue.closedByPullRequestsReferences.nodes.map(n=>n.number),
      truncated:[issue.labels,issue.assignees,issue.blockedBy].some(c=>c.pageInfo.hasNextPage),
      blockers:[...blockers]});
  }
  list() {
    const all = [];
    let after = null;
    do {
      const {repository} = this.query(`query($after:String){repository(owner:"${owner}", name:"${repo}"){
        issues(first:40,after:$after,states:OPEN){nodes{${fields}} pageInfo{hasNextPage endCursor}}}}`, {after});
      all.push(...repository.issues.nodes.map(n=>this.parse(n)).filter(n=>n.itemId && !n.archived));
      after = repository.issues.pageInfo.hasNextPage ? repository.issues.pageInfo.endCursor : null;
    } while (after);
    return all;
  }
  issue(number) {
    const {repository} = this.query(`query($number:Int!){repository(owner:"${owner}",name:"${repo}"){
      issue(number:$number){${fields} comments(last:30){nodes{body}}}}}`, {number});
    const i = repository.issue;
    if (!i) throw Error('Issue not found');
    return {...this.parse(i), body:i.body, comments:i.comments.nodes.map(n=>n.body)};
  }
  set(item,field,value) {
    const [id,option] = this.option(field,value);
    if (!item.itemId || item.archived) throw Error('Missing active board item');
    this.exec('gh',['project','item-edit','--project-id',this.project.id,'--id',item.itemId,
      '--field-id',id,'--single-select-option-id',option]);
  }
  assign(item) {
    if (!item.owner || !this.users.includes(item.owner) || item.truncated ||
        item.assignees.some(a=>a!==item.owner)) throw Error('Check responsibility and existing assignees');
    if (!item.assignees.includes(item.owner))
      this.gh('issue','edit',String(item.number),'--add-assignee',item.owner);
    const fresh = this.issue(item.number);
    if (fresh.assignees.length !== 1 || fresh.assignees[0] !== item.owner ||
        fresh.owner !== item.owner || fresh.itemId !== item.itemId) throw Error('Assignment changed or not confirmed');
    return fresh;
  }
  status(item,value) {
    if (item.status !== value) this.set(item,'Status',value);
    const fresh = this.issue(item.number);
    if (fresh.itemId !== item.itemId || fresh.status !== value ||
        !fresh.assignees.includes(item.owner)) throw Error('Project update not confirmed');
    return fresh;
  }
  findPR(branch) {
    const prs = JSON.parse(this.gh('pr','list','--head',branch,'--state','all','--json','number,state'));
    if (prs.length > 1) throw Error('Multiple PRs for branch, inspect manually');
    return prs[0]?.number;
  }
  pr(n) { return JSON.parse(this.gh('pr','view',String(n),'--json',prFields)); }
  open(branch,title,path) {
    this.gh('pr','create','--head',branch,'--base','main','--title',title,'--body-file',path);
    return this.findPR(branch);
  }
  merge(job) {
    this.gh('pr','merge',String(job.pr),'--merge','--match-head-commit',job.sha);
  }
}
