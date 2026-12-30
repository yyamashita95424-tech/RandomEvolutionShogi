import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trimEnd();
const [, , ref = 'origin/main', ...ranges] = process.argv;
const resolve = rev => git('rev-parse', '--verify', '--end-of-options', rev + '^{commit}');
const head = resolve('HEAD');
const base = git('merge-base', resolve(ref), head);
if (git('status', '--porcelain', '--', 'index.html')) throw Error('index.html の変更を先にコミットしてください');
const diff = git('diff', '--no-ext-diff', '--no-textconv', '--text', '-U12', base, head, '--', 'index.html');
const lines = readFileSync('index.html', 'utf8').split('\n');
const excerpts = ranges.map(range => {
  const [start, end] = range.split('-').map(Number);
  if (!/^\d+-\d+$/.test(range) || start < 1 || end < start || end > lines.length)
    throw Error('行範囲を確認してください ' + range);
  return 'index.html L' + range + '\n' + lines.slice(start - 1, end).join('\n');
});
if (!diff && !ranges.length) throw Error('ゲームの差分がありません。例: node tools/handoff.mjs origin/main 10021-10040');
console.log([
  readFileSync('GEMINI.md', 'utf8'),
  '対象 https://github.com/yyamashita95424-tech/RandomEvolutionShogi/blob/' + head + '/index.html',
  '基準 ' + base,
  '対象コミット ' + head,
  diff || 'ゲーム差分なし。以下の指定範囲をレビューしてください。',
  ...excerpts
].join('\n\n').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, c => '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0')));
