import { randomInt } from 'node:crypto';
import { tracksForLevel } from '../shared/tracks.js';
import { rhythmConfig, rhythmBeats, judgementTime, matchNote, RHYTHM_WINDOWS } from '../shared/rhythm.js';
export function initRhythm(p, now, offsetMs=0, trackId) {
  p.offsetMs = offsetMs;
  const pool = tracksForLevel(p.baseLevel);
  const config = rhythmConfig(p.baseLevel - 1, p.boost, trackId ?? pool[randomInt(pool.length)].id);
  Object.assign(p, { rhythm: config, hits:0, errors:0, startedAt:now, deadline:Infinity, duration:null, pauses:[], judgement:null });
  p.beats = rhythmBeats(config, p.baseLevel - 1);
}
export function rhythmOutcome(p) { return p.hits >= p.rhythm.target ? true : p.errors > p.rhythm.maxErrors ? false : null; }
function mark(p, grade, delta, now) {
  const success = ['PERFECT','GOOD','SOSO'].includes(grade);
  if(success) p.hits++; else p.errors++;
  p.judgement = { grade, timing: grade==='OUT'||Math.abs(delta)<1 ? '' : delta<0?'FAST':'SLOW', at:now, serial:(p.judgement?.serial || 0)+1 };
}
export function advanceRhythm(p, at, now=at) {
  const elapsed=judgementTime(p,at);
  while(rhythmOutcome(p)===null && p.progress<p.beats.length && elapsed>p.beats[p.progress]+RHYTHM_WINDOWS.BAD) { p.progress++; mark(p,'OUT',0,now); }
}
export function hitRhythm(p, at, now) {
  const match = matchNote(p.beats, p.progress, judgementTime(p,at));
  const skipped = match.index > p.progress;
  while (p.progress < match.index) {
    p.progress++;
    mark(p,'OUT',0,now);
    if (rhythmOutcome(p)!==null) return;
  }
  if (skipped && match.grade === 'OUT') return;
  p.progress = match.next;
  mark(p,match.grade,match.delta,now);
}
