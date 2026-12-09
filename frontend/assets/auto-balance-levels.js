const fs = require('fs');

function findMatches(b, cs, C, R) {
  const m = new Set();
  for (let r = 0; r < R; r++) {
    for (let c = 0; c <= C - 3; c++) {
      const i = r * C + c, v = b[i];
      if (v < 0 || cs.has(i)) continue;
      if (b[i + 1] === v && b[i + 2] === v && !cs.has(i + 1) && !cs.has(i + 2)) {
        m.add(i); m.add(i + 1); m.add(i + 2);
      }
    }
  }
  for (let c = 0; c < C; c++) {
    for (let r = 0; r <= R - 3; r++) {
      const i = r * C + c, v = b[i];
      if (v < 0 || cs.has(i)) continue;
      if (b[i + C] === v && b[i + 2 * C] === v && !cs.has(i + C) && !cs.has(i + 2 * C)) {
        m.add(i); m.add(i + C); m.add(i + 2 * C);
      }
    }
  }
  return m;
}

function hasValidMove(b, cs, C, R) {
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const i = r * C + c;
      if (cs.has(i) || b[i] < 0) continue;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const nr = r + dr, nc = c + dc;
        if (nr >= R || nc >= C) continue;
        const ni = nr * C + nc;
        if (cs.has(ni) || b[ni] < 0) continue;
        [b[i], b[ni]] = [b[ni], b[i]];
        const ok = findMatches(b, cs, C, R).size > 0;
        [b[i], b[ni]] = [b[ni], b[i]];
        if (ok) return [i, ni];
      }
    }
  }
  return null;
}

function createBoard(cs, C, R) {
  const t = C * R;
  for (let a = 0; a < 60; a++) {
    const b = Array.from({ length: t }, (_, i) => (cs.has(i) ? -1 : Math.floor(Math.random() * 5)));
    while (true) {
      const m = findMatches(b, cs, C, R);
      if (!m.size) break;
      m.forEach((x) => (b[x] = Math.floor(Math.random() * 5)));
    }
    if (hasValidMove(b, cs, C, R)) return b;
  }
  return null;
}

function simulate(lvl, runs = 250) {
  let w = 0;
  for (let u = 0; u < runs; u++) {
    const cs = new Set(lvl.crates);
    const b = createBoard(cs, lvl.cols, lvl.rows);
    if (!b) continue;
    let mv = lvl.moves;
    while (mv > 0 && cs.size > 0) {
      let bm = null, bs = -1;
      for (let r = 0; r < lvl.rows; r++) {
        for (let c = 0; c < lvl.cols; c++) {
          const i = r * lvl.cols + c;
          if (cs.has(i)) continue;
          for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const nr = r + dr, nc = c + dc;
            if (nr >= lvl.rows || nc >= lvl.cols) continue;
            const ni = nr * lvl.cols + nc;
            if (cs.has(ni)) continue;
            [b[i], b[ni]] = [b[ni], b[i]];
            const m = findMatches(b, cs, lvl.cols, lvl.rows);
            [b[i], b[ni]] = [b[ni], b[i]];
            if (m.size > 0) {
              let ch = 0;
              m.forEach((x) => {
                const mr = Math.floor(x / lvl.cols), mc = x % lvl.cols;
                [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([ar, ac]) => {
                  const cr = mr + ar, cc = mc + ac;
                  if (cr >= 0 && cr < lvl.rows && cc >= 0 && cc < lvl.cols && cs.has(cr * lvl.cols + cc)) ch++;
                });
              });
              if (m.size + ch * 3 > bs) { bs = m.size + ch * 3; bm = [i, ni]; }
            }
          }
        }
      }
      if (!bm) {
        const cd = b.filter((_, x) => !cs.has(x)).sort(() => Math.random() - 0.5);
        let k = 0;
        for (let x = 0; x < b.length; x++) if (!cs.has(x)) b[x] = cd[k++];
        if (!hasValidMove(b, cs, lvl.cols, lvl.rows)) break;
        continue;
      }
      mv--;
      [b[bm[0]], b[bm[1]]] = [b[bm[1]], b[bm[0]]];
      while (true) {
        const m = findMatches(b, cs, lvl.cols, lvl.rows);
        if (!m.size) break;
        const tb = new Set();
        m.forEach((x) => {
          b[x] = -2;
          const mr = Math.floor(x / lvl.cols), mc = x % lvl.cols;
          [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([ar, ac]) => {
            const cr = mr + ar, cc = mc + ac;
            if (cr >= 0 && cr < lvl.rows && cc >= 0 && cc < lvl.cols && cs.has(cr * lvl.cols + cc)) tb.add(cr * lvl.cols + cc);
          });
        });
        tb.forEach((x) => { cs.delete(x); b[x] = -2; });
        for (let c = 0; c < lvl.cols; c++) {
          let wr = lvl.rows - 1;
          for (let r = lvl.rows - 1; r >= 0; r--) {
            const x = r * lvl.cols + c;
            if (cs.has(x)) { wr = r - 1; continue; }
            if (b[x] >= 0) {
              b[wr * lvl.cols + c] = b[x];
              if (wr !== r) b[x] = -2;
              wr--;
            }
          }
          for (let r = wr; r >= 0; r--) {
            const x = r * lvl.cols + c;
            if (!cs.has(x)) b[x] = Math.floor(Math.random() * 5);
          }
        }
      }
    }
    if (!cs.size) w++;
  }
  return Math.round((w / runs) * 100);
}

function fixRows(cr, C, R) {
  const s = new Set(cr);
  for (let r = 0; r < R; r++) {
    let f = true;
    for (let c = 0; c < C; c++) if (!s.has(r * C + c)) f = false;
    if (f) {
      s.delete(r * C + 1);
      s.delete(r * C + (C - 2));
    }
  }
  return Array.from(s).sort((a, b) => a - b);
}

const src = fs.readFileSync('frontend/app/index.tsx', 'utf8');
const mt = src.match(/const GAME_LEVELS = (\[[\s\S]*?\n\];)/);
const lvls = eval(mt[1]);

console.log('\n=== AI LEVEL AUTO-BALANCER REPORT ===');
const bal = lvls.map((l, i) => {
  const mn = i < 3 ? 70 : i < 7 ? 50 : 35;
  const mx = i < 3 ? 90 : i < 7 ? 72 : 55;
  const ow = simulate(l, 200);
  const TYPES = ['crate', 'strawberry', 'chocolate', 'framed_jelly'];
    const chosenType = l.targetType || TYPES[i % TYPES.length];
    let tl = { ...l, targetType: chosenType, crates: fixRows(l.crates, l.cols, l.rows) };
  let w = simulate(tl, 250);
  while (w < mn && tl.moves < 45) { tl.moves += 2; w = simulate(tl, 250); }
  while (w > mx && tl.moves > 12) { tl.moves -= 1; w = simulate(tl, 250); }
  console.log('Level ' + l.id + ': Pehle Win=' + ow + '% (Moves:' + l.moves + ', Target:' + tl.targetType + ', Crates:' + l.crates.length + ') -> Ab Win=' + w + '% (Moves:' + tl.moves + ', Crates:' + tl.crates.length + ')');
  return tl;
});

const nb = 'const GAME_LEVELS = ' + JSON.stringify(bal, null, 2).replace(/"([^"]+)":/g, '$1:') + ';';
fs.writeFileSync('frontend/app/index.tsx', src.replace(mt[0], nb));
console.log('\nDONE! Saare levels automatically balance hokar index.tsx mein save ho gaye hain!\n');