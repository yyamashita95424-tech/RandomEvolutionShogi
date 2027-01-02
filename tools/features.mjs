import assert from 'node:assert/strict';

// Order follows the movement guide, including both evolved majors.
const pieceLabels = {
  ja:'歩/白|香/オレンジ|桂/紫|銀/銀|金/金|王/黒|角/青|飛/桃|馬/青＋|龍/桃＋',
  en:'Pawn/White|Lance/Orange|Knight/Purple|Silver/Silver|Gold/Gold|King/Black|Bishop/Blue|Rook/Pink|Horse/Blue+|Dragon/Pink+',
  'zh-CN':'步/白|香/橙|桂/紫|银/银|金/金|王/黑|角/蓝|飞/粉|马/蓝+|龙/粉+',
  'zh-TW':'步/白|香/橙|桂/紫|銀/銀|金/金|王/黑|角/藍|飛/粉|馬/藍+|龍/粉+',
  ko:'보/하양|향/주황|계/보라|은/은|금/금|왕/검정|각/파랑|비/분홍|마/파랑+|용/분홍+',
  es:'Peón/Blanco|Lanza/Naranja|Caballo/Morado|Plata/Plata|Oro/Oro|Rey/Negro|Alfil/Azul|Torre/Rosa|Caballo Dragón/Azul+|Dragón/Rosa+'
};

async function checkTranslations(page) {
  await page.reload();
  await page.waitForFunction(() => typeof window.__ensureI18nLoadedV3493 === 'function');
  // English was selected immediately before reload. Exercise the stored language first.
  for (const lang of ['en','zh-CN','zh-TW','ko','es','ja']) {
    if (lang !== 'en') await page.click('#lang-btn-' + lang);
    const result = await page.evaluate(async lang => {
      await window.__ensureI18nLoadedV3493(lang);
      const wrong = [];
      const clockText = ['10min','15min','10sec','fischer'].map(key => {
        selectTimeRule(key);
        return document.getElementById('practice-rule-summary').textContent;
      });
      selectTimeRule('10min');
      for (const el of document.querySelectorAll('option[data-i18n-key]')) {
        if (el.textContent !== I18N_KEYS[el.dataset.i18nKey]?.[lang]) wrong.push(el.dataset.i18nKey);
      }
      const ai = document.getElementById('practice-ai-select');
      if (ai.getAttribute('aria-label') !== I18N_KEYS[ai.dataset.i18nAriaLabel]?.[lang]) wrong.push('AI label');
      const fields = ['#start-auth-name-input','#report-detail-input','#room-id-input'];
      const samples = fields.map(s => document.querySelector(s).placeholder);
      for (const selector of ['#v3373-btn-pass-create','#btn-leave-game','#btn-fast-tempo']) {
        samples.push(document.querySelector(selector).textContent);
      }
      samples.push(translateUiString('大会用デッキ2の入れ替え', lang),
        translateUiString('2手・精度99%(S (神域級))', lang),
        translateUiString('✅ 合言葉「4829」で部屋を作成！友達にこの4〜6桁を伝えてください。', lang));
      renderPieceGuideGrid(true);
      const guide = Array.from(document.querySelectorAll('#piece-guide-grid > div'),card =>
        card.firstElementChild.firstElementChild.textContent);
      const aliases = ['pP','pL','pN','pS','H','D'].map(k => getColorPieceName(k));
      const translated = guide.map(s => translateUiString(s,lang));
      const replay = buildKifuReview(playerKifuLibrary[0])[0];
      return {lang:document.documentElement.lang,wrong,samples,clockText,guide,aliases,translated,
        exceptions:t('modal.1deb2af2'), handicap:t('lobby.11b2847b'),
        played:replay.played, prompt:replay.prompt, invalid:getColorPieceMeta('constructor')};
    }, lang);
    assert.equal(result.lang,lang);
    assert.deepEqual(result.wrong,[],lang);
    const labels = pieceLabels[lang].split('|');
    assert.deepEqual(result.guide,labels,lang);
    assert.deepEqual(result.translated,labels,lang);
    assert.deepEqual(result.aliases,[4,4,4,4,8,9].map(i => labels[i]),lang);
    assert.equal(result.invalid,null);
    assert.ok(result.exceptions.includes(labels[4]) && result.exceptions.includes(labels[5]),result.exceptions);
    assert.ok(result.handicap.includes(labels[6]),result.handicap);
    assert.ok(result.played.includes(labels[0]),result.played);
    assert.ok(result.prompt.includes(labels[6]),result.prompt);
    assert.match(result.clockText[0],/10.*10/,lang);
    assert.match(result.clockText[1],/15.*15/,lang);
    assert.match(result.clockText[2],/10/,lang);
    assert.match(result.clockText[3],/5.*3/,lang);
    assert.doesNotMatch(result.clockText[3],/10/,lang);
    const text = result.samples.concat(result.clockText).join(' ');
    assert.match(text,/4829/);
    assert.match(text,/99%/);
    if (lang === 'ja') {
      assert.match(text,/部屋作成/);
      assert.match(text,/対局者名/);
    } else {
      assert.doesNotMatch(text,lang.startsWith('zh') ? /[ぁ-んァ-ヺ]/ : /[ぁ-んァ-ヺ一-鿿]/,lang);
    }
  }
  console.log('PASS language persistence, localized options, prompts and dynamic text in all six languages');
}

