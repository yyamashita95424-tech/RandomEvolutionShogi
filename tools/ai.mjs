// Run in a disposable browser page. Keep the real move generator and search,
// intercepting only the final board mutation so the same position can be reused.
export function testCpuDecisions() {
  const check = (condition, label) => { if (!condition) throw Error(label); };
  const kings = [[8,4,'+K'], [0,4,'-K']];
  gameModeType = 'vs_ai';
  moveCount = 20;
  const position = (pieces, side = 1, hand = []) => {
    board = createEmptyBoard();
    turn = side === 1 ? 'sente' : 'gote';
    mySide = turn === 'sente' ? 'gote' : 'sente';
    komadai = {sente: [], gote: [], [turn]: hand};
    for (const [r,c,key] of pieces) {
      board[side === 1 ? r : 8-r][side === 1 ? c : 8-c] = {
        player: key[0] === '+' ? turn : mySide, type: key[1], baseType: key[1]
      };
    }
    clearTT();
    syncSimState(side);
  };
  const originalCommit = commitCPUMove, originalRandom = Math.random;
  const decide = (level, roll, arch = 'standard') => {
    practiceOpponent = createPracticeOpponent(arch, level);
    Math.random = () => roll;
    const m = runCPUTurn(turn === 'sente' ? 1 : -1, false);
    check(Number.isInteger(m) && m > 0, 'CPU did not select a move');
    const from = m & 127, to = (m >> 7) & 127;
    const r = Math.floor(from / 9), c = from % 9;
    const legal = from === 81 ? getDropMoves(ID_TO_KEY[(m >> 14) & 15], turn)
      : getFilteredValidMoves(r,c,board[r][c]);
    check(legal.some(x => x.r * 9 + x.c === to), 'Illegal CPU move ' + m);
    return {from, to, capture: (m >> 18) & 15};
  };
  try {
    commitCPUMove = m => m;
    practiceOpponent = createPracticeOpponent('standard', 1);
    for (const side of [1,-1]) {
      // Gold takes the defended pawn. Only the rook behind it prevents recapture.
      for (const defended of [false,true]) {
        position([...kings,[2,4,'+G'],[1,4,'-P'],...(defended ? [[3,4,'+R']] : [])], side);
        const before = [simHashLo,simHashHi,...simBoard,...handGote,...handSente].join();
        searchAborted = false;
        searchDeadline = performance.now() + 1000;
        const value = quiescence(-999999,999999,side,1,2);
        check(!searchAborted && (value > 800000) === defended, 'Capture check or escape, side ' + side);
        check(before === [simHashLo,simHashHi,...simBoard,...handGote,...handSente].join(), 'Search changed position');
      }
      for (let level = 0; level <= 10; level++) {
        const mate = decide(level, 0.1);
        check(mate.capture === 1 && mate.to === (side === 1 ? 13 : 67), 'Missed mate, Lv.' + level);
      }

      // The only legal reply to the rook check is a silver drop.
      position([...kings,[6,4,'-R'],[7,3,'+P'],[7,5,'+P'],[8,3,'+L'],[8,5,'+L']],side,['S']);
      for (let level = 0; level <= 10; level++) {
        const reply = decide(level, 0.1, 'static_rook');
        check(reply.from === 81 && reply.to === (side === 1 ? 67 : 13), 'Forced interposition ' + level);
      }

      position([...kings,[5,4,'+P'],[4,4,'-S'],[6,6,'+P'],[6,0,'+P'],[8,3,'+G'],[8,6,'+S'],[2,2,'-P'],[0,3,'-G']],side);
      check(!decide(0, 0.1).capture, 'Intro should develop before rushing');
      check(decide(0, 0.98).capture === 4, 'Intro should still take material');
      check(!decide(1, 0.1).capture, 'Lv.1 should sometimes allow the silver to escape');
      check(decide(1, 0.95).capture === 4, 'Lv.1 should still notice the silver');
      check(decide(2, 0.1).capture === 4, 'Lv.2 should punish this larger mistake');
      board[side === 1 ? 5 : 3][4].omikujiFrozenTurns = 2;
      check(!decide(1, 0.95).capture, 'Frozen pawn must not capture');

      // Predict promotion odds without drawing or altering the simulated piece.
      position([...kings, [3,3,'+P']], side);
      practiceOpponent = createPracticeOpponent('standard', 10);
      const src = side === 1 ? 30 : 50, dst = side === 1 ? 21 : 59;
      const promotion = src | (dst << 7) | (1 << 14) | (1 << 22);
      makeSimMove(promotion, side, 0);
      const state = [simHashLo,simHashHi,...simBoard,...simBaseBoard].join();
      Math.random = () => { throw Error('Promotion prediction used RNG'); };
      const odds = practiceEvolution(promotion, side);
      check(odds.check > 0 && odds.check < 1 && Number.isFinite(odds.bonus), 'Probabilistic check');
      check(state === [simHashLo,simHashHi,...simBoard,...simBaseBoard].join(), 'Promotion altered board');
      unmakeSimMove(promotion, side, 0);
    }
  } finally {
    Math.random = originalRandom;
    commitCPUMove = originalCommit;
  }
}

export async function testPracticeLadder() {
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const lobby = document.getElementById('practice-level-select');
  const game = document.getElementById('ai-strength-select');
  for (const selector of [lobby, game]) {
    check(Array.from(selector.options, o => o.value).join() === '0,1,2,3,4,5,6,7,8,9,10', 'Practice levels');
  }
  for (const bad of [null, '', false, '0x', -1, NaN]) {
    check(createPracticeOpponent('standard', bad).level === 1, 'Invalid level');
  }
  check(createRankedBotOpponent('static_rook', 0).level === 1, 'Intro is practice only');
  lobby.value = '0';
  document.getElementById('practice-ai-select').value = 'standard';
  document.getElementById('practice-side-select').value = 'sente';
  startNewGame();
  const sameLevel = lv => check(practiceOpponent.level === lv && game.value === String(lv), 'Lost level ' + lv);
  sameLevel(0);
  check(opponentHiddenDeckState.playerAbility === 'default' && !opponentHiddenDeckState.omikujiEffectId, 'Standard CPU must not inherit another deck');
  for (let i = 0; i < 24; i++) pushUndoSnapshot();
  check(undoHistoryStack.length >= 24, 'Intro takeback history');
  for (const lv of [3,5,7,9,0,10]) {
    game.value = String(lv);
    onAiStrengthChange();
    check(lobby.value === game.value && JSON.parse(localStorage.getItem(SAVE_KEY)).aiLevel === lv, 'Save level');
    resumeGame();
    sameLevel(lv);
    rematchCurrentPracticeOrTrain();
    sameLevel(lv);
  }
  stopClockTimer();
  mySide = 'gote';
  let commits = 0, depth = 0;
  commitCPUMove = m => { commits++; return m; };
  updateEvalBar = (_, d) => { depth = d; };
  const m = await runCPUTurn(1, false, true);
  check(m && commits === 1 && practiceWorker && depth > 0,
    'Parallel CPU move ' + JSON.stringify({m, commits, worker: !!practiceWorker, depth}));
  // A worker error must still produce one reply, using a fresh local search.
  const interrupted = runCPUTurn(1, false, true);
  practiceWorker.worker.onerror();
  const reply = await interrupted;
  check(reply && commits === 2 && !practiceWorker, 'Local fallback after worker error');
  const pending = runCPUTurn(1, false, true);
  sessionGeneration++;
  await pending;
  check(commits === 2, 'Stale move after leaving practice');
}
