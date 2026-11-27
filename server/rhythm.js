import { rhythmConfig, rhythmElapsed, rhythmGrade, RHYTHM_WINDOWS } from '../shared/rhythm.js';
export function initRhythm(p, now) {
  const config = rhythmConfig(p.level);
  Object.assign(p, { rhythm: config, hits:0, errors:0, startedAt:now, deadline:Infinity, duration:null, pauses:[], judgement:null });
  p.beats = Array.from({length:config.target + config.maxErrors + 1}, (_,i) => config.prepareMs + config.travelMs + i*60000/config.bpm);
}
export function rhythmOutcome(p) { return p.hits >= p.rhythm.target ? true : p.errors >= p.rhythm.maxErrors ? false : null; }
function mark(p, grade, delta, now) {
  const success = ['PERFECT','GOOD','SOSO'].includes(grade);
  if(success) p.hits++; else p.errors++;
  p.judgement = { grade, timing: grade==='OUT'||Math.abs(delta)<1 ? '' : delta<0?'FAST':'SLOW', at:now, serial:(p.judgement?.serial || 0)+1 };
}
export function advanceRhythm(p, at, now=at) {
  const elapsed=rhythmElapsed(p,at);
  while(rhythmOutcome(p)===null && p.progress<p.beats.length && elapsed>p.beats[p.progress]+RHYTHM_WINDOWS.BAD) { p.progress++; mark(p,'OUT',0,now); }
}
export function hitRhythm(p, at, now) {
  advanceRhythm(p,at,now);
  if(rhythmOutcome(p)!==null)return;
  const delta=rhythmElapsed(p,at)-p.beats[p.progress];
  const grade=rhythmGrade(delta);
  if(grade!=='OUT')p.progress++;
  mark(p,grade,delta,now);
}
