import {verifyLabels} from './release.mjs';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const bytes = readFileSync('index.html');
if (bytes.includes(0)) throw Error('HTML 内の NUL 文字はブラウザで置換されます。\\x00 と記述してください');
const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const version = html.match(/<title>[^<]*\(v(\d+\.\d+)\)<\/title>/i)?.[1];
if (!version) throw Error('タイトルからバージョンを取得できません');
const copy = 'random_evolution_shogi_ranevoshogi_v' + version.replace('.', '_') + '.html';
if (!bytes.equals(readFileSync(copy))) throw Error('index.html と ' + copy + ' が一致しません');
verifyLabels(html);
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
if (tags.length !== html.match(/<script\b/gi)?.length) throw Error('script タグの対応を確認してください');
const inline = tags.filter(([, attrs]) => !/\bsrc\s*=/i.test(attrs));
if (!inline.length) throw Error('インライン JS がありません');
// v3494 以降はブラウザと同じ境界で展開して個別に検査する。
const scripts = [];
const bundles = new Set();
for (const tag of inline) {
  if (!tag[1].includes('type="text/plain"')) {
    scripts.push(tag);
    continue;
  }
  const id = tag[1].match(/id="(ranevo-(?:core-bundle|i18n-exact|i18n-keys)-gz)"/)?.[1];
  if (!id || bundles.has(id)) throw Error('不明または重複したデータ ' + tag[1]);
  bundles.add(id);
  const data = gunzipSync(Buffer.from(tag[2], 'base64'), { maxOutputLength: 16000000 });
  const text = new TextDecoder('utf-8', { fatal:true }).decode(data);
  if (id === 'ranevo-core-bundle-gz') {
    const parts = text.split('\n/*__RANEVO_SCRIPT_BOUNDARY_V3494__*/\n');
    if (parts.length < 3 || parts.some(part => !part.trim())) throw Error('ゲーム本体の構成が不正です');
    for (const part of parts) scripts.push({2:part, index:tag.index});
  } else if (!Object.keys(JSON.parse(text)).length) throw Error('翻訳辞書が空です');
}
if (bundles.size !== 3) throw Error('圧縮データが不足しています');
for (const tag of scripts) {
  const result = spawnSync(process.execPath, ['--check', '-'], { input: tag[2], encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error('index.html の ' + html.slice(0, tag.index).split('\n').length + ' 行目から始まる script', result.stderr);
    process.exit(1);
  }
}
console.log('v' + version + ' | HTML 一致 | インライン JS ' + scripts.length + ' 本の構文 OK');
