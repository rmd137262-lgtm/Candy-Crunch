import AsyncStorage from '@react-native-async-storage/async-storage';

export type GameErrorContext = {
  screen: string;
  action: string;
  level?: number;
};

type GameErrorOverrides = Partial<GameErrorContext> & {
  stack?: string;
};

let currentErrorContext: GameErrorContext = {
  screen: 'unknown',
  action: 'unhandled',
};

export function setGameErrorContext(context: Partial<GameErrorContext>) {
  currentErrorContext = { ...currentErrorContext, ...context };
}

export function reportGameError(error: unknown, overrides: GameErrorOverrides = {}) {
  const resolvedError = error instanceof Error ? error : new Error(String(error));
  const context = { ...currentErrorContext, ...overrides };
  const stack = overrides.stack ?? resolvedError.stack ?? resolvedError.message;
  console.error(
    `[GameHealth] screen=${context.screen} action=${context.action} level=${context.level ?? 'n/a'}`,
    resolvedError.message,
    stack,
  );
}

const backupKeyFor = (key: string) => `${key}.backup.v1`;
const lastWriteTimestamps = new Map<string, number>();

const encodeSnapshot = (value: string, timestamp: number) =>
  JSON.stringify({ __gameStorageSnapshot: 1, timestamp, value });

const decodeSnapshot = (serialized: string | null) => {
  if (serialized === null) return null;
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      '__gameStorageSnapshot' in parsed &&
      'timestamp' in parsed &&
      'value' in parsed &&
      parsed.__gameStorageSnapshot === 1 &&
      typeof parsed.timestamp === 'number' &&
      typeof parsed.value === 'string'
    ) {
      return { value: parsed.value, timestamp: parsed.timestamp };
    }
  } catch {
    // Existing app data is stored as raw strings, not necessarily JSON envelopes.
  }
  return { value: serialized, timestamp: 0 };
};

export async function readGameStorage(key: string): Promise<string | null> {
  let primaryValue: string | null = null;
  let backupValue: string | null = null;
  try {
    primaryValue = await AsyncStorage.getItem(key);
  } catch (error) {
    reportGameError(error, { action: `storage.read:${key}` });
  }
  try {
    backupValue = await AsyncStorage.getItem(backupKeyFor(key));
  } catch (error) {
    reportGameError(error, { action: `storage.backup-read:${key}` });
  }

  const primary = decodeSnapshot(primaryValue);
  const backup = decodeSnapshot(backupValue);
  if (!primary && !backup) return null;
  const latest = !primary || (backup && backup.timestamp > primary.timestamp)
    ? backup
    : primary;
  if (!latest) return null;

  if (latest === backup) {
    void AsyncStorage.setItem(key, encodeSnapshot(latest.value, latest.timestamp)).catch(
      (error: unknown) => reportGameError(error, { action: `storage.restore:${key}` }),
    );
  }
  return latest.value;
}

export async function writeGameStorage(key: string, value: string): Promise<void> {
  const timestamp = Math.max(Date.now(), (lastWriteTimestamps.get(key) ?? 0) + 1);
  lastWriteTimestamps.set(key, timestamp);
  const snapshot = encodeSnapshot(value, timestamp);
  try {
    await AsyncStorage.setItem(backupKeyFor(key), snapshot);
  } catch (error) {
    reportGameError(error, { action: `storage.backup-write:${key}` });
  }
  try {
    await AsyncStorage.setItem(key, snapshot);
  } catch (error) {
    reportGameError(error, { action: `storage.write:${key}` });
    throw error;
  }
}

export function repairBoardCells<T>({
  board,
  mask,
  expectedLength,
  isValidCell,
  createCell,
}: {
  board: readonly T[];
  mask: readonly number[];
  expectedLength: number;
  isValidCell: (cell: T) => boolean;
  createCell: (index: number, isPlayable: boolean) => T;
}) {
  const repairedBoard = Array.from({ length: expectedLength }, (_, index) => {
    const isPlayable = mask[index] === 1;
    const cell = board[index];
    if (!isPlayable) return createCell(index, false);
    if (cell !== undefined && isValidCell(cell)) return cell;
    return createCell(index, true);
  });
  const repaired =
    board.length !== expectedLength ||
    mask.length !== expectedLength ||
    repairedBoard.some((cell, index) => cell !== board[index]);
  return { board: repairedBoard, repaired };
}
