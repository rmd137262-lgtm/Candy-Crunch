export type BoardProfile = {
  level: number;
  rows: number;
  cols: number;
  mask: number[];
  activeCellCount: number;
  cutoutRatio: number;
  horizontalMatchLanes: number;
  verticalMatchLanes: number;
  columnHeights: number[];
};

export type DifficultyTier = 'early' | 'mid' | 'hard' | 'expert';

export type BalanceTuning = {
  moves: Record<DifficultyTier, number>;
  targets: Record<DifficultyTier, number>;
  colors: Record<DifficultyTier, number>;
  cutouts: Record<DifficultyTier, number>;
};

export type LevelBalance = {
  moves: number;
  targetCount: number;
  candyColorCount: number;
  requiredTargetCandyCount: number;
  targetCandyColor: string;
};

export const BALANCE_TUNING: BalanceTuning = {
  moves: { early: -8, mid: -9, hard: -3, expert: -2 },
  targets: { early: 13, mid: 6, hard: 1, expert: 2 },
  colors: { early: 1, mid: 0, hard: 0, expert: 0 },
  cutouts: { early: 0, mid: 0, hard: 0, expert: 0 },
};

export const AUTHORED_LEVEL_BASES: Record<number, { moves: number; targetCount: number }> = {
  1: { moves: 26, targetCount: 7 },
  2: { moves: 31, targetCount: 7 },
  3: { moves: 25, targetCount: 9 },
  4: { moves: 24, targetCount: 11 },
  5: { moves: 24, targetCount: 10 },
  6: { moves: 23, targetCount: 12 },
  7: { moves: 23, targetCount: 14 },
  8: { moves: 22, targetCount: 13 },
  9: { moves: 22, targetCount: 15 },
  10: { moves: 20, targetCount: 13 },
  11: { moves: 20, targetCount: 15 },
};

const signaturesByDimensions = new Map<string, Set<string>>();
const masksByDimensions = new Map<string, Map<number, number[]>>();

export const seededRandom = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
};

const hasConnectedActiveCells = (mask: number[], rows: number, cols: number) => {
  const firstActive = mask.findIndex((cell) => cell === 1);
  if (firstActive < 0) return false;
  const visited = new Set([firstActive]);
  const pending = [firstActive];

  while (pending.length > 0) {
    const index = pending.pop()!;
    const row = Math.floor(index / cols);
    const col = index % cols;
    [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]].forEach(
      ([nextRow, nextCol]) => {
        if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols) return;
        const nextIndex = nextRow * cols + nextCol;
        if (mask[nextIndex] !== 1 || visited.has(nextIndex)) return;
        visited.add(nextIndex);
        pending.push(nextIndex);
      },
    );
  }
  return visited.size === mask.filter((cell) => cell === 1).length;
};

const hasNoInteriorHoles = (mask: number[], rows: number, cols: number) => {
  const visited = new Set<number>();
  const pending: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (row !== 0 && row !== rows - 1 && col !== 0 && col !== cols - 1) continue;
      const index = row * cols + col;
      if (mask[index] === 0 && !visited.has(index)) {
        visited.add(index);
        pending.push(index);
      }
    }
  }

  while (pending.length > 0) {
    const index = pending.pop()!;
    const row = Math.floor(index / cols);
    const col = index % cols;
    [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]].forEach(
      ([nextRow, nextCol]) => {
        if (nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= cols) return;
        const nextIndex = nextRow * cols + nextCol;
        if (mask[nextIndex] !== 0 || visited.has(nextIndex)) return;
        visited.add(nextIndex);
        pending.push(nextIndex);
      },
    );
  }
  return mask.every((cell, index) => cell === 1 || visited.has(index));
};

const hasNoDeadEndCells = (mask: number[], rows: number, cols: number) =>
  mask.every((cell, index) => {
    if (cell !== 1) return true;
    const row = Math.floor(index / cols);
    const col = index % cols;
    let activeNeighbors = 0;
    [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]].forEach(
      ([nextRow, nextCol]) => {
        if (
          nextRow >= 0 &&
          nextRow < rows &&
          nextCol >= 0 &&
          nextCol < cols &&
          mask[nextRow * cols + nextCol] === 1
        ) {
          activeNeighbors++;
        }
      },
    );
    return activeNeighbors >= 2;
  });

