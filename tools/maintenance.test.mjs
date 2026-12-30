import {nextVersion,stamp,verifyLabels,versionOf} from './release.mjs';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {gameUpdate,eligible} from './maintenance.mjs';

const files = ['index.html','random_evolution_shogi_ranevoshogi_v3626_1.html'];
const original = '<title>Game (v3626.0)</title><button>対局</button><script>move()</script>';
const bumped = original.replace("v3626.0","v3626.1");
const update = bumped.replace('move()', 'if (canMove()) move()');
test('game logic and UI fixes may ship with matching release files',()=>{
  for (const next of [update,bumped.replace('対局','対局開始')]) {
    assert(gameUpdate(original,files,()=>Buffer.from(next)));
  }
});
test('never load proposed tests, workflows, or old release paths',()=>{
  for (const path of ['tools/check.mjs','.github/workflows/shogi.yml','random_evolution_shogi_ranevoshogi_v3625_0.html']) {
    for (const names of [[...files,path],['index.html',path],[path,files[1]]]) {
      assert(!gameUpdate(original,names,()=>assert.fail('unexpected file read')));
    }
  }
});
test('reject mismatched, empty, unchanged and incorrectly numbered files',()=>{
  assert(!gameUpdate(original,files,name=>Buffer.from(name===files[0]?update:original)));
  for (const next of ['',original,update.replace('3626.1','3626.0'),update.replace('3626.1','3626.2'),update.replace('3626','3627')]) {
    assert(!gameUpdate(original,files,()=>Buffer.from(next)));
  }
});
test('reject forks, stale heads, extra files, drafts and discussions',()=>{
  const p={state:'open',draft:false,base:{ref:'main',sha:'b'},user:{login:'yyamashita95424-tech'},
    head:{sha:'h',ref:'gemini/fix-20261230-1200',repo:{full_name:'yyamashita95424-tech/RandomEvolutionShogi'}},
    changed_files:2,commits:1,comments:0,review_comments:0,requested_reviewers:[],requested_teams:[]};
  assert(eligible(p,'h','b'));
  for(const change of [{head:{...p.head,repo:null}},{head:{...p.head,sha:'x'}},{head:{...p.head,ref:'codex/other'}},{draft:true},{comments:1},
      {changed_files:3},{commits:2},{requested_reviewers:['someone']},{user:{login:'someone'}}]) {
    assert(!eligible({...p,...change},'h','b'));
  }
});

test('release sequence uses integers and updates the compressed game and HTML',()=>{
  assert.equal(nextVersion('3626.9'),'3626.10');
  assert.equal(nextVersion('3626.10'),'3626.11');
  const html = readFileSync('index.html','utf8');
  const from = versionOf(html), to = nextVersion(from);
  const next = stamp(html,from,to);
  assert.equal(versionOf(next),to);
  assert.throws(()=>verifyLabels(next.replace('v'+to,'v'+from)));
  assert.throws(()=>stamp(next,from,to));
});