export async function testFeatures(guest, move, ready) {
  const p = await guest('UI');
  await p.setViewportSize({width:390,height:844});
  const deckKey = 'ranevoshogi_deck_presets_v3373';
  const original = await p.evaluate(key => {
    const slots = Array(5).fill(null);
    slots[1] = {savedAt:1234, name:'前の編成', playerAbility:'default', pieceAbilities:{}, wins:3, losses:2};
    localStorage.setItem(key, JSON.stringify({activeSlot:1,slots}));
    return tacticalDeckSlots;
  }, deckKey);
  await p.click('#btn-mag-idx-deck');
  await p.waitForSelector('#my-decks');
  assert.equal(await p.locator('[data-preset-save]').count(),5);
  assert.equal(await p.locator('.lineup-choice').count(),3);
  assert.equal(await p.inputValue('[data-preset-name="1"]'),'前の編成');
  assert.match(await p.innerText('#my-decks'), /60%/);
  await p.click('[onclick="applyRecommendedStandalonePreset(\'pre_blitz\')"]');
  await p.fill('[data-preset-name="0"]','テスト<名前>');
  await p.click('[data-preset-save="0"]');
  assert.deepEqual(await p.evaluate(() => tacticalDeckSlots),original);
  await p.click('[data-preset-load="1"]');
  assert.deepEqual(await p.evaluate(key => {
    const store = JSON.parse(localStorage.getItem(key));
    return [store.activeSlot,store.slots[0].name,store.slots[1].wins];
  }, deckKey),[1,'テスト<名前>',3]);
  await p.selectOption('.lineup-choice','0');
  const changed = await p.evaluate(() => tacticalDeckSlots);
  assert.equal(changed[0].playerAbility,'lucky_star');
  assert.equal(changed[0].pieceAbilities.K,'tok_k_03');
  assert.equal(await p.evaluate(() => equippedPlayerAbility),'default');
  assert.deepEqual(changed.slice(1),original.slice(1));
  await p.evaluate(() => closeSkinModal());
  console.log('PASS shared deck manager, named slots and tournament lineup');

  await p.click('#btn-menu-open-report');
  await p.fill('#report-detail-input','不具合の記録');
  await p.click('#btn-report-submit');
  assert.match(await p.innerText('#report-status-msg'),/この端末/);
  assert.doesNotMatch(await p.innerText('#report-modal'),/送信|受付番号/);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem(REPORT_STORAGE_KEY))[0].detail),'不具合の記録');
  await p.fill('#report-detail-input','再試行');
  assert.deepEqual(await p.evaluate(() => {
    const save = Storage.prototype.setItem;
    try {
      Storage.prototype.setItem = () => { throw new Error('full'); };
      return [submitBugOrCheatReport().ok,reportLogsList.length];
    } finally { Storage.prototype.setItem = save; }
  }),[false,1]);
  assert.equal(await p.inputValue('#report-detail-input'),'再試行');
  await p.evaluate(() => closeReportModal());
  await p.click('#btn-mag-idx-gacha-draw');
  assert.equal(await p.evaluate(() => typeof chargeGachaYen),'undefined');
  assert.equal(await p.getByText('+1,000円',{exact:true}).count(),0);
  assert.equal(await p.evaluate(() => getGachaYenBalance()),1000);
  await p.evaluate(() => closeAbilityGachaModal());
  console.log('PASS device-only reports, storage failure, initial currency and no top-up');

  await p.click('#btn-mag-hero-cpu');
  assert.equal(await p.evaluate(() => selectedTimeRule),'10min');
  for (const screen of ['practice','ranked','online']) {
    const options = p.locator('#' + screen + '-screen .rule-btn');
    assert.deepEqual(await options.evaluateAll(buttons => buttons.map(b => b.dataset.rule)),
      ['10min','15min','10sec','fischer']);
    assert.match(await p.textContent('#' + screen + '-screen .rule-summary-text'),/10分将棋（10分切れ負け）/);
    assert.match(await options.first().textContent(), /10分切れ負け/);
    assert.match(await options.nth(2).textContent(), /10秒将棋/);
    assert.match(await options.nth(1).textContent(), /15分切れ負け/);
    assert.match(await options.nth(3).textContent(), /5分 \+ 1手3秒加算/);
  }
  const clocks = await p.evaluate(() => {
    return ['15min','fischer','10min','10sec','invalid','5min','constructor'].map(key => {
      initClocksForRule(key);
      const initial = {...timeRemaining};
      onMoveCompletedClockUpdate('sente');
      const afterSente = {...timeRemaining};
      onMoveCompletedClockUpdate('gote');
      return [activeTimeRule, initial.sente, initial.gote, afterSente.sente, afterSente.gote,
        timeRemaining.sente, timeRemaining.gote];
    });
  });
  assert.deepEqual(clocks, [
    ['15min',900000,900000,900000,900000,900000,900000],
    ['fischer',300000,300000,303000,300000,303000,303000],
    ['10min',600000,600000,600000,600000,600000,600000],
    ['10sec',10000,10000,10000,10000,10000,10000],
    ...Array(3).fill(['10min',600000,600000,600000,600000,600000,600000])
  ]);
  const sync = await p.evaluate(() => {
    initClocksForRule('fischer');
    const hint = document.getElementById('bottom-clock-sub').textContent;
    timeRemaining.sente = 800;
    onMoveCompletedClockUpdate('sente');
    const after = timeRemaining.sente;
    onMoveCompletedClockUpdate('gote',{senderTimeRemaining:302010,nextTurnTimeRemaining:3800});
    const remote = {...timeRemaining};
    initClocksForRule('10sec');
    timeRemaining.gote = 600;
    onMoveCompletedClockUpdate('sente');
    return [hint,after,remote,timeRemaining.gote];
  });
  assert.deepEqual(sync,['+3秒/手',3800,{sente:3800,gote:302010},10000]);
  await p.click('#practice-screen [data-rule="15min"]');
  assert.match(await p.innerText('#practice-rule-summary'),/15分将棋（15分切れ負け）/);
  assert.equal(await p.locator('#practice-3layer-deck-bar .deck-preview').count(),1);
  assert.equal(await p.locator('#practice-3layer-deck-bar .lineup-choice').count(),0);
  await p.selectOption('#practice-side-select','sente');
  await p.click('[onclick="startNewGame()"]');
  await ready(p,0);
  assert.equal(await p.innerText('#top-clock-display'),'15:00');
  const pawn = p.locator('#board [data-r="6"][data-c="2"]');
  assert.equal(await pawn.locator('.piece-flip-wrapper').getAttribute('aria-label'),'歩/白');
  const beforeSelect = await p.locator('#board').boundingBox();
  await pawn.click();
  assert.equal(await p.innerText('#selected-piece-label'),'歩/白');
  assert.deepEqual(await p.locator('#board').boundingBox(),beforeSelect);
  await pawn.click();
  assert.equal(await p.textContent('#selected-piece-label'),'');
  const hand = await p.evaluate(() => {
    const saved = matchTokenState.sente.blindOwnHandTypes;
    const inspect = () => {
      render();
      const el = document.querySelector('#bottom-komadai .piece-flip-wrapper');
      return [el.title,el.getAttribute('aria-label'),document.getElementById('selected-piece-label').textContent];
    };
    const captured = board[2][0];
    board[2][0] = null;
    komadai.sente.push('P');
    selectedPiece = {player:'sente',type:'P',fromKomadai:true};
    try {
      const visible = inspect();
      matchTokenState.sente.blindOwnHandTypes = ['P'];
      return [visible,inspect()];
    } finally {
      matchTokenState.sente.blindOwnHandTypes = saved;
      board[2][0] = captured;
      komadai.sente.pop();
      selectedPiece = null;
      render();
    }
  });
  assert.deepEqual(hand,[['歩/白','歩/白','歩/白'],['','？','？']]);
  console.log('PASS board selection, visible and masked hand labels');
  console.log('PASS time controls, per-player Fischer increments and 15-minute CPU match');
  assert.equal(await p.locator('#game-top-controls-bar button:visible').count(),5);
  await p.click('#btn-game-options');
  assert.equal(await p.isVisible('#btn-ai-hint'),true);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#game-options',{state:'hidden'});
  await p.click('#btn-game-options');
  await p.click('#btn-game-report');
  assert.equal(await p.isVisible('#report-modal'),true);
  assert.equal(await p.isVisible('#game-options'),false);
  await p.evaluate(() => closeReportModal());
  await move(p,6,2,5,2);
  await ready(p,2);
  await p.click('#btn-game-options');
  await p.click('#btn-resign');
  await p.click('#btn-confirm-yes');
  await p.waitForSelector('#result-modal');
  await p.evaluate(() => returnToMenu());
  await p.waitForSelector('html.match-window-locked, body.match-window-locked',{state:'detached'});
  assert.match(await p.innerText('#btn-open-kifu-library'),/棋譜・復習・AI検討/);
  await p.click('#btn-open-kifu-library');
  const before = await p.evaluate(() => JSON.stringify(playerKifuLibrary));
  const summary = await p.evaluate(() => {
    const sample = playerKifuLibrary[0];
    const fromPlay = buildKifuReview(sample);
    const gote = buildKifuReview({...sample,mySide:'gote'});
    const example = (type, r, c, y, x, result, victim = null) => {
      const b = Array.from({length:9}, () => Array(9).fill(null));
      b[8][4] = {type:'K',player:'sente'};
      b[0][4] = {type:'K',player:'gote'};
      b[r][c] = {type,player:'sente'};
      if (victim) b[y][x] = {type:victim,player:'gote'};
      const next = b.map(row => row.slice());
      next[y][x] = {type:result,player:'sente'};
      next[r][c] = null;
      return [{turn:'sente',board:b},{turn:'gote',board:next}];
    };
    const frames = [
      ...example('P',3,3,2,3,'N'),
      ...example('R',5,3,5,4,'R'),
      ...example('P',5,3,4,3,'P','G'),
      ...example('P',5,1,4,1,'P'),
      ...example('P',5,2,4,2,'P'),
      ...example('P',5,5,4,5,'P')
    ];
    const review = buildKifuReview({mySide:'sente',replayFrames:frames});
    const invalid = example('P',5,1,4,1,'P');
    invalid[0].board[5][1].type = 'constructor';
    return {
      first:fromPlay[0].kind, best:fromPlay[0].correct.label, gote:gote[0]?.side,
      kinds:review.map(q => q.kind), evolved:review.find(q => q.kind === 'evolution')?.correct.label,
      oneAnswer:review.every(q => new Set(q.choices.map(x => x.label)).size === 3 &&
        q.choices.filter(x => x.value === q.correct.value).length === 1),
      malformed:buildKifuReview({mySide:'sente',replayFrames:[null,{},...invalid]}).length
    };
  });
  assert.equal(summary.first,'line');
  assert.equal(summary.best,'7七歩/白 → 7六');
  assert.equal(summary.gote,'gote');
  assert.equal(summary.kinds.length,5);
  for (const kind of ['evolution','check','capture']) assert.ok(summary.kinds.includes(kind));
  assert.equal(summary.evolved,'桂/紫');
  assert.equal(summary.oneAnswer,true);
  assert.equal(summary.malformed,0);
  console.log('PASS review positions for both sides, evolution, check, capture, invalid frames and five-question limit');
  await p.click('.review-launch');
  const answers = p.locator('#kifu-review .review-choices button');
  assert.equal(await answers.count(),3);
  await answers.filter({hasText:summary.best}).click();
  assert.equal(await p.locator('.review-choices .right').count(),1);
  assert.match(await p.innerText('.review-feedback'),/実戦の一手.*7七歩\/白.*7六/);
  assert.match(await p.innerText('.review-feedback'),/1問中 1問正解/);
  await p.click('.review-feedback button');
  assert.equal(await p.locator('.review-choices button:enabled').count(),3);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#kifu-review',{state:'hidden'});
  assert.equal(await p.isVisible('#kifu-library-modal'),true);
  assert.equal(await p.evaluate(() => JSON.stringify(playerKifuLibrary)),before);
  const savedId = await p.evaluate(() => playerKifuLibrary[0].id);
  await p.reload();
  await p.waitForFunction(() => typeof enterMenuFromStartScreen === 'function');
  assert.equal(await p.evaluate(() => playerKifuLibrary[0]?.id),savedId);
  await p.click('[data-mode="mobile"]');
  await p.setViewportSize({width:1280,height:860});
  await p.reload();
  await p.waitForSelector('[data-mode="mobile"][aria-pressed=true]');
  assert.equal(await p.locator('#start-screen main').evaluate(e => getComputedStyle(e).flexDirection),'column');
  await p.click('[data-mode="pc"]');
  assert.equal(await p.locator('#start-screen main').evaluate(e => getComputedStyle(e).flexDirection),'row');
  await p.click('[data-mode="auto"]');
  assert.equal(await p.evaluate(() => document.documentElement.hasAttribute('data-layout')),false);
  await p.click('#btn-start-guest');
  await p.click('#btn-open-kifu-library');
  await p.click('.review-launch');
  assert.equal(await answers.count(),3);
  const englishClock = await p.evaluate(async () => {
    selectTimeRule('fischer');
    setGameLanguage('en');
    await window.__ensureI18nLoadedV3493('en');
    selectTimeRule('fischer');
    return document.getElementById('practice-rule-summary').textContent;
  });
  assert.match(englishClock,/Fischer \(5 min \+ 3s\/move\)/);
  await checkTranslations(p);
  await p.close();
  console.log('PASS reload saved game, quiz and layout preferences');
  console.log('PASS compact controls and review of a real CPU game on mobile');

  const ranked = await guest('ranked');
  await ranked.click('#btn-mag-hero-ranked');
  await ranked.click('#ranked-screen [data-rule="fischer"]');
  await ranked.click('#btn-start-ranked');
  await ranked.waitForFunction(() => isGameActive && gameModeType === 'ranked_pvp' && rankedOpponent?.isBot);
  assert.deepEqual(await ranked.evaluate(() => [activeTimeRule,TIME_RULES[activeTimeRule].initialMs,
    TIME_RULES[activeTimeRule].incrementMs]),['fischer',300000,3000]);
  assert.equal(await ranked.isVisible('#btn-undo-move'),false);
  await ranked.click('#btn-game-options');
  assert.equal(await ranked.isVisible('#btn-ai-hint'),false);
  assert.equal(await ranked.isVisible('#ai-strength-select'),false);
  await ranked.click('#btn-resign');
  await ranked.click('#btn-confirm-yes');
  await ranked.click('#btn-next-ranked');
  await ranked.waitForSelector('#ranked-search-status');
  assert.ok(await ranked.isDisabled('#btn-start-ranked'));
  assert.equal(await ranked.evaluate(() => selectedTimeRule), 'fischer');
  await ranked.click('#ranked-screen [onclick="returnToMenu()"]');
  await ranked.waitForSelector('#menu-screen');
  assert.ok(await ranked.evaluate(() => !isGameActive && rankedMatchFallbackTimer === null));
  await ranked.close();
  console.log('PASS ranked CPU fallback when no player is available');
}
