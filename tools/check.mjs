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
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
if (tags.length !== html.match(/<script\b/gi)?.length) throw Error('script タグの対応を確認してください');
const inline = tags.filter(([, attrs]) => !/\bsrc\s*=/i.test(attrs));
if (!inline.length) throw Error('インライン JS がありません');
for (const tag of inline) {
  const result = spawnSync(process.execPath, ['--check', '-'], { input: tag[2], encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error('index.html の ' + html.slice(0, tag.index).split('\n').length + ' 行目から始まる script', result.stderr);
    process.exit(1);
  }
}
console.log('v' + version + ' | HTML 一致 | インライン JS ' + inline.length + ' 本の構文 OK');