const isValidPlayableMask = (
  mask: number[],
  rows: number,
  cols: number,
  cutoutAdjustment: number,
) => {
  const activeCellCount = mask.reduce((count, cell) => count + cell, 0);
  const minimumActive = Math.ceil(rows * cols * 0.7);
  const maximumActive = Math.floor(rows * cols * 0.85);
  const cutoutRatio = 1 - activeCellCount / (rows * cols);
  const adjustedDensityIsValid =
    cutoutAdjustment === 0 ||
    Math.abs(cutoutRatio - (0.225 + cutoutAdjustment * 0.01)) <= 0.03;
  return (
    activeCellCount >= minimumActive &&
    activeCellCount <= maximumActive &&
    adjustedDensityIsValid &&
    hasConnectedActiveCells(mask, rows, cols) &&
    hasNoInteriorHoles(mask, rows, cols) &&
    hasNoDeadEndCells(mask, rows, cols)
  );
};

const createEdgeCutoutMask = (level: number, rows: number, cols: number, attempt: number) => {
  const random = seededRandom((level + Math.imul(attempt, 0x9e3779b9)) >>> 0);
  const leftTrims = Array(rows).fill(0);
  const rightTrims = Array(rows).fill(0);
  const pattern = Math.floor(random() * 4);
  const halfRows = Math.floor(rows / 2);

  const setSymmetricRow = (row: number, left: number, right: number) => {
    const mirror = rows - 1 - row;
    leftTrims[row] = left;
    rightTrims[row] = right;
    if (mirror !== row) {
      leftTrims[mirror] = right;
      rightTrims[mirror] = left;
    } else {
      const centerTrim = Math.min(left, right);
      leftTrims[row] = centerTrim;
      rightTrims[row] = centerTrim;
    }
  };

  for (let row = 0; row < halfRows; row++) {
    let left = 0;
    let right = 0;
    if (pattern === 0) {
      const edgeDepth = Math.max(0, 2 - Math.floor(row / Math.max(1, halfRows / 2)));
      left = edgeDepth > 0 ? edgeDepth - Math.floor(random() * 2) : 0;
      right = edgeDepth > 0 ? edgeDepth - Math.floor(random() * 2) : 0;
    } else if (pattern === 1) {
      left = 1;
      right = 1;
      if (random() < 0.35) left++;
      if (random() < 0.35) right++;
    } else if (pattern === 2) {
      const taper = Math.max(0, 2 - Math.floor(row / Math.max(1, halfRows / 2)));
      left = taper;
      right = taper;
    } else {
      left = Math.floor(random() * 3);
      right = Math.floor(random() * 3);
    }
    setSymmetricRow(row, Math.min(2, left), Math.min(2, right));
  }

  if (rows % 2 === 1) {
    const middle = halfRows;
    const middleTrim = pattern === 1 && random() < 0.65 ? 1 : 0;
    setSymmetricRow(middle, middleTrim, middleTrim);
  }

  const variationCount = 1 + Math.floor(random() * 4);
  for (let variation = 0; variation < variationCount; variation++) {
    const row = Math.floor(random() * (halfRows + (rows % 2)));
    const left = Math.floor(random() * 3);
    const right = Math.floor(random() * 3);
    setSymmetricRow(row, left, right);
  }

  return Array.from({ length: rows * cols }, (_, index) => {
    const row = Math.floor(index / cols);
    const col = index % cols;
    return col >= leftTrims[row] && col < cols - rightTrims[row] ? 1 : 0;
  });
};

export const getDifficultyTier = (level: number): DifficultyTier => {
  if (level <= 10) return 'early';
  if (level <= 30) return 'mid';
  if (level <= 70) return 'hard';
  return 'expert';
};

