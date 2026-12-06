// 보드·조각 정의와 풀이기 (브라우저와 node 모두에서 씀)
(function (root) {
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  // 각 칸: [종류, 값] / null = 판 밖
  const ROWS = [
    [0, 1, 2, 3, 4, 5].map(i => ['m', i]).concat([['y', '20']]),
    [6, 7, 8, 9, 10, 11].map(i => ['m', i]).concat([['y', '27']]),
    WD.map((_, i) => ['w', i]),
  ];
  for (let r = 0; r < 4; r++) ROWS.push([0, 1, 2, 3, 4, 5, 6].map(c => ['d', r * 7 + c + 1]));
  ROWS.push([['d', 29], ['d', 30], ['d', 31], null, null, null, null]);
  const H = ROWS.length, W = 7;
  const CELLS = ROWS.flat();

  const SHAPES = {
    F: [[0,1],[0,2],[1,0],[1,1],[2,1]], I: [[0,0],[1,0],[2,0],[3,0],[4,0]],
    L: [[0,0],[1,0],[2,0],[3,0],[3,1]], N: [[0,1],[1,1],[2,0],[2,1],[3,0]],
    P: [[0,0],[0,1],[1,0],[1,1],[2,0]], T: [[0,0],[0,1],[0,2],[1,1],[2,1]],
    U: [[0,0],[0,2],[1,0],[1,1],[1,2]], V: [[0,0],[1,0],[2,0],[2,1],[2,2]],
    W: [[0,0],[1,0],[1,1],[2,1],[2,2]], X: [[0,1],[1,0],[1,1],[1,2],[2,1]],
    Y: [[0,1],[1,0],[1,1],[2,1],[3,1]], Z: [[0,0],[0,1],[1,1],[2,1],[2,2]],
    tI: [[0,0],[0,1],[0,2],[0,3]], tO: [[0,0],[0,1],[1,0],[1,1]],
    tT: [[0,0],[0,1],[0,2],[1,1]], tS: [[0,1],[0,2],[1,0],[1,1]],
    tL: [[0,0],[1,0],[2,0],[2,1]],
  };
  let PIECES = ['L', 'N', 'P', 'T', 'V', 'W', 'X', 'Y', 'Z', 'tT'];

  function norm(cs) {
    const mr = Math.min(...cs.map(x => x[0])), mc = Math.min(...cs.map(x => x[1]));
    return cs.map(([r, c]) => [r - mr, c - mc]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  const rot = cs => norm(cs.map(([r, c]) => [c, -r]));
  const flip = cs => norm(cs.map(([r, c]) => [r, -c]));
  function orients(cells) {
    const out = new Map();
    let cs = norm(cells);
    for (let f = 0; f < 2; f++) {
      for (let k = 0; k < 4; k++) { cs = rot(cs); out.set(JSON.stringify(cs), cs); }
      cs = flip(cs);
    }
    return [...out.values()];
  }

  function holesFor(date) {
    const m = date.getMonth(), d = date.getDate(), w = date.getDay();
    const find = (t, v) => CELLS.findIndex(x => x && x[0] === t && x[1] === v);
    return [find('w', w), find('m', m), find('d', d)];
  }

  // fixed: [{key, cells:[idx..]}] 이미 놓인 조각. 반환: [{key, cells}] 전체 풀이 또는 null
  function solve(holes, fixed = [], limit = 3e6) {
    const grid = CELLS.map(c => (c ? 0 : 1));
    for (const h of holes) grid[h] = 1;
    const used = new Set();
    for (const f of fixed) { for (const i of f.cells) { if (grid[i]) return null; grid[i] = 1; } used.add(f.key); }
    const keys = PIECES.filter(k => !used.has(k));
    const byCell = Array.from({ length: W * H }, () => []);
    keys.forEach(k => {
      for (const o of orients(SHAPES[k])) for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
        const idx = []; let ok = true;
        for (const [dr, dc] of o) {
          const rr = r + dr, cc = c + dc;
          if (rr >= H || cc >= W || grid[rr * W + cc]) { ok = false; break; }
          idx.push(rr * W + cc);
        }
        if (ok) byCell[Math.min(...idx)].push([k, idx]);
      }
    });
    const taken = new Set(), sol = []; let nodes = 0;
    function rec() {
      if (++nodes > limit) return null;
      const f = grid.indexOf(0);
      if (f < 0) return true;
      for (const [k, idx] of byCell[f]) {
        if (taken.has(k)) continue;
        if (idx.some(i => grid[i])) continue;
        taken.add(k); idx.forEach(i => (grid[i] = 1)); sol.push({ key: k, cells: idx });
        const r = rec();
        if (r) return r;
        sol.pop(); idx.forEach(i => (grid[i] = 0)); taken.delete(k);
        if (r === null) return null;
      }
      return false;
    }
    return rec() === true ? fixed.concat(sol) : null;
  }

  const api = { WD, ROWS, CELLS, W, H, SHAPES, get PIECES() { return PIECES; }, setPieces(p) { PIECES = p; },
    norm, rot, flip, orients, holesFor, solve };
  if (typeof module !== 'undefined') module.exports = api; else root.Pento = api;
})(this);
