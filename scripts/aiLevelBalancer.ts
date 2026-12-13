import {
  AUTHORED_LEVEL_BASES,
  BALANCE_TUNING,
  getBoardProfile,
  getDifficultyTier,
  getLevelBalance,
  getTargetIndices,
  seededRandom,
  type BalanceTuning,
  type BoardProfile,
  type DifficultyTier,
} from '../frontend/lib/levelBalancer';

declare const process: { exitCode?: number };

const ROWS = 9;
const COLS = 7;
const COLORS = ['red', 'blue', 'egg', 'star', 'purple_gold', 'green'];
const GAMES_PER_LEVEL = 10;
const MAX_CASCADES = 60;
const AUTO_SHUFFLE_ATTEMPTS = 5000;

const TIER_BANDS: Record<DifficultyTier, { min: number; max: number }> = {
  early: { min: 0.75, max: 0.85 },
  mid: { min: 0.55, max: 0.7 },
  hard: { min: 0.4, max: 0.55 },
  expert: { min: 0.3, max: 0.45 },
};

type MatchResult = {
  indices: Set<number>;
  creations: Map<number, string>;
};

type SimGameResult = {
  level: number;
  tier: DifficultyTier;
  won: boolean;
  deadlocks: number;
  missingTargets: number;
  movesUsed: number;
  shuffles: number;
};

type SimState = {
  board: string[];
  crates: Set<number>;
  profile: BoardProfile;
  colors: string[];
  rng: () => number;
};

const colorOf = (item: string | undefined) => {
  if (!item || item === 'bomb') return null;
  if (item.startsWith('fish_')) return item.slice(5);
  if (item.startsWith('striped_')) return item.slice(item.indexOf('_', 8) + 1);
  return COLORS.includes(item) ? item : null;
};

const specialAt = (item: string | undefined) => {
  if (!item) return null;
  if (item.startsWith('fish_')) return { kind: 'fish' as const, color: item.slice(5) };
  if (item.startsWith('striped_v_')) return { kind: 'striped_v' as const, color: item.slice(10) };
  if (item.startsWith('striped_h_')) return { kind: 'striped_h' as const, color: item.slice(10) };
  return null;
};

const isColorSpecial = (item: string | undefined) => specialAt(item) !== null;

const getMatches = (
  board: string[],
  profile: BoardProfile,
  crates: Set<number>,
): MatchResult => {
  const indices = new Set<number>();
  const creations = new Map<number, string>();
  const blocked = (index: number) => profile.mask[index] !== 1 || crates.has(index);

  for (let row = 0; row < profile.rows - 1; row++) {
    for (let col = 0; col < profile.cols - 1; col++) {
      const square = [
        row * profile.cols + col,
        row * profile.cols + col + 1,
        (row + 1) * profile.cols + col,
        (row + 1) * profile.cols + col + 1,
      ];
      const color = colorOf(board[square[0]]);
      if (!color || square.some((index) => blocked(index) || colorOf(board[index]) !== color)) {
        continue;
      }
      square.forEach((index) => indices.add(index));
      creations.set(square[0], `fish_${color}`);
    }
  }

  for (let row = 0; row < profile.rows; row++) {
    for (let col = 0; col < profile.cols; ) {
      const start = row * profile.cols + col;
      const color = colorOf(board[start]);
      if (!color || blocked(start)) {
        col++;
        continue;
      }
      let length = 1;
      while (
        col + length < profile.cols &&
        !blocked(row * profile.cols + col + length) &&
        colorOf(board[row * profile.cols + col + length]) === color
      ) {
        length++;
      }
      if (length >= 3) {
        for (let offset = 0; offset < length; offset++) indices.add(start + offset);
        if (length >= 5) creations.set(start + Math.floor(length / 2), 'bomb');
        else if (length === 4) {
          creations.set(start + Math.floor(length / 2), `striped_v_${color}`);
        }
      }
      col += length;
    }
  }

  for (let col = 0; col < profile.cols; col++) {
    for (let row = 0; row < profile.rows; ) {
      const start = row * profile.cols + col;
      const color = colorOf(board[start]);
      if (!color || blocked(start)) {
        row++;
        continue;
      }
      let length = 1;
      while (
        row + length < profile.rows &&
        !blocked((row + length) * profile.cols + col) &&
        colorOf(board[(row + length) * profile.cols + col]) === color
      ) {
        length++;
      }
      if (length >= 3) {
        for (let offset = 0; offset < length; offset++) {
          indices.add((row + offset) * profile.cols + col);
        }
        if (length >= 5) {
          creations.set((row + Math.floor(length / 2)) * profile.cols + col, 'bomb');
        } else if (length === 4) {
          creations.set((row + Math.floor(length / 2)) * profile.cols + col, `striped_h_${color}`);
        }
      }
      row += length;
    }
  }
  return { indices, creations };
};

