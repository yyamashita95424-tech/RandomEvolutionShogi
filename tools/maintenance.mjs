// Trusted main only. Treat the proposed tree as data. Never run or check out PR code.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const repo = 'yyamashita95424-tech/RandomEvolutionShogi';
const owner = repo.split('/')[0];
const bytes = (cmd, args) => execFileSync(cmd,args,{maxBuffer:16*1024*1024});
const git = (...args) => bytes('git',args).toString().trim();
const api = (path,...args) => JSON.parse(bytes('gh',['api','repos/'+repo+'/'+path,...args]));
// The read-only PR workflow tests game behavior. Here the trusted main
// workflow verifies the scope, without executing any proposed HTML or JS.
export function gameUpdate(original, names, readBlob) {
  const version = html => html.match(/<title>[^<]*\(v(\d+)\.(\d+)\)<\/title>/i);
  const current = version(original);
  if (!current) return false;
  const copy = 'random_evolution_shogi_ranevoshogi_v'+current[1]+'_'+current[2]+'.html';
  if (names.length !== 2 || names[0] !== 'index.html' || names[1] !== copy) return false;
  const body = readBlob('index.html');
  if (!body.length || body.length >= 8*1024*1024 || !body.equals(readBlob(copy))) return false;
  const next = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(body);
  const proposed = version(next);
  return next !== original && proposed?.[1] === current[1] && proposed[2] === current[2];
}

export function eligible(p, sha, base) {
  return p.state === 'open' && p.draft === false && p.base.ref === 'main' && p.base.sha === base &&
    p.head.repo?.full_name === repo && p.user.login === owner && p.head.sha === sha &&
    /^gemini\/fix-\d{8}-\d{4}$/.test(p.head.ref) && p.changed_files === 2 && p.commits === 1 &&
    !p.comments && !p.review_comments && !p.requested_reviewers.length && !p.requested_teams.length;
}

async function run() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH));
  const w = event.workflow_run;
  assert.equal(process.env.GITHUB_REPOSITORY,repo);
  assert.equal(w.workflow_id, api('actions/workflows/shogi.yml').id);
  assert.equal(w.event,'pull_request');
  assert.equal(w.conclusion,'success');
  assert.equal(w.head_repository.full_name,repo);
  const head = w.head_sha, base = git('rev-parse','HEAD');
  assert.match(head,/^[0-9a-f]{40}$/);
  const open = () => api('pulls?state=open&base=main&per_page=2');
  const prs = open();
  if (prs.length !== 1 || prs[0].head.sha !== head) return console.log('Skip: competing or stale PR');
  const path = 'pulls/'+prs[0].number;
  const p = api(path);
  if (!eligible(p,head,base)) return console.log('Manual review required');
  assert.equal(w.head_branch,p.head.ref);
  assert.equal(git('rev-parse',head+'^'),base);
  const original = readFileSync('index.html','utf8');
  const names = bytes('git',['diff','--no-renames','--name-only','-z',base,head])
    .toString().split('\0').slice(0,-1);
  const allowed = gameUpdate(original,names,name=>{
    assert.match(git('ls-tree',head,name),/^100644 blob /);
    return bytes('git',['show',head+':'+name]);
  });
  if (!allowed) return console.log('Manual review: expected matching current game files');
  const jobs = api('actions/runs/'+w.id+'/jobs').jobs;
  assert(jobs.some(j=>j.name==='shogi-regression' && j.conclusion==='success'));
  const live = await fetch('https://yyamashita95424-tech.github.io/RandomEvolutionShogi/?before='+head,
    {signal:AbortSignal.timeout(30000),redirect:'error'});
  assert(live.ok && Buffer.from(await live.arrayBuffer()).equals(Buffer.from(original)), 'Previous release is not live');
  assert.equal(api('pages').build_type,'workflow');
  assert.equal(api('commits/main').sha,base);
  assert.equal(open().length,1);
  assert.equal(api(path+'/reviews').length,0);
  const latest = api(path);
  assert(eligible(latest,head,base) && latest.mergeable_state==='clean');
  console.log('Approved tested game update',head);
  const result = api(path+'/merge','-X','PUT','-f','merge_method=squash','-f','sha='+head,
    '-f','commit_title=Gemini bug fix (#'+p.number+')');
  assert(result.merged && result.sha === api('commits/main').sha);
  // Merges by GITHUB_TOKEN do not reliably emit push workflows.
  bytes('gh',['api','repos/'+repo+'/actions/workflows/pages.yml/dispatches','-X','POST','-f','ref=main','-f','inputs[expected]='+result.sha]);
  console.log('Dispatched Pages',result.sha);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
