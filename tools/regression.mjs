import {createHash} from 'node:crypto';
import { testFeatures } from './features.mjs';
import { testRules } from './rules.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Worker } from 'node:worker_threads';
import { chromium } from 'playwright';
import postcss from 'postcss';
import tailwind from 'tailwindcss';

const html = readFileSync('index.html', 'utf8');
const peerJS = readFileSync('node_modules/peerjs/dist/peerjs.min.js', 'utf8');
const { css } = await postcss([tailwind({
  content: [{ raw: html.split('<script>')[0], extension: 'html' }]
})]).process('@tailwind base; @tailwind utilities;', { from: undefined });

const failures = [];
const server = new Worker(new URL('./peer-server.mjs', import.meta.url));
const web = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});
let browser;
try {
  const [port] = await once(server, 'message');
  web.listen(0, '127.0.0.1');
  await once(web, 'listening');
  const origin = 'http://127.0.0.1:' + web.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  async function guest(label) {
    const page = await browser.newPage({ locale: 'ja-JP', serviceWorkers: 'block' });
    page.setDefaultTimeout(30000);
    page.on('console', m => {
      if (m.type() === 'error') failures.push(label + ' ' + m.text().slice(0, 150));
    });
    page.on('pageerror', e => {
      console.error(label, e);
      failures.push(label + ' ' + e.message);
    });
    // Only the signaling service and WebRTC peers are used, no public matchmaking.
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('http://127.0.0.1:' + port + '/')) return route.continue();
      if (url.startsWith(origin + '/')) return route.continue();
      if (url.startsWith('https://fonts.googleapis.com/')) return route.fulfill({ contentType: 'text/css', body: '' });
      if (url === 'https://cdn.tailwindcss.com/') return route.fulfill({
        contentType: 'application/javascript',
        body: 'document.head.appendChild(document.createElement("style")).textContent=' + JSON.stringify(css)
      });
      if (url === 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js') return route.fulfill({
        contentType: 'application/javascript',
        body: peerJS + `
          window.Peer = class extends window.Peer {
            constructor(id) {
              const opts = {host: location.hostname, port: ${port},
                secure: false, config: {iceServers: []}};
              if (id) super(id, opts);
              else super(opts);
            }
          };`
      });
      return route.abort();
    });
    await page.goto(origin);
    await page.waitForFunction(() => typeof enterMenuFromStartScreen === 'function' && typeof window.Peer === 'function');
    await page.click('#btn-start-guest');
    await page.waitForSelector('#btn-mag-hero-cpu');
    return page;
  }
  // Only the exact pre-fix v3626 bundle has a known stale highlight.
  const bundle = html.match(/id="ranevo-core-bundle-gz">([^<]+)/)[1];
  if (createHash('sha256').update(bundle).digest('hex') !== '692bf9f1b5492c90fb7738b2ab1cf662f9e2afc13c2d8e5955d2b8abdaf9efa4') {
    const page = await guest('Esc');
    await page.click('#btn-mag-hero-cpu');
    await page.selectOption('#practice-side-select','sente');
    await page.click('[onclick="startNewGame()"]');
    await ready(page,0);
    const square = page.locator('#board [data-r="6"][data-c="2"]');
    const initial = await square.getAttribute('class');
    await square.click();
    assert.notEqual(await square.getAttribute('class'),initial);
    await page.keyboard.press('Escape');
    assert.equal(await square.getAttribute('class'),initial);
    assert(await page.evaluate(()=>!selectedPiece && !validMoves.length));
    console.log('Esc redraw OK');
    await page.close();
  }
  await testFeatures(guest, move, ready);
  const cpu = await guest('CPU');
  await cpu.click('#btn-mag-hero-cpu');
  await cpu.selectOption('#practice-side-select', 'sente');
  await cpu.click('[onclick="startNewGame()"]');
  await ready(cpu, 0);
  assert.equal(await cpu.locator('#board [data-r][data-c]').count(), 81);
  const initial = await state(cpu);
  await move(cpu, 6, 2, 5, 2);
  await ready(cpu, 2);
  await cpu.click('#btn-undo-move');
  await ready(cpu, 0);
  assert.deepEqual(await state(cpu), initial);
  console.log('PASS guest, CPU response, undo');
  const seed = Number(process.env.TEST_SEED || 3467);
  console.log('Testing rules with seed', seed);
  const handicaps = await cpu.evaluate(testRules, seed);
  console.log('PASS handicaps:', handicaps, 'promotion, abilities and 1000 input cases');
  await cpu.close();

  const [host, guestPage] = await Promise.all([guest('host'), guest('guest')]);
  const players = [host, guestPage];
  await Promise.all(players.map(p => p.click('#btn-mag-hero-online')));
  await guestPage.click('[onclick="joinFriendRoom()"]');
  assert.match(await guestPage.innerText('#online-status-text'), /有効/);
  await host.click('[onclick="createFriendRoom()"]');
  await host.waitForFunction(() => document.querySelector('#room-id-display').value);
  await guestPage.fill('#room-id-input', await host.inputValue('#room-id-display'));
  await guestPage.click('[onclick="joinFriendRoom()"]');
  async function synced(n) {
    await Promise.all(players.map(p => ready(p, n)));
    const a = await state(host);
    assert.deepEqual(a, await state(guestPage));
    assert.equal(a.turn, n % 2 ? 'gote' : 'sente');
    assert.equal(a.board.flat().filter(Boolean).length + a.komadai.sente.length + a.komadai.gote.length, 40);
  }
  await synced(0);
  assert.deepEqual(await Promise.all(players.map(p => p.evaluate(() => mySide))), ['sente', 'gote']);
  console.log('PASS PeerJS room and initial position');
  const first = await state(host);
  await guestPage.click('#board [data-r="2"][data-c="4"]');
  await guestPage.click('#board [data-r="3"][data-c="4"]');
  assert.deepEqual(await state(guestPage), first, 'cannot move out of turn');
  await move(host, 6, 4, 5, 4);
  await synced(1);
  await move(guestPage, 2, 4, 3, 4);
  await synced(2);
  await move(host, 5, 4, 4, 4);
  await synced(3);
  await move(guestPage, 3, 4, 4, 4);
  await synced(4);
  assert.deepEqual((await state(host)).komadai.gote, ['P']);
  console.log('PASS WebRTC moves both ways, turn enforcement and capture');
  await host.click('#btn-game-options');
  await host.click('#btn-resign');
  await host.click('#btn-confirm-yes');
  await Promise.all(players.map(p => p.waitForSelector('#result-modal')));
  assert.match(await guestPage.innerText('#result-title'), /勝/);
  await guestPage.click('#btn-rematch');
  await synced(0);
  assert.deepEqual(await state(guestPage), first, 'rematch resets board and hands');
  assert.deepEqual(await Promise.all(players.map(p => p.evaluate(() => mySide))), ['gote', 'sente']);
  console.log('PASS resignation and rematch');
  assert.deepEqual(failures, []);
} finally {
  await browser?.close();
  web.close();
  await server.terminate();
}

async function ready(page, n) {
  await page.waitForFunction(expected => isGameActive && !isProcessingTurn &&
    moveCount === expected && !isAnyPromotionFlowPending() && Date.now() >= blockNextClickUntil, n)
    .catch(async err => {
      const status = await page.evaluate(() => ({
        active: isGameActive, turn, mySide, moveCount, isProcessingTurn,
        ice: netConn?.peerConnection?.iceConnectionState,
        lobby: document.querySelector('#online-status-text')?.innerText
      }));
      throw new Error('Expected move ' + n + ', got ' + JSON.stringify(status), { cause: err });
    });
}

async function state(page) {
  return page.evaluate(() => ({
    board: board.map(row => row.map(p => p && [p.player, p.type])),
    komadai, turn, moveCount
  }));
}

async function move(page, r, c, toR, toC) {
  const cell = (y, x) => '#board [data-r="' + y + '"][data-c="' + x + '"]';
  await page.click(cell(r, c));
  await page.click(cell(toR, toC));
}
