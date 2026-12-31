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
      for (const level of [1,2,4,6,8,10]) {
        const mate = decide(level, 0.1);
        check(mate.capture === 1 && mate.to === (side === 1 ? 13 : 67), 'Missed mate, Lv.' + level);
      }

      // The only legal reply to the rook check is a silver drop.
      position([...kings,[6,4,'-R'],[7,3,'+P'],[7,5,'+P'],[8,3,'+L'],[8,5,'+L']],side,['S']);
      const reply = decide(1, 0.1, 'static_rook');
      check(reply.from === 81 && reply.to === (side === 1 ? 67 : 13), 'Forced interposition');

      position([...kings,[5,4,'+P'],[4,4,'-S'],[6,6,'+P'],[6,0,'+P'],[8,3,'+G'],[8,6,'+S'],[2,2,'-P'],[0,3,'-G']],side);
      check(!decide(1, 0.1).capture, 'Lv.1 should sometimes allow the silver to escape');
      check(decide(1, 0.95).capture === 4, 'Lv.1 should still notice the silver');
      check(decide(2, 0.1).capture === 4, 'Lv.2 should punish this larger mistake');
      board[side === 1 ? 5 : 3][4].omikujiFrozenTurns = 2;
      check(!decide(1, 0.95).capture, 'Frozen pawn must not capture');
    }
  } finally {
    Math.random = originalRandom;
    commitCPUMove = originalCommit;
  }
}