const hasPossibleMoves = (state: SimState, minimum = 2) => {
  const { board, profile, crates } = state;
  let count = 0;
  for (let index = 0; index < board.length; index++) {
    if (profile.mask[index] !== 1 || crates.has(index)) continue;
    const neighbors = [
      index % profile.cols < profile.cols - 1 ? index + 1 : -1,
      Math.floor(index / profile.cols) < profile.rows - 1 ? index + profile.cols : -1,
    ];
    for (const neighbor of neighbors) {
      if (neighbor < 0 || profile.mask[neighbor] !== 1 || crates.has(neighbor)) continue;
      if (
        (isColorSpecial(board[index]) && isColorSpecial(board[neighbor])) ||
        board[index] === 'bomb' ||
        board[neighbor] === 'bomb'
      ) {
        count++;
      } else {
        const swapped = [...board];
        [swapped[index], swapped[neighbor]] = [swapped[neighbor], swapped[index]];
        const matches = getMatches(swapped, profile, crates).indices;
        if (matches.has(index) || matches.has(neighbor)) count++;
      }
      if (count >= minimum) return count;
    }
  }
  return count;
};

const isPlayable = (state: SimState) =>
  getMatches(state.board, state.profile, state.crates).indices.size === 0 &&
  hasPossibleMoves(state, 2) >= 2;

const shuffleToPlayable = (state: SimState) => {
  const indices = state.board
    .map((_, index) => index)
    .filter((index) => state.profile.mask[index] === 1 && !state.crates.has(index));
  for (let attempt = 0; attempt < AUTO_SHUFFLE_ATTEMPTS; attempt++) {
    for (let index = indices.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(state.rng() * (index + 1));
      [state.board[indices[index]], state.board[indices[swapIndex]]] = [
        state.board[indices[swapIndex]],
        state.board[indices[index]],
      ];
    }
    if (isPlayable(state)) return true;
  }
  return false;
};

const wouldCreateMatch = (
  board: string[],
  index: number,
  color: string,
  profile: BoardProfile,
  crates: Set<number>,
) => {
  const row = Math.floor(index / profile.cols);
  const col = index % profile.cols;
  const itemAt = (r: number, c: number) => {
    if (r < 0 || r >= profile.rows || c < 0 || c >= profile.cols) return '';
    const cell = r * profile.cols + c;
    return profile.mask[cell] === 1 && !crates.has(cell) ? board[cell] : '';
  };
  const same = (r: number, c: number) => colorOf(itemAt(r, c)) === color;
  if (same(row, col - 1) && same(row, col - 2)) return true;
  if (same(row - 1, col) && same(row - 2, col)) return true;
  if (same(row - 1, col - 1) && same(row - 1, col)) return true;
  if (same(row - 1, col) && same(row - 1, col + 1)) return true;
  if (same(row, col - 1) && same(row - 1, col - 1)) return true;
  if (same(row, col + 1) && same(row - 1, col + 1)) return true;
  return false;
};

