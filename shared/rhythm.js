export const RHYTHM_WINDOWS = { PERFECT: 35, GOOD: 65, SOSO: 90, BAD: 125 };
export const RHYTHM_NETWORK_GRACE = 250;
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
