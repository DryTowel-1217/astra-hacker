export const RHYTHM_WINDOWS = { PERFECT: 50, GOOD: 100, SOSO: 135, BAD: 165 };
export const RHYTHM_NETWORK_GRACE = 250;
export const SYNC_LIMIT = 150;
export const SYNC_STEP = 5;
export const validOffset = value => Number.isInteger(value) && Math.abs(value) <= SYNC_LIMIT && value % SYNC_STEP === 0;
export function rhythmConfig(level) {
  return { bpm: Math.min(180, 158 + level * 2), target: 12 + level * 2, maxErrors: Math.max(1, 6 - Math.floor(level * 5 / 8)), prepareMs: 2000, travelMs: 1500 };
}
// 호랑풍류가의 158 BPM을 기준으로 만든 4마디 패턴. 한 칸은 반 박,
// 숫자는 해당 노트를 처음 추가하는 난이도(0부터), - 는 쉼표다.
const phrases = ['041-0206', '03710-50', '0856020-', '074308-0'];
export function rhythmBeats(config, level) {
  const slots = [...phrases.join('')].flatMap((note, i) => note !== '-' && Number(note) <= level ? [i] : []);
  const halfBeat = 30000 / config.bpm;
  // Misses may require a few more notes to reach the success target.
  return Array.from({length: config.target + config.maxErrors - 1}, (_, i) => {
    const offset = Math.floor(i / slots.length) * 32 + slots[i % slots.length];
    return config.prepareMs + config.travelMs + offset * halfBeat;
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
