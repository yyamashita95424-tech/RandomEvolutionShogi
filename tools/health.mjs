import {versionOf} from './release.mjs';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setTimeout as sleep} from 'node:timers/promises';

const expected = readFileSync(process.argv[2]);
import {execFileSync} from 'node:child_process';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
const html = expected.toString();
const peerJS = readFileSync('node_modules/peerjs/dist/peerjs.min.js', 'utf8');
const { css } = await postcss([tailwind({
  content: [{ raw: html.split('<script>')[0], extension: 'html' }]
})]).process('@tailwind base; @tailwind utilities;', { from: undefined });
const url = 'https://yyamashita95424-tech.github.io/RandomEvolutionShogi/';
const browser = await chromium.launch();
try {
  for (let i=1;i<=5;i++) {
    const page = await browser.newPage({locale:'ja-JP',serviceWorkers:'block'});
    page.setDefaultTimeout(18000);
    try {
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      const target = url+'?verify='+Date.now();
      const live = execFileSync('curl',['--max-time','30','-fsS',target],{maxBuffer:8388608});
      assert(live.equals(expected),'HTML mismatch');
      // Run live bytes with pinned dependencies, independent of third-party CDN availability.
      await page.route('**/*', route=>{
        const src = route.request().url();
        if (src===target) return route.fulfill({contentType:'text/html; charset=utf-8',body:live});
        if (src==='https://cdn.tailwindcss.com/') return route.fulfill({contentType:'application/javascript',
          body:'document.head.appendChild(document.createElement("style")).textContent='+JSON.stringify(css)});
        if (src==='https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js') return route.fulfill({contentType:'application/javascript',body:peerJS});
        return route.fulfill({status:204});
      });
      const r = await page.goto(target,{waitUntil:'domcontentloaded'});
      assert.equal(r.status(),200);
      assert((await r.body()).equals(expected),'HTML mismatch');
      await page.waitForFunction(()=>window.__boardEscDeselectBound === true);
      assert((await page.title()).endsWith('(v'+versionOf(html)+')'),'Wrong runtime version');
      await page.click('#btn-start-guest');
      await page.waitForSelector('#btn-mag-hero-cpu');
      assert.deepEqual(errors,[]);
      console.log('Live HTML, startup and lobby OK');
      break;
    } catch(e) {
      console.log('Attempt',i,e.message.slice(0,160));
      if (i===5) throw e;
      await sleep(12000);
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