const createInitialState = (
  level: number,
  profile: BoardProfile,
  balance: ReturnType<typeof getLevelBalance>,
  seed: number,
): SimState | null => {
  const rng = seededRandom(seed);
  const colors = COLORS.slice(0, balance.candyColorCount);
  const crates = new Set(getTargetIndices(level, profile, balance.targetCount));
  const state: SimState = {
    board: Array(profile.rows * profile.cols).fill(''),
    crates,
    profile,
    colors,
    rng,
  };

  for (let index = 0; index < state.board.length; index++) {
    if (profile.mask[index] !== 1 || crates.has(index)) continue;
    let candy = colors[Math.floor(rng() * colors.length)];
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = colors[Math.floor(rng() * colors.length)];
      state.board[index] = candidate;
      if (!wouldCreateMatch(state.board, index, candidate, profile, crates)) {
        candy = candidate;
        break;
      }
    }
    state.board[index] = candy;
  }

  let targetCount = state.board.filter((item) => item === balance.targetCandyColor).length;
  const targetCandidates = state.board
    .map((_, index) => index)
    .filter(
      (index) =>
        profile.mask[index] === 1 &&
        !crates.has(index) &&
        state.board[index] !== balance.targetCandyColor,
    );
  for (let index = targetCandidates.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [targetCandidates[index], targetCandidates[swapIndex]] = [
      targetCandidates[swapIndex],
      targetCandidates[index],
    ];
  }
  for (const index of targetCandidates) {
    if (targetCount >= balance.requiredTargetCandyCount) break;
    const previous = state.board[index];
    state.board[index] = balance.targetCandyColor;
    if (getMatches(state.board, profile, crates).indices.size === 0) targetCount++;
    else state.board[index] = previous;
  }
  if (targetCount < balance.requiredTargetCandyCount) return null;
  if (!isPlayable(state) && !shuffleToPlayable(state)) return null;
  return state;
};

const adjacentCrates = (indices: Set<number>, state: SimState) => {
  const hits = new Set<number>();
  indices.forEach((index) => {
    const row = Math.floor(index / state.profile.cols);
    const col = index % state.profile.cols;
    [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]].forEach(
      ([nextRow, nextCol]) => {
        if (nextRow < 0 || nextRow >= state.profile.rows || nextCol < 0 || nextCol >= state.profile.cols) return;
        const neighbor = nextRow * state.profile.cols + nextCol;
        if (state.profile.mask[neighbor] === 1 && state.crates.has(neighbor)) hits.add(neighbor);
      },
    );
  });
  return hits;
};

type EvaluatedMove = {
  first: number;
  second: number;
  score: number;
  matches: MatchResult;
  bombColor?: string;
};

