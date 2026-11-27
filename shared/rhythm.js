export const RHYTHM_WINDOWS = { PERFECT: 40, GOOD: 80, SOSO: 125, BAD: 170 };
export const RHYTHM_NETWORK_GRACE = 250;
export function rhythmConfig(level) {
  return { bpm: Math.min(180, 90 + level * 8), target: 8 + Math.min(8, level), maxErrors: Math.max(1, 6 - Math.floor(level * 5 / 8)), prepareMs: 2000, travelMs: 1800 };
}
export function rhythmGrade(delta) {
  const distance = Math.abs(delta);
  return Object.keys(RHYTHM_WINDOWS).find(grade => distance <= RHYTHM_WINDOWS[grade]) || 'OUT';
}
export function rhythmElapsed(pending, now) {
  const paused = (pending.pauses || []).reduce((sum, [start,end]) => sum + Math.max(0, Math.min(now,end)-start), 0);
  return now - pending.startedAt - paused;
}
