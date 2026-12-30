import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {gzipSync, gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const bundle = /(<script type="text\/plain" id="ranevo-core-bundle-gz">)([A-Za-z0-9+/=]+)(<\/script>)/;
const unpack = b64 => new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(
  gunzipSync(Buffer.from(b64,'base64'),{maxOutputLength:16000000}));
export const versionOf = html => html.match(/<title>[^<]*\(v(\d+\.\d+)\)<\/title>/i)?.[1];
export const filename = version => 'random_evolution_shogi_ranevoshogi_v'+version.replace('.','_')+'.html';
export function nextVersion(version) {
  const [major,patch] = version.split('.');
  return major+'.'+(BigInt(patch)+1n);
}

function labels(text,version) {
  return text.split('v'+version).length-1;
}
export function verifyLabels(html) {
  const version = versionOf(html);
  const encoded = html.match(bundle)?.[2];
  assert(version && encoded,'Missing version or game bundle');
  const core = unpack(encoded);
  assert(labels(html,version)>=6 && labels(core,version)>=6 &&
    core.includes("document.title = 'Random Evolution Shogi - #RanEvoShogi (v"+version+")'"),
    'Release labels differ between HTML and game script');
}

export function stamp(html,from,to) {
  assert.equal(versionOf(html),from);
  const replace = s => s.replaceAll('v'+from,'v'+to);
  const result = replace(html.replace(bundle,(_,start,data,end)=>
    start+gzipSync(replace(unpack(data)),{level:9}).toString('base64')+end));
  verifyLabels(result);
  return result;
}

function main() {
  const check = process.argv[2] === '--check';
  const ref = check ? process.argv[3] : 'origin/main';
  if (check) assert.match(ref,/^[0-9a-f]{40}$/);
  const base = execFileSync('git',['show',ref+':index.html'],{encoding:'utf8',maxBuffer:16000000});
  const html = readFileSync('index.html','utf8');
  const current = versionOf(base), next = nextVersion(current);
  const target = filename(next);
  if (html===base) return console.log('No game update');
  if (check || versionOf(html)===next) {
    assert.equal(versionOf(html),next,'Run node tools/release.mjs before committing');
    verifyLabels(html);
    assert(readFileSync(target,'utf8')===html,'Versioned copy mismatch');
    return console.log('Verified v'+next);
  }
  assert(readFileSync(filename(current),'utf8')===base,'Keep the old version unchanged');
  const result = stamp(html,current,next);
  if (existsSync(target)) assert(readFileSync(target,'utf8')===result,'Conflicting file '+target);
  else writeFileSync(target,result,{flag:'wx'});
  writeFileSync('index.html',result);
  console.log('Prepared v'+next+' — commit index.html and '+target);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