const evaluateMoves = (state: SimState): EvaluatedMove[] => {
  const moves: EvaluatedMove[] = [];
  for (let index = 0; index < state.board.length; index++) {
    if (state.profile.mask[index] !== 1 || state.crates.has(index)) continue;
    const neighbors = [
      index % state.profile.cols < state.profile.cols - 1 ? index + 1 : -1,
      Math.floor(index / state.profile.cols) < state.profile.rows - 1
        ? index + state.profile.cols
        : -1,
    ];
    for (const neighbor of neighbors) {
      if (neighbor < 0 || state.profile.mask[neighbor] !== 1 || state.crates.has(neighbor)) continue;
      const firstCandy = state.board[index];
      const secondCandy = state.board[neighbor];
      if (firstCandy === 'bomb' || secondCandy === 'bomb') {
        const bombIndex = firstCandy === 'bomb' ? index : neighbor;
        const target = firstCandy === 'bomb' ? secondCandy : firstCandy;
        const targetColor = colorOf(target);
        if (!targetColor) continue;
        const targets = new Set<number>(
          state.board
            .map((candy, cell) => (colorOf(candy) === targetColor && !state.crates.has(cell) ? cell : -1))
            .filter((cell) => cell >= 0),
        );
        targets.add(bombIndex);
        const targetHits = adjacentCrates(targets, state).size;
        moves.push({
          first: index,
          second: neighbor,
          score: targetHits * 10 + targets.size + 10,
          matches: { indices: targets, creations: new Map() },
          bombColor: targetColor,
        });
        continue;
      }

      const swapped = [...state.board];
      [swapped[index], swapped[neighbor]] = [swapped[neighbor], swapped[index]];
      const matches = getMatches(swapped, state.profile, state.crates);
      if (!matches.indices.has(index) && !matches.indices.has(neighbor)) continue;
      const targetHits = adjacentCrates(matches.indices, state).size;
      const specialBonus = matches.creations.size * 8;
      const clearSpecialBonus = Array.from(matches.indices).filter((cell) =>
        isColorSpecial(swapped[cell]),
      ).length * 5;
      moves.push({
        first: index,
        second: neighbor,
        score: targetHits * 10 + matches.indices.size + specialBonus + clearSpecialBonus,
        matches,
      });
    }
  }
  return moves;
};

const applyGravityAndRefill = (state: SimState) => {
  const blocked = (index: number) =>
    state.profile.mask[index] !== 1 || state.crates.has(index);
  const empty = (item: string) => !item;

  while (true) {
    for (let col = 0; col < state.profile.cols; col++) {
      let segmentTop = 0;
      while (segmentTop < state.profile.rows) {
        if (blocked(segmentTop * state.profile.cols + col)) {
          segmentTop++;
          continue;
        }
        let segmentBottom = segmentTop;
        while (
          segmentBottom + 1 < state.profile.rows &&
          !blocked((segmentBottom + 1) * state.profile.cols + col)
        ) {
          segmentBottom++;
        }
        const candies: string[] = [];
        for (let row = segmentBottom; row >= segmentTop; row--) {
          const index = row * state.profile.cols + col;
          if (!empty(state.board[index])) candies.push(state.board[index]);
          state.board[index] = '';
        }
        candies.forEach((candy, offset) => {
          state.board[(segmentBottom - offset) * state.profile.cols + col] = candy;
        });
        segmentTop = segmentBottom + 1;
      }
    }

    let movedDiagonally = false;
    for (let row = 1; row < state.profile.rows; row++) {
      for (let col = 0; col < state.profile.cols; col++) {
        const target = row * state.profile.cols + col;
        const above = target - state.profile.cols;
        if (blocked(target) || !empty(state.board[target]) || !blocked(above)) continue;
        for (const sourceCol of col > 0 ? [col - 1, col + 1] : [col + 1]) {
          if (sourceCol < 0 || sourceCol >= state.profile.cols) continue;
          const source = (row - 1) * state.profile.cols + sourceCol;
          if (blocked(source) || empty(state.board[source])) continue;
          state.board[target] = state.board[source];
          state.board[source] = '';
          movedDiagonally = true;
          break;
        }
      }
    }
    if (movedDiagonally) continue;

    for (let col = 0; col < state.profile.cols; col++) {
      let segmentTop = 0;
      while (segmentTop < state.profile.rows) {
        if (blocked(segmentTop * state.profile.cols + col)) {
          segmentTop++;
          continue;
        }
        let segmentBottom = segmentTop;
        while (
          segmentBottom + 1 < state.profile.rows &&
          !blocked((segmentBottom + 1) * state.profile.cols + col)
        ) {
          segmentBottom++;
        }
        for (let row = segmentTop; row <= segmentBottom; row++) {
          const index = row * state.profile.cols + col;
          if (!empty(state.board[index])) break;
          state.board[index] = state.colors[Math.floor(state.rng() * state.colors.length)];
        }
        segmentTop = segmentBottom + 1;
      }
    }
    return;
  }
};

