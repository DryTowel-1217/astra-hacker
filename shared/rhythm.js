import { tracksForLevel, TRACKS } from './tracks.js';

export const RHYTHM_WINDOWS = { PERFECT: 50, GOOD: 100, SOSO: 135, BAD: 165 };
export const RHYTHM_NETWORK_GRACE = 250;
export const SYNC_LIMIT = 150;
export const SYNC_STEP = 5;
export const validOffset = value => Number.isInteger(value) && Math.abs(value) <= SYNC_LIMIT && value % SYNC_STEP === 0;
// level은 DDoS가 적용되기 전의 0부터 시작하는 기본 레벨이다.
export function rhythmConfig(level, boost = 0, trackId) {
  const pool = tracksForLevel(level + 1);
  const song = trackId == null ? pool[0] : pool.find(t => t.id === trackId);
  if (!song) throw RangeError('레벨에 맞는 트랙이 없습니다.');
  return {
    trackId: song.id, bpm: song.bpm, target: 20 + Math.floor(level / 3) * 5 + 2 * boost,
    maxErrors: Math.max(1, 10 - boost), prepareMs: 2000, travelMs: 1500,
  };
}
export function rhythmBeats(config, level) {
  const song = TRACKS.find(t => t.id === config.trackId);
  const tier = level + 1 - song.minLevel;
  const slots = [...song.pattern].flatMap((note, i) => Number(note) <= tier ? [i] : []);
  // 허용 실수를 전부 소진해도 목표까지 칠 수 있는 노트가 남아야 한다.
  return Array.from({length: config.target + config.maxErrors}, (_, i) => {
    const slot = Math.floor(i / slots.length) * song.pattern.length + slots[i % slots.length];
    return config.prepareMs + config.travelMs + slot * 30000 / config.bpm;
  });
}
export function rhythmGrade(delta) {
  const distance = Math.abs(delta);
  return Object.keys(RHYTHM_WINDOWS).find(grade => distance <= RHYTHM_WINDOWS[grade]) || 'OUT';
}
export function rhythmElapsed(pending, now) {
  const paused = (pending.pauses || []).reduce((sum, [start,end]) => sum + Math.max(0, Math.min(now,end)-start), 0);
  return now - pending.startedAt - paused;
}

// Positive calibration compensates for a late keypress. Keep the raw timestamp
// untouched for network validation and use the same clock for misses and hits.
export function judgementTime(p, at) {
  return rhythmElapsed(p, at) - (p.offsetMs ?? 0);
}
export function matchNote(beats, progress, elapsed) {
  let index = progress;
  while (index < beats.length && elapsed > beats[index] + RHYTHM_WINDOWS.BAD) index++;
  // If a late press is still a hit, don't turn it into a miss plus an early
  // hit on the next note. For overlapping windows prefer the first playable note.
  if (index + 1 < beats.length && elapsed > beats[index] + RHYTHM_WINDOWS.SOSO &&
      elapsed - beats[index] > beats[index + 1] - elapsed) index++;
  const delta = elapsed - beats[index];
  const grade = index === beats.length ? 'OUT' : rhythmGrade(delta);
  return { index, grade, delta, next: index + Number(grade !== 'OUT') };
}
