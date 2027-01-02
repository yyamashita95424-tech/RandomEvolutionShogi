import assert from 'node:assert/strict';

// Use real pointer events: a visible button can still be covered by another dialog.
export async function testButtons(guest, layout) {
  const mobile = layout === 'mobile';
  const page = await guest('buttons ' + layout, layout);
  const press = selector => page.locator(selector).first()[mobile ? 'tap' : 'click']();
  await page.setViewportSize(mobile ? { width: 320, height: 568 } : { width: 1280, height: 720 });
  await press('#menu-player-avatar');
  const card = page.locator('#skin-piece-list [data-skill-id][onclick^="setPlayerAbility"]').nth(1);
  const id = await card.getAttribute('data-skill-id');
  await card.locator('[data-equip-badge]')[mobile ? 'tap' : 'click']();
  assert.equal(await page.evaluate(() => equippedPlayerAbility), id);
  await press('#skin-modal [onclick="closeSkinModal()"]');

  await press(`[onclick="openPieceGuideModal('rules')"]`);
  await press('[onclick="stepEvoSimOmikuji(1)"]');
  await press('[onclick="pickRandomEvoSimOmikuji()"]');
  const target = await page.evaluate(() => evoSimState.previewOmikujiId);
  await page.evaluate(() => openOmikujiOddsFromGuide('invalid-id'));
  assert.ok(await page.isVisible('#piece-guide-modal'));
  await press('#evo-sim-omikuji-callout [data-effect-id]');
  assert.ok(await page.isHidden('#piece-guide-modal'));
  await page.waitForSelector('#omikuji-odds-list [data-omikuji-id="' + target + '"]');
  await press('#omikuji-odds-panel [onclick*="openCollectionEncyclopediaModal"]');
  await press('#collection-encyclopedia-modal [onclick="closeCollectionEncyclopediaModal()"]');

  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  await press('#btn-mag-idx-gacha-draw');
  for (const tab of ['catalog', 'king', 'gold']) {
    await press('#gacha-tab-' + tab);
    const last = page.locator('#gacha-panel-' + tab + ' [data-gacha-card]').last();
    await last.locator('button[onclick*="AtMaxLevel"]')[mobile ? 'tap' : 'click']();
    const preview = last.locator('.gacha-max-preview');
    assert.match(await preview.innerText(), /Lv\.10/);
    await page.waitForFunction(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }, await preview.elementHandle());
  }
  await press('#ability-gacha-modal [onclick="closeAbilityGachaModal()"]');
  await press('#btn-open-tournament');
  await press('#tournament-modal [onclick^="applyThreeDeckLineupPackage"]');
  await press(`[onclick="startNewTournamentSeries('BO3_1BAN')"]`);
  await press('[onclick^="banOpponentTournamentDeck"]');
  await press('[onclick^="selectTournamentPlayerDeck"]');
  await press('[onclick="launchTournamentNextMatch()"]');
  await page.waitForFunction(() => isGameActive && !isProcessingTurn);
  await press('#btn-game-options');
  await press('#btn-resign');
  await press('#btn-confirm-yes');

  await press('#result-modal [onclick="openShareImageModal()"]');
  await press('#btn-share-mode-highlight');
  assert.equal(await page.getAttribute('#btn-share-mode-highlight', 'aria-pressed'), 'true');
  const [image] = await Promise.all([
    page.waitForEvent('download'), press('[onclick="downloadShareImage()"]')
  ]);
  assert.match(image.suggestedFilename(), /\.png$/);
  assert.equal(await image.failure(), null);
  await press('[onclick="closeShareImageModal()"]');
  await press('#btn-next-tournament-match');
  assert.ok(await page.isHidden('#result-modal'));
  assert.deepEqual(await page.evaluate(() => [tournamentState.phase, tournamentState.oppWins]), ['pick', 1]);
  await press('#tournament-modal [onclick="closeTournamentModal()"]');
  assert.ok(await page.isVisible('#menu-screen'));
  await page.close();
  console.log('PASS skill selection, guide, odds, gacha previews, share PNG and tournament continuation', layout);
}