const resolveCascade = (
  state: SimState,
  initialMatches: Set<number>,
  initialCreations: Map<number, string>,
) => {
  let matches = new Set(initialMatches);
  let creations = new Map(initialCreations);
  let cascadeCount = 0;

  while (matches.size > 0 && cascadeCount++ < MAX_CASCADES) {
    const removed = new Set(matches);
    const crateHits = new Set<number>();
    const pending = Array.from(matches).filter((index) => isColorSpecial(state.board[index]));
    const activated = new Set<number>();
    const addBlastCell = (index: number) => {
      if (index < 0 || index >= state.board.length || state.profile.mask[index] !== 1) return;
      if (state.crates.has(index)) {
        crateHits.add(index);
        return;
      }
      removed.add(index);
      if (isColorSpecial(state.board[index]) && !activated.has(index)) pending.push(index);
    };

    while (pending.length > 0) {
      const index = pending.shift()!;
      if (activated.has(index)) continue;
      activated.add(index);
      const special = specialAt(state.board[index]);
      if (!special) continue;
      const row = Math.floor(index / state.profile.cols);
      const col = index % state.profile.cols;
      if (special.kind === 'fish') {
        const crateTargets = Array.from(state.crates);
        const targets =
          crateTargets.length > 0
            ? crateTargets
            : state.profile.mask
                .map((active, cell) => (active === 1 ? cell : -1))
                .filter((cell) => cell >= 0);
        if (targets.length === 0) continue;
        const target = targets[Math.floor(state.rng() * targets.length)];
        const targetRow = Math.floor(target / state.profile.cols);
        const targetCol = target % state.profile.cols;
        for (let blastRow = Math.max(0, targetRow - 1); blastRow <= Math.min(state.profile.rows - 1, targetRow + 1); blastRow++) {
          for (let blastCol = Math.max(0, targetCol - 1); blastCol <= Math.min(state.profile.cols - 1, targetCol + 1); blastCol++) {
            addBlastCell(blastRow * state.profile.cols + blastCol);
          }
        }
      } else if (special.kind === 'striped_v') {
        for (let blastRow = 0; blastRow < state.profile.rows; blastRow++) {
          addBlastCell(blastRow * state.profile.cols + col);
        }
      } else {
        for (let blastCol = 0; blastCol < state.profile.cols; blastCol++) {
          addBlastCell(row * state.profile.cols + blastCol);
        }
      }
    }

    if (activated.size === 0) {
      adjacentCrates(removed, state).forEach((index) => crateHits.add(index));
    }
    crateHits.forEach((index) => state.crates.delete(index));
    removed.forEach((index) => {
      if (state.profile.mask[index] === 1) state.board[index] = '';
    });
    creations.forEach((special, index) => {
      if (state.profile.mask[index] === 1 && !state.crates.has(index)) {
        state.board[index] = special;
      }
    });

    applyGravityAndRefill(state);
    const next = getMatches(state.board, state.profile, state.crates);
    matches = next.indices;
    creations = next.creations;
  }
  return cascadeCount < MAX_CASCADES;
};

const makeMove = (state: SimState, move: EvaluatedMove) => {
  if (move.bombColor) {
    const bombIndex = state.board[move.first] === 'bomb' ? move.first : move.second;
    const matchIndices = new Set<number>([bombIndex]);
    state.board.forEach((item, index) => {
      if (colorOf(item) === move.bombColor && !state.crates.has(index)) matchIndices.add(index);
    });
    return resolveCascade(state, matchIndices, new Map());
  }
  [state.board[move.first], state.board[move.second]] = [
    state.board[move.second],
    state.board[move.first],
  ];
  return resolveCascade(state, move.matches.indices, move.matches.creations);
};

