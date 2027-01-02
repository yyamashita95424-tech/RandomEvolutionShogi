import { testButtons } from './buttons.mjs';
import { testFeatures } from './features.mjs';
import { testRules } from './rules.mjs';
import { testCpuDecisions, testPracticeLadder } from './ai.mjs';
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
  // The skill filter is rendered by compressed JS after the initial HTML loads.
  safelist: ['sticky', 'top-0', 'z-10'],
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
  async function guest(label, layout) {
    const page = await browser.newPage({ locale: 'ja-JP', serviceWorkers: 'block',
      ...(layout ? { isMobile: true, hasTouch: true, viewport: {width:390,height:844} } : {}) });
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
    if (layout) {
      const selector = '#display-mode [data-mode="' + layout + '"]';
      await page.tap(selector);
      assert.equal(await page.getAttribute(selector,'aria-pressed'),'true');
    }
    await page.click('#btn-start-guest');
    await page.waitForSelector('#btn-mag-hero-cpu');
    return page;
  }
  for (const layout of ['mobile', 'pc']) {
    await testButtons(guest, layout);
    const page = await guest('Esc', layout);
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
    await testMatchLayout(page, layout);
    await page.close();
  }
  await testFeatures(guest, move, ready);
  const decisions = await guest('CPU decisions');
  await decisions.evaluate(testCpuDecisions);
  await decisions.close();
  console.log('PASS practice difficulty, forced replies and capture checks for both sides');
  const ladder = await guest('Practice levels');
  await ladder.click('#btn-mag-hero-cpu');
  await ladder.evaluate(testPracticeLadder);
  await ladder.close();
  console.log('PASS intro, level selection, rematch, resume and parallel CPU');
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
  await host.click('#online-screen [data-rule="fischer"]');
  assert.match(await host.innerText('#online-rule-summary'),/5分 \+ 1手3秒加算/);
  await host.click('[onclick="createFriendRoom()"]');
  await host.waitForFunction(() => document.querySelector('#room-id-display').value);
  await guestPage.fill('#room-id-input', await host.inputValue('#room-id-display'));
  await guestPage.click('[onclick="joinFriendRoom()"]');
  async function synced(n) {
    await Promise.all(players.map(p => ready(p, n)));
    if (n === 0) {
      for (const p of players) {
        assert.deepEqual(await p.evaluate(() => [activeTimeRule, timeRemaining.gote]), ['fischer',300000]);
        assert.equal(await p.textContent('#top-clock-sub'),'+3秒/手');
      }
    }
    const a = await state(host);
    assert.deepEqual(a, await state(guestPage));
    assert.equal(a.turn, n % 2 ? 'gote' : 'sente');
    assert.equal(a.board.flat().filter(Boolean).length + a.komadai.sente.length + a.komadai.gote.length, 40);
  }
  await synced(0);
  await guestPage.setViewportSize({width:390,height:844});
  const guestBoard = await guestPage.locator('#board').boundingBox();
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
  assert.deepEqual(await guestPage.locator('#board').boundingBox(), guestBoard);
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
  await Promise.all(players.map(p => p.close()));

  // A ranked match resets the session on both peers. Check that subsequent
  // messages still reach the game and carry the mover's updated clock.
  for (const [key, lobby, initial] of [['10min', '10min', 600000], ['fischer', 'fischer5plus3', 300000]]) {
    const pair = await Promise.all([guest('ranked-host'), guest('ranked-guest')]);
    await Promise.all(pair.map(async p => {
      await p.click('#btn-mag-hero-ranked');
      if (key === 'fischer') await p.click('#ranked-screen [data-rule="fischer"]');
      assert.equal(await p.evaluate(() => selectedTimeRule), key);
    }));
    await pair[0].click('#btn-start-ranked');
    await pair[0].waitForFunction(() => netPeer?.open);
    assert.ok((await pair[0].evaluate(() => netPeer.id)).startsWith('shogi-ranked-' + lobby + '-r'));
    await pair[1].click('#btn-start-ranked');
    await Promise.all(pair.map(p => ready(p, 0)));
    for (const p of pair) {
      assert.deepEqual(await p.evaluate(() => [activeTimeRule, timeRemaining.gote, rankedOpponent.isBot]),
        [key, initial, false]);
    }
    const firstPlayer = await pair[0].evaluate(() => mySide === 'sente') ? 0 : 1;
    await move(pair[firstPlayer], 6, 4, 5, 4);
    await Promise.all(pair.map(p => ready(p, 1)));
    assert.equal(await pair[0].evaluate(() => timeRemaining.sente), await pair[1].evaluate(() => timeRemaining.sente));
    await move(pair[1 - firstPlayer], 2, 4, 3, 4);
    await Promise.all(pair.map(p => ready(p, 2)));
    assert.equal(await pair[0].evaluate(() => timeRemaining.gote), await pair[1].evaluate(() => timeRemaining.gote));
    assert.deepEqual(await state(pair[0]), await state(pair[1]));
    await Promise.all(pair.map(p => p.close()));
    console.log('PASS ranked WebRTC board and clock synchronization', key);
  }
  assert.deepEqual(failures, []);
} finally {
  await browser?.close();
  web.close();
  await server.terminate();
}

async function testMatchLayout(page, layout) {
  await page.evaluate(() => {
    komadai.sente = [...'PLNSGBRPP'];
    komadai.gote = [...'PLNSGBRPP'];
    render();
  });
  for (const [width,height] of [[390,844],[320,568],[568,320],[844,390],[1280,720]]) {
    await page.setViewportSize({width,height});
    const board = await page.locator('#board').boundingBox();
    const hand = await page.locator('#bottom-komadai').boundingBox();
    const label = layout + ' ' + width + 'x' + height;
    assert.ok(Math.abs(board.width - board.height) < 1 && board.width > 160, label);
    if (layout === 'mobile' && height > 550) assert.ok(hand.y >= board.y + board.height, label);
    else assert.ok(hand.x >= board.x + board.width, label);
    await page.mouse.move(board.x + board.width/2, board.y + board.height/2);
    await page.mouse.wheel(0, 600);
    const clipped = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const screen = document.getElementById('game-screen');
      if (scrollX || scrollY || screen.scrollTop || screen.scrollLeft) return ['scrolled'];
      const hands = document.querySelectorAll('.komadai-fixed-7grid > div');
      if (hands.length !== 14) return ['missing hand pieces'];
      const controls = document.querySelectorAll('#board, #top-clock-display, #bottom-clock-display, #btn-game-options, .komadai-fixed-7grid > div');
      return [...controls].filter(el => {
        const r = el.getBoundingClientRect();
        return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight ||
          !el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
      }).map(el => el.id || 'hand piece');
    });
    assert.deepEqual(clipped, [], label);
    assert.deepEqual(await page.locator('#board').boundingBox(), board, label);
  }
  await page.tap('#bottom-komadai > div:last-child');
  assert.equal(await page.evaluate(() => selectedPiece?.fromKomadai), true);
  console.log('PASS fixed match layout, rotation and full hands', layout);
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
