/**
 * LocalStorage persistence for FreeCell Level Map, Statistics, and In-Progress Game.
 */

const STORAGE_KEY_RECORDS = 'ms_freecell_level_records_v1';
const STORAGE_KEY_STATS = 'ms_freecell_global_stats_v1';
const STORAGE_KEY_SESSION = 'ms_freecell_active_session_v1';
const STORAGE_KEY_SETTINGS = 'ms_freecell_settings_v1';

const DEFAULT_STATS = {
  currentStreak: 0,
  bestStreak: 0,
  totalGamesStarted: 0,
  totalWins: 0,
};

const DEFAULT_SETTINGS = {
  soundEnabled: true,
  autoMoveEnabled: true,
  mapViewMode: 'path', // 'path' | 'grid'
};

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return { ...structuredClone(fallback), ...JSON.parse(raw) };
  } catch {
    return structuredClone(fallback);
  }
}

function safeReadPlain(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export function getAllRecords() {
  return safeReadPlain(STORAGE_KEY_RECORDS, {});
}

export function getLevelRecord(dealNumber) {
  const all = getAllRecords();
  return all[String(dealNumber)] || null;
}

export function recordLevelAttempt(dealNumber) {
  const all = getAllRecords();
  const key = String(dealNumber);
  const existing = all[key] || {
    dealNumber,
    status: 'attempted',
    attempts: 0,
    wins: 0,
    bestScore: null,
    bestTime: null,
    bestMoves: null,
    stars: 0,
    lastPlayedAt: null,
  };

  existing.attempts += 1;
  existing.lastPlayedAt = new Date().toISOString();
  all[key] = existing;
  safeWrite(STORAGE_KEY_RECORDS, all);

  const stats = getGlobalStats();
  stats.totalGamesStarted += 1;
  safeWrite(STORAGE_KEY_STATS, stats);

  return existing;
}

export function recordLevelWin(dealNumber, { score, elapsedSeconds, moves, stars }) {
  const all = getAllRecords();
  const key = String(dealNumber);
  const existing = all[key] || {
    dealNumber,
    status: 'won',
    attempts: 1,
    wins: 0,
    bestScore: null,
    bestTime: null,
    bestMoves: null,
    stars: 0,
    lastPlayedAt: null,
  };

  existing.status = 'won';
  existing.wins += 1;
  if (existing.bestScore === null || score > existing.bestScore) {
    existing.bestScore = score;
  }
  if (existing.bestTime === null || elapsedSeconds < existing.bestTime) {
    existing.bestTime = elapsedSeconds;
  }
  if (existing.bestMoves === null || moves < existing.bestMoves) {
    existing.bestMoves = moves;
  }
  if (stars > (existing.stars || 0)) {
    existing.stars = stars;
  }
  existing.lastPlayedAt = new Date().toISOString();

  all[key] = existing;
  safeWrite(STORAGE_KEY_RECORDS, all);

  const stats = getGlobalStats();
  stats.totalWins += 1;
  stats.currentStreak += 1;
  if (stats.currentStreak > stats.bestStreak) {
    stats.bestStreak = stats.currentStreak;
  }
  safeWrite(STORAGE_KEY_STATS, stats);

  return existing;
}

export function resetStreakIfAbandoned() {
  const stats = getGlobalStats();
  if (stats.currentStreak > 0) {
    stats.currentStreak = 0;
    safeWrite(STORAGE_KEY_STATS, stats);
  }
}

export function getGlobalStats() {
  return safeRead(STORAGE_KEY_STATS, DEFAULT_STATS);
}

export function getAggregatedSummary() {
  const records = getAllRecords();
  const stats = getGlobalStats();
  const list = Object.values(records);

  const wonList = list.filter((r) => r.status === 'won');
  const attemptedOnly = list.filter((r) => r.status !== 'won');
  const totalStars = wonList.reduce((acc, r) => acc + (r.stars || 0), 0);
  const bestScore = wonList.reduce((max, r) => Math.max(max, r.bestScore || 0), 0);
  const fastestTime = wonList.reduce(
    (min, r) => (r.bestTime !== null && (min === null || r.bestTime < min) ? r.bestTime : min),
    null
  );
  const winRate =
    list.length > 0 ? Math.round((wonList.length / list.length) * 100) : 0;

  return {
    wonCount: wonList.length,
    attemptedCount: list.length,
    inProgressCount: attemptedOnly.length,
    totalStars,
    bestScore,
    fastestTime,
    winRate,
    currentStreak: stats.currentStreak,
    bestStreak: stats.bestStreak,
    totalWins: stats.totalWins,
  };
}

export function saveActiveSession(session) {
  safeWrite(STORAGE_KEY_SESSION, session);
}

export function loadActiveSession() {
  return safeReadPlain(STORAGE_KEY_SESSION, null);
}

export function clearActiveSession() {
  try {
    localStorage.removeItem(STORAGE_KEY_SESSION);
  } catch {
    // ignore
  }
}

export function getSettings() {
  return safeRead(STORAGE_KEY_SETTINGS, DEFAULT_SETTINGS);
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  safeWrite(STORAGE_KEY_SETTINGS, next);
  return next;
}

export function clearAllProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY_RECORDS);
    localStorage.removeItem(STORAGE_KEY_STATS);
    localStorage.removeItem(STORAGE_KEY_SESSION);
  } catch {
    // ignore
  }
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '--:--';
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