const playGame = (level: number, gameIndex: number, tuning: BalanceTuning): SimGameResult => {
  const profile = getBoardProfile(level, ROWS, COLS, tuning);
  const base = AUTHORED_LEVEL_BASES[level];
  const balance = getLevelBalance(
    level,
    profile,
    base?.moves,
    base?.targetCount,
    tuning,
  );
  const seed = (Math.imul(level, 1000003) ^ Math.imul(gameIndex + 1, 0x45d9f3b)) >>> 0;
  const state = createInitialState(level, profile, balance, seed);
  const result: SimGameResult = {
    level,
    tier: getDifficultyTier(level),
    won: false,
    deadlocks: state ? 0 : 1,
    missingTargets: state ? 0 : 1,
    movesUsed: 0,
    shuffles: 0,
  };
  if (!state) return result;

  while (result.movesUsed < balance.moves && state.crates.size > 0) {
    let candidates = evaluateMoves(state);
    if (candidates.length < 2) {
      if (!shuffleToPlayable(state)) {
        result.deadlocks++;
        break;
      }
      result.shuffles++;
      candidates = evaluateMoves(state);
    }
    if (candidates.length === 0) {
      result.deadlocks++;
      break;
    }

    candidates.sort((first, second) => second.score - first.score);
    const shortlist = candidates.slice(0, Math.min(4, candidates.length));
    const weights = shortlist.map((candidate) =>
      Math.exp((candidate.score - shortlist[0].score) / 8),
    );
    const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
    let choice = state.rng() * weightTotal;
    let selected = shortlist[0];
    for (let index = 0; index < shortlist.length; index++) {
      choice -= weights[index];
      if (choice <= 0) {
        selected = shortlist[index];
        break;
      }
    }

    result.movesUsed++;
    if (!makeMove(state, selected)) {
      result.deadlocks++;
      break;
    }
    if (state.crates.size > 0 && !isPlayable(state)) {
      if (!shuffleToPlayable(state)) {
        result.deadlocks++;
        break;
      }
      result.shuffles++;
    }
  }
  result.won = state.crates.size === 0;
  return result;
};

const simulate = (tuning: BalanceTuning) => {
  const games: SimGameResult[] = [];
  for (let level = 1; level <= 100; level++) {
    for (let game = 0; game < GAMES_PER_LEVEL; game++) {
      games.push(playGame(level, game, tuning));
    }
  }
  return games;
};

const summarize = (games: SimGameResult[]) =>
  (['early', 'mid', 'hard', 'expert'] as DifficultyTier[]).map((tier) => {
    const tierGames = games.filter((game) => game.tier === tier);
    const wins = tierGames.filter((game) => game.won).length;
    const deadlocks = tierGames.reduce((sum, game) => sum + game.deadlocks, 0);
    const missingTargets = tierGames.reduce((sum, game) => sum + game.missingTargets, 0);
    return {
      tier,
      games: tierGames.length,
      wins,
      winRate: wins / tierGames.length,
      deadlocks,
      missingTargets,
      averageMoves: tierGames.reduce((sum, game) => sum + game.movesUsed, 0) / tierGames.length,
    };
  });

const printSummary = (title: string, games: SimGameResult[]) => {
  console.log(`\n${title}`);
  console.log('Tier     Games  Wins  Win Rate  Avg Moves  Deadlocks  Missing Targets');
  for (const row of summarize(games)) {
    console.log(
      `${row.tier.padEnd(8)} ${String(row.games).padStart(5)} ${String(row.wins).padStart(5)}  ${(row.winRate * 100).toFixed(1).padStart(7)}%  ${row.averageMoves.toFixed(1).padStart(9)}  ${String(row.deadlocks).padStart(9)}  ${String(row.missingTargets).padStart(15)}`,
    );
  }
  const wins = games.filter((game) => game.won).length;
  const deadlocks = games.reduce((sum, game) => sum + game.deadlocks, 0);
  console.log(`Total    ${games.length}  ${wins}  ${(wins / games.length * 100).toFixed(1)}%  deadlocks=${deadlocks}`);
};

