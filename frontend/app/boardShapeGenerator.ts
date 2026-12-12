// frontend/app/boardShapeGenerator.ts

export interface CellBorderStyle {
  borderTopWidth: number;
  borderBottomWidth: number;
  borderLeftWidth: number;
  borderRightWidth: number;
  borderColor: string;
  borderTopLeftRadius: number;
  borderTopRightRadius: number;
  borderBottomLeftRadius: number;
  borderBottomRightRadius: number;
  backgroundColor: string;
}

// Seeded PRNG (Deterministic: har level ka apna fix unique seed)
function createSeededRandom(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  if (s <= 0) s += 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

// BFS Check: Ensure sabhi active (1) cells aapas mein jude rahein aur koi island alag na ho
function isConnectedAndPlayable(mask: number[], rows: number, cols: number): boolean {
  const total = rows * cols;
  let firstActive = -1;
  let activeCount = 0;

  for (let i = 0; i < total; i++) {
    if (mask[i] === 1) {
      if (firstActive === -1) firstActive = i;
      activeCount++;
    }
  }

  // Kam se kam 62% board active rehna chahiye taaki game playable rahe
  if (activeCount < Math.floor(total * 0.62) || firstActive === -1) return false;

  // Har active column ke top-most active cell ke neeche koi completely blocked deadlock na ho
  const visited = new Set<number>([firstActive]);
  const queue: number[] = [firstActive];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const r = Math.floor(curr / cols);
    const c = curr % cols;

    const neighbors = [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ];

    for (const [nr, nc] of neighbors) {
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        const nIdx = nr * cols + nc;
        if (mask[nIdx] === 1 && !visited.has(nIdx)) {
          visited.add(nIdx);
          queue.push(nIdx);
        }
      }
    }
  }

  return visited.size === activeCount;
}

// Ek candidate symmetric mask banata hai
function buildCandidateMask(
  rows: number,
  cols: number,
  rand: () => number,
  archetype: number,
): number[] {
  const mask = new Array(rows * cols).fill(1);
  const halfCols = Math.ceil(cols / 2);
  const halfRows = Math.ceil(rows / 2);

  const setMirrorH = (r: number, c: number, val: number) => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    mask[r * cols + c] = val;
    mask[r * cols + (cols - 1 - c)] = val;
  };

  const setMirror4 = (r: number, c: number, val: number) => {
    setMirrorH(r, c, val);
    setMirrorH(rows - 1 - r, c, val);
  };

  if (archetype === 0) {
    // 4-Corner Step / Diamond Cutouts
    const cutW = 1 + Math.floor(rand() * 2);
    const cutH = 1 + Math.floor(rand() * 2);
    for (let r = 0; r < cutH; r++) {
      for (let c = 0; c < cutW; c++) {
        if (r + c < Math.max(cutW, cutH)) setMirror4(r, c, 0);
      }
    }
  } else if (archetype === 1) {
    // Hourglass / Side Waist Cutouts
    const midR = Math.floor(rows / 2);
    const span = 1 + Math.floor(rand() * 2);
    const depth = 1 + Math.floor(rand() * 2);
    for (let r = midR - span; r <= midR + span; r++) {
      for (let c = 0; c < depth; c++) {
        setMirrorH(r, c, 0);
      }
    }
  } else if (archetype === 2) {
    // Top-Bottom Notch / Crown Cutouts
    const notchW = 1 + Math.floor(rand() * 2);
    const startC = Math.max(1, halfCols - notchW);
    for (let c = startC; c < halfCols; c++) {
      setMirror4(0, c, 0);
      if (rand() > 0.55) setMirror4(1, c, 0);
    }
  } else if (archetype === 3) {
    // Inner Symmetric Pillar / Window Cutouts
    const rPos = 2 + Math.floor(rand() * Math.max(1, halfRows - 2));
    const cPos = 1 + Math.floor(rand() * Math.max(1, halfCols - 2));
    setMirror4(rPos, cPos, 0);
    if (rand() > 0.5) setMirrorH(rows - 1 - rPos, cPos, 1); // Asymmetric top-bottom variation
  } else {
    // Hybrid Custom Organic Cutout (Corner + Side/Inner)
    setMirror4(0, 0, 0);
    if (rand() > 0.4) setMirror4(0, 1, 0);
    if (rand() > 0.4) setMirror4(1, 0, 0);
    const extraR = 2 + Math.floor(rand() * (rows - 4));
    const extraC = Math.floor(rand() * Math.min(2, halfCols - 1));
    setMirrorH(extraR, extraC, 0);
  }

  // Random organic edge nibbles (har level ko unique banane ke liye)
  const nibbles = 1 + Math.floor(rand() * 3);
  for (let n = 0; n < nibbles; n++) {
    const r = Math.floor(rand() * rows);
    const c = Math.floor(rand() * halfCols);
    if (mask[r * cols + c] === 1) {
      const testMask = [...mask];
      testMask[r * cols + c] = 0;
      testMask[r * cols + (cols - 1 - c)] = 0;
      if (isConnectedAndPlayable(testMask, rows, cols)) {
        setMirrorH(r, c, 0);
      }
    }
  }

  return mask;
}

