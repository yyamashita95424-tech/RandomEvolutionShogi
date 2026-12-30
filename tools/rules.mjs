// Runs inside the disposable practice page after undo, using the game's own rules.
export function testRules(seed) {
  let x = seed;
  function random(n) {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    return Math.floor(x / 4294967296 * n);
  }
  const check = (pass, what) => {
    if (!pass) throw Error(what + ' (seed ' + seed + ', state ' + x + ')');
  };
  check(assertBoardIntegrity('initial'), 'initial board');
  for (const [key, rule] of Object.entries(HANDICAP_RULES)) {
    const pieces = createHandicapBoard(key).flat().filter(Boolean);
    check(pieces.length === 40 - rule.removeGote.length, 'handicap ' + key);
    check(pieces.filter(p => p.type === 'K').length === 2, 'missing king ' + key);
  }
  const pawn = board[6][2];
  check(getFilteredValidMoves(6, 2, pawn).some(m => m.r === 5 && m.c === 2), 'pawn advance');
  pawn.omikujiFrozenTurns = 1;
  check(!getFilteredValidMoves(6, 2, pawn).length, 'freeze');
  delete pawn.omikujiFrozenTurns;
  check(!getDropMoves('P', mySide).length, 'double pawn');
  check(getDropMoves('G', mySide).length > 0, 'legal gold drop');
  matchTokenState[mySide].selfDropBanTurns = 1;
  check(!getDropMoves('G', mySide).length, 'drop ban');
  matchTokenState[mySide].selfDropBanTurns = 0;
  check(isPieceEvolutionSealedAtSquare({ ...pawn, omikujiEvoSealTurns: 1 }, 2, 2), 'evolution seal');
  const types = ['P', 'L', 'N', 'S', 'G', 'B', 'R', 'pB', 'pR'];
  for (const player of ['sente', 'gote']) {
    for (const type of types) {
      for (let r = 0; r < 9; r++) {
        const c = random(9);
        const piece = { player, type, baseType: type, evoCount: 0 };
        const pool = getPromotionPoolForSquare(r, c, piece);
        const rank = player === 'sente' ? r : 8 - r;
        check(pool.length > 0 && pool.every(t => types.includes(t) && t !== type), 'evolution candidates');
        check(rank > 0 || !pool.some(t => t === 'P' || t === 'L'), 'dead rank');
        check(rank > 1 || !pool.includes('N'), 'dead knight');
        if (board.some((row, i) => i !== r && row[c]?.player === player && row[c].type === 'P')) {
          check(!pool.includes('P'), 'double pawn after evolution');
        }
        const { items } = calcExactPromotionOdds(piece, r, c);
        check(items.every(i => pool.includes(i.t) && i.pct >= 0) &&
          Math.abs(items.reduce((s, i) => s + i.pct, 0) - 100) < 1e-6, 'probabilities');
        const draw = drawWeightedFromPool(pool, 1, type, player, piece, r, c);
        check(pool.includes(draw), 'random draw');
      }
    }
  }
  const before = JSON.stringify({ board, komadai, turn, moveCount });
  for (let i = 0; i < 1000; i++) {
    const bad = [null, undefined, NaN, -1 - random(10), 9 + random(11), '', {}, [], 1.5, false];
    const value = bad[random(bad.length)];
    handleCellClick(value, random(9));
    handleCellClick(random(9), value);
    check(!getFilteredValidMoves(value, 0, pawn).length, 'invalid source');
    check(sanitizeNetBoardCellV3403(value) === null, 'invalid cell');
    const id = _sanitizeFriendRoomIdV3449(String(value) + ' ?!雪' + 'a'.repeat(random(130)));
    check(/^[A-Za-z0-9_-]{0,64}$/.test(id), 'room ID');
  }
  check(before === JSON.stringify({ board, komadai, turn, moveCount }), 'invalid input changed board');
  const shared = decodePositionFromUrlParamV3350(encodePositionToUrlParamV3350(board, komadai, turn));
  const layout = grid => grid.map(row => row.map(p => p && p.player + p.type));
  check(shared.turn === turn && JSON.stringify(layout(shared.board)) === JSON.stringify(layout(board)), 'position URL');
  recordReplayFrame('test');
  const snapshot = replayFrames.at(-1);
  matchTokenState[mySide].nextGuaranteedSsr = true;
  const odds = calcExactPromotionOdds(pawn, 2, 2);
  check(Number(odds.ssrPct) === 100, 'guaranteed SSR odds');
  board[2][2] = pawn;
  board[6][2] = null;
  applyRandomPromotion(2, 2, true);
  check(['pB', 'pR'].includes(pawn.type) && pawn.evoCount === 1 && pawn.baseType === 'P', 'guaranteed SSR');
  check(snapshot.board[6][2]?.type === 'P' && !snapshot.matchTokenState[mySide].nextGuaranteedSsr, 'replay snapshot');
  return Object.keys(HANDICAP_RULES).length;
}