const withinBands = (games: SimGameResult[]) =>
  summarize(games).every((row) => {
    const band = TIER_BANDS[row.tier];
    return row.winRate >= band.min && row.winRate <= band.max && row.deadlocks === 0 && row.missingTargets === 0;
  });

const cloneTuning = (tuning: BalanceTuning): BalanceTuning => ({
  moves: { ...tuning.moves },
  targets: { ...tuning.targets },
  colors: { ...tuning.colors },
  cutouts: { ...tuning.cutouts },
});

const autoTune = (initialGames: SimGameResult[], startingTuning: BalanceTuning) => {
  let tuning = cloneTuning(startingTuning);
  let games = initialGames;
  const maximumIterations = 18;

  for (let iteration = 0; iteration < maximumIterations && !withinBands(games); iteration++) {
    const tuningBeforePass = JSON.stringify(tuning);
    const rows = summarize(games);
    for (const row of rows) {
      if (row.deadlocks > 0 || row.missingTargets > 0) continue;
      const band = TIER_BANDS[row.tier];
      const baseColorCount = row.tier === 'early' ? 4 : row.tier === 'mid' ? 5 : 6;
      if (row.winRate > band.max) {
        const adjustment = Math.max(2, Math.ceil((row.winRate - band.max) * 30));
        tuning.moves[row.tier] = Math.max(-24, tuning.moves[row.tier] - adjustment);
        tuning.targets[row.tier] = Math.min(24, tuning.targets[row.tier] + Math.ceil(adjustment * 0.6));
        if (
          tuning.moves[row.tier] === -24 &&
          tuning.targets[row.tier] === 24 &&
          tuning.colors[row.tier] < 6 - baseColorCount
        ) {
          tuning.colors[row.tier]++;
        } else if (
          tuning.moves[row.tier] === -24 &&
          tuning.targets[row.tier] === 24 &&
          tuning.colors[row.tier] === 6 - baseColorCount &&
          tuning.cutouts[row.tier] < 5
        ) {
          tuning.cutouts[row.tier]++;
        }
      } else if (row.winRate < band.min) {
        const adjustment = Math.max(2, Math.ceil((band.min - row.winRate) * 30));
        tuning.moves[row.tier] = Math.min(24, tuning.moves[row.tier] + adjustment);
        tuning.targets[row.tier] = Math.max(-24, tuning.targets[row.tier] - Math.ceil(adjustment * 0.6));
        if (
          tuning.moves[row.tier] === 24 &&
          tuning.targets[row.tier] === -24 &&
          tuning.colors[row.tier] > 3 - baseColorCount
        ) {
          tuning.colors[row.tier]--;
        } else if (
          tuning.moves[row.tier] === 24 &&
          tuning.targets[row.tier] === -24 &&
          tuning.colors[row.tier] === 3 - baseColorCount &&
          tuning.cutouts[row.tier] > -5
        ) {
          tuning.cutouts[row.tier]--;
        }
      }
    }
    if (JSON.stringify(tuning) === tuningBeforePass) break;
    games = simulate(tuning);
    console.log(`Auto-tune pass ${iteration + 1}/${maximumIterations} complete.`);
  }
  return { tuning, games };
};

const initialTuning = cloneTuning(BALANCE_TUNING);

const before = simulate(initialTuning);
printSummary('BEFORE CALIBRATION (1,000 full games)', before);
const calibrated = autoTune(before, initialTuning);
printSummary('AFTER AUTO-TUNE (1,000 full games)', calibrated.games);
console.log('Calibrated tuning:', JSON.stringify(calibrated.tuning));
console.log('Game tuning currently exported:', JSON.stringify(BALANCE_TUNING));

if (!withinBands(calibrated.games)) {
  console.error('Auto-tuning did not place every tier in its requested band.');
  process.exitCode = 1;
}