// Main Generator: Level 1 se Infinity tak har level ke liye unique shape mask (1 = active, 0 = cut-out)
export function generateUniqueBoardMask(
  level: number,
  rows: number,
  cols: number,
  usedSignatures?: Set<string>,
): number[] {
  const registry = usedSignatures ?? new Set<string>();
  const archetypeCount = 5;

  for (let attempt = 0; attempt < 60; attempt++) {
    const rand = createSeededRandom(level * 131 + attempt * 17 + 7);
    const archetype = (level + attempt) % archetypeCount;
    const candidate = buildCandidateMask(rows, cols, rand, archetype);

    if (!isConnectedAndPlayable(candidate, rows, cols)) continue;

    const sig = candidate.join('');
    if (!registry.has(sig)) {
      registry.add(sig);
      return candidate;
    }
  }

  // Fallback guaranteed valid shape
  const fallback = new Array(rows * cols).fill(1);
  fallback[0] = 0;
  fallback[cols - 1] = 0;
  fallback[(rows - 1) * cols] = 0;
  fallback[rows * cols - 1] = 0;
  return fallback;
}

// Har active cell (1) ke bahari kinaron par #49D2FF border aur rounded corners nikalta hai
export function getCellDynamicBorderStyle(
  index: number,
  mask: number[],
  rows: number,
  cols: number,
): CellBorderStyle | null {
  if (mask[index] === 0) return null; // Cut-out cell: completely transparent

  const r = Math.floor(index / cols);
  const c = index % cols;

  const isCutoutOrEdge = (nr: number, nc: number) => {
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return true;
    return mask[nr * cols + nc] === 0;
  };

  const topOpen = isCutoutOrEdge(r - 1, c);
  const bottomOpen = isCutoutOrEdge(r + 1, c);
  const leftOpen = isCutoutOrEdge(r, c - 1);
  const rightOpen = isCutoutOrEdge(r, c + 1);

  const OUTER_BORDER = 4;
  const INNER_GRID = 0.5;
  const OUTER_RADIUS = 14;

  return {
    backgroundColor: '#087BCC',
    borderColor: '#49D2FF',
    borderTopWidth: topOpen ? OUTER_BORDER : INNER_GRID,
    borderBottomWidth: bottomOpen ? OUTER_BORDER : INNER_GRID,
    borderLeftWidth: leftOpen ? OUTER_BORDER : INNER_GRID,
    borderRightWidth: rightOpen ? OUTER_BORDER : INNER_GRID,
    borderTopLeftRadius: topOpen && leftOpen ? OUTER_RADIUS : 0,
    borderTopRightRadius: topOpen && rightOpen ? OUTER_RADIUS : 0,
    borderBottomLeftRadius: bottomOpen && leftOpen ? OUTER_RADIUS : 0,
    borderBottomRightRadius: bottomOpen && rightOpen ? OUTER_RADIUS : 0,
  };
}