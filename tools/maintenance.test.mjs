import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,eligible,escapeFix} from './maintenance.mjs';
import {gzipSync} from 'node:zlib';

const button = '<button type="button" id="btn-resign" aria-label="投了する">投了</button>';
const old = "function initGameBoardEscapeDeselect() {\nif (e.key !== 'Escape') return;\nif (typeof renderBoard === 'function') renderBoard();\n}\nfunction other() {}";
const html = js => ['<body>',button,'<script type="text/plain" id="ranevo-core-bundle-gz">'+gzipSync(js).toString('base64')+'</script>'].join('\n');
const base = html(old);
test('only one plain label or exact Esc patch',()=>{
  assert.equal(classify(base,base.replace('投了する','対局を投了する')),'button-label');
  assert.equal(classify(base,html(escapeFix(old))),'escape-redraw');
  for(const other of [base,base.replace('投了する','a" onclick="x'),base.replace('投了<','退出<'),
      html(old+'x'),html(escapeFix(old)+'x'),html(escapeFix(old)).replace('投了する','終了')]) {
    assert.equal(classify(base,other),null);
  }
});
test('reject forks, stale heads, extra files, drafts and discussions',()=>{
  const p={state:'open',draft:false,base:{ref:'main',sha:'b'},user:{login:'yyamashita95424-tech'},
    head:{sha:'h',ref:'gemini/fix-20261230-1200',repo:{full_name:'yyamashita95424-tech/RandomEvolutionShogi'}},
    changed_files:2,commits:1,comments:0,review_comments:0,requested_reviewers:[],requested_teams:[]};
  assert(eligible(p,'h','b'));
  for(const change of [{head:{...p.head,repo:null}},{head:{...p.head,sha:'x'}},{draft:true},{comments:1},
      {changed_files:3},{commits:2},{requested_reviewers:['someone']},{user:{login:'someone'}}]) {
    assert(!eligible({...p,...change},'h','b'));
  }
});