export const getBoardProfile = (
  level: number,
  rows: number,
  cols: number,
  tuning: BalanceTuning = BALANCE_TUNING,
): BoardProfile => {
  if (!Number.isInteger(level) || level < 1 || rows < 1 || cols < 1) {
    throw new Error('Board profiles require a positive integer level and dimensions.');
  }
  const key = `${rows}x${cols}:${JSON.stringify(tuning.cutouts)}`;
  let signatures = signaturesByDimensions.get(key);
  let masks = masksByDimensions.get(key);
  if (!signatures || !masks) {
    const fullMask = Array(rows * cols).fill(1);
    signatures = new Set([fullMask.join('')]);
    masks = new Map([[1, fullMask]]);
    signaturesByDimensions.set(key, signatures);
    masksByDimensions.set(key, masks);
  }

  for (let nextLevel = 2; nextLevel <= level; nextLevel++) {
    if (masks.has(nextLevel)) continue;
    let attempt = 0;
    const cutoutAdjustment = tuning.cutouts[getDifficultyTier(nextLevel)];
    while (attempt < 100000) {
      const candidate = createEdgeCutoutMask(nextLevel, rows, cols, attempt++);
      const signature = candidate.join('');
      if (
        isValidPlayableMask(candidate, rows, cols, cutoutAdjustment) &&
        !signatures.has(signature)
      ) {
        masks.set(nextLevel, candidate);
        signatures.add(signature);
        break;
      }
    }
    if (!masks.has(nextLevel)) {
      throw new Error(`Unable to generate a unique playable board shape for level ${nextLevel}.`);
    }
  }

  const mask = [...(masks.get(level) || masks.get(1)!)];
  const activeCellCount = mask.reduce((count, cell) => count + cell, 0);
  const horizontalMatchLanes = Array.from({ length: rows }, (_, row) => {
    let run = 0;
    let hasLane = false;
    for (let col = 0; col < cols; col++) {
      run = mask[row * cols + col] === 1 ? run + 1 : 0;
      if (run >= 3) hasLane = true;
    }
    return hasLane;
  }).filter(Boolean).length;
  const verticalMatchLanes = Array.from({ length: cols }, (_, col) => {
    let run = 0;
    let hasLane = false;
    for (let row = 0; row < rows; row++) {
      run = mask[row * cols + col] === 1 ? run + 1 : 0;
      if (run >= 3) hasLane = true;
    }
    return hasLane;
  }).filter(Boolean).length;
  const columnHeights = Array.from({ length: cols }, (_, col) =>
    Array.from({ length: rows }, (_, row) => mask[row * cols + col]).reduce(
      (height, cell) => height + cell,
      0,
    ),
  );

  return {
    level,
    rows,
    cols,
    mask,
    activeCellCount,
    cutoutRatio: 1 - activeCellCount / (rows * cols),
    horizontalMatchLanes,
    verticalMatchLanes,
    columnHeights,
  };
};

export const getBaseMoves = (level: number) => {
  if (level <= 10) return 27;
  if (level <= 30) return Math.max(19, 20 - Math.floor((level - 11) / 10));
  if (level <= 70) return Math.max(16, 19 - Math.floor((level - 31) / 12));
  return Math.max(14, 16 - Math.floor((level - 71) / 18));
};

export const getLevelBalance = (
  level: number,
  profile: BoardProfile,
  baseMoves?: number,
  baseTargetCount?: number,
  tuning: BalanceTuning = BALANCE_TUNING,
): LevelBalance => {
  const tier = getDifficultyTier(level);
  const authoredTargets =
    baseTargetCount ?? (level <= 10
      ? 7 + Math.floor((level - 1) * 0.45)
      : level <= 30
        ? 15 + Math.floor((level - 11) * 0.25)
        : level <= 70
          ? 20 + Math.floor((level - 31) * 0.12)
          : 25 + Math.floor((level - 71) * 0.05));
  const density = profile.activeCellCount / (profile.rows * profile.cols);
  const geometryMoveAdjustment = Math.round(Math.max(0, 0.8 - density) * 16);
  const laneMoveAdjustment = Math.min(
    3,
    profile.rows -
      profile.horizontalMatchLanes +
      profile.cols -
      profile.verticalMatchLanes,
  );
  const moves = Math.max(
    12,
    Math.min(
      40,
      Math.round((baseMoves ?? getBaseMoves(level)) + tuning.moves[tier] + geometryMoveAdjustment + laneMoveAdjustment),
    ),
  );
  const targetCapacity = Math.max(1, Math.floor(profile.activeCellCount * 0.48));
  const geometryAdjustedTargets = Math.round(
    authoredTargets * Math.max(0.9, 1 - Math.max(0, 0.8 - density) * 0.5),
  );
  const targetCount =
    baseTargetCount === 0
      ? 0
      : Math.max(1, Math.min(targetCapacity, geometryAdjustedTargets + tuning.targets[tier]));
  const baseColorCount = tier === 'early' ? 4 : tier === 'mid' ? 5 : 6;
  const candyColorCount = Math.max(
    3,
    Math.min(6, baseColorCount + tuning.colors[tier]),
  );

  return {
    moves,
    targetCount,
    candyColorCount,
    requiredTargetCandyCount: tier === 'early' ? 8 : tier === 'mid' ? 7 : 6,
    targetCandyColor: 'red',
  };
};

export const getTargetIndices = (
  level: number,
  profile: BoardProfile,
  targetCount: number,
  preferredIndices: number[] = [],
) => {
  const selected = [...new Set(preferredIndices)].filter(
    (index) => profile.mask[index] === 1,
  ).slice(0, targetCount);
  const candidates = profile.mask
    .map((active, index) => (active === 1 && !selected.includes(index) ? index : -1))
    .filter((index) => index >= 0);
  const random = seededRandom((level ^ 0xa511e9b3) >>> 0);
  for (let index = candidates.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
  }
  while (selected.length < targetCount && candidates.length > 0) {
    selected.push(candidates.pop()!);
  }
  return selected;
};
