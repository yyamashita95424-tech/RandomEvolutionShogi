// Trusted main only. Treat the proposed tree as data. Never run or check out PR code.
import {execFileSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const repo = 'yyamashita95424-tech/RandomEvolutionShogi';
const owner = repo.split('/')[0];
const core = /(<script type="text\/plain" id="ranevo-core-bundle-gz">)([A-Za-z0-9+/=]+)<\/script>/;
const bytes = (cmd, args) => execFileSync(cmd,args,{maxBuffer:16*1024*1024});
const git = (...args) => bytes('git',args).toString().trim();
const api = (path,...args) => JSON.parse(bytes('gh',['api','repos/'+repo+'/'+path,...args]));
const decode = data => new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);

export function escapeFix(js) {
  const start = js.indexOf('function initGameBoardEscapeDeselect() {');
  const end = js.indexOf('\nfunction ',start+1);
  if (start < 0 || end < 0) return js;
  const handler = js.slice(start,end);
  if (!handler.includes("if (typeof renderBoard === 'function') renderBoard();") ||
      !handler.includes("if (e.key !== 'Escape') return;")) return js;
  return js.slice(0,start) + handler
    .replace("if (e.key !== 'Escape') return;", "if (e.key !== 'Escape' || e.defaultPrevented) return;")
    .replace("if (typeof renderBoard === 'function') renderBoard();", "if (typeof render === 'function') render();") + js.slice(end);
}

export function classify(base, next) {
  if (base === next) return null;
  const a = base.match(core), b = next.match(core);
  if (!a || !b) return null;
  if (a[2] !== b[2]) {
    // One reviewed keyboard fix only, including byte-for-byte equality outside it.
    if (a.index !== b.index || base.replace(core,'') !== next.replace(core,'')) return null;
    const unpack = x => decode(gunzipSync(Buffer.from(x,'base64'),{maxOutputLength:8*1024*1024}));
    const old = unpack(a[2]), fixed = escapeFix(old);
    return fixed !== old && fixed === unpack(b[2]) ? 'escape-redraw' : null;
  }
  // Only an existing, short accessible label or tooltip on one static button.
  const lines = base.split('\n'), changed = next.split('\n');
  if (lines.length !== changed.length) return null;
  const edits = lines.flatMap((line,i) => line !== changed[i] ? [i] : []);
  if (edits.length !== 1) return null;
  const i = edits[0], line = lines[i];
  if (!/^<button [^>]* id="btn-[a-z0-9-]+"/.test(line) ||
      i <= lines.findIndex(l=>l.startsWith('<body')) || i >= lines.findIndex(l=>l.includes('id="ranevo-core-bundle-gz"'))) return null;
  const attribute = / (aria-label|title)="([\p{L} 、。・（）ー！？]{1,60})"/gu;
  for (const match of line.split('>')[0].matchAll(attribute)) {
    const prefix = line.slice(0,match.index), suffix = line.slice(match.index+match[0].length);
    const replacement = changed[i].slice(prefix.length,changed[i].length-suffix.length);
    if (changed[i] !== prefix+replacement+suffix) continue;
    const [m] = replacement.matchAll(attribute);
    if (m && m[0] === replacement && m[1] === match[1] && m[2].trim() && m[2].length <= 60) return 'button-label';
  }
  return null;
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
  const version = original.match(/<title>[^<]*\(v(\d+)\.(\d+)\)/);
  const copy = 'random_evolution_shogi_ranevoshogi_v'+version[1]+'_'+version[2]+'.html';
  const names = git('diff','--no-renames','--name-only',base,head).split('\n');
  if (names.join('\n') !== 'index.html\n'+copy) return console.log('Manual review: files');
  for (const name of names) assert.match(git('ls-tree',head,name),/^100644 blob /);
  const body = bytes('git',['show',head+':index.html']);
  assert(body.length < 8*1024*1024 && body.equals(bytes('git',['show',head+':'+copy])));
  const kind = classify(original,decode(body));
  if (!kind) return console.log('Manual review: outside allowed changes');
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
  console.log('Approved',kind,head);
  const result = api(path+'/merge','-X','PUT','-f','merge_method=squash','-f','sha='+head,
    '-f','commit_title=Maintenance '+kind+' (#'+p.number+')');
  assert(result.merged && result.sha === api('commits/main').sha);
  // Merges by GITHUB_TOKEN do not reliably emit push workflows.
  bytes('gh',['api','repos/'+repo+'/actions/workflows/pages.yml/dispatches','-X','POST','-f','ref=main','-f','inputs[expected]='+result.sha]);
  console.log('Dispatched Pages',result.sha);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
