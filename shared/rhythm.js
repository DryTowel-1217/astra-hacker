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
export const LANES = ['F','J'];
export function rhythmChart(config, level) {
  const song = TRACKS.find(t => t.id === config.trackId);
  const tier = level + 1 - song.minLevel;
  const halfBeat = 30000 / song.bpm;
  const phrase = song.pattern.flatMap(([lane, minTier, length], slot) =>
    Number(minTier) <= tier ? [{lane, slot, duration:Number(length || 0) * halfBeat}] : []);
  return Array.from({length:config.target + config.maxErrors}, (_, i) => {
    const {slot, lane, duration} = phrase[i % phrase.length];
    const start = slot + Math.floor(i / phrase.length) * song.pattern.length;
    return { lane, at:config.prepareMs + config.travelMs + start * halfBeat, duration };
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
// The server owns these states. The client can replay pending inputs on a
// copy for instant light effects without advancing either score gauge.
export function initLanes(notes) {
  return Object.fromEntries(LANES.map(lane => [lane,{
    next:notes.findIndex(n=>n.lane===lane), down:false, hold:null,
  }]));
}

export function rhythmOutcome(p) {
  return p.hits >= p.rhythm.target ? true : p.errors > p.rhythm.maxErrors ? false : null;
}

function consume(p, lane) {
  const state = p.lanes[lane];
  const index = state.next;
  let next = index + 1;
  while (next < p.notes.length && p.notes[next].lane !== lane) next++;
  state.next = next;
  return index;
}

function mark(p, lane, grade, delta, now) {
  if (grade === 'OUT' || grade === 'BAD') p.errors++;
  else if (grade !== 'HOLD') p.hits++;
  const timing = grade==='OUT' || Math.abs(delta)<1 ? '' : delta<0 ? 'FAST' : 'SLOW';
  p.judgement = {lane, grade, timing, at:now, serial:(p.judgement?.serial || 0)+1};
}

// Resolve expired heads and held tails in chronological order, even if
// a delayed server tick spans multiple events on different lanes.
export function advanceRhythm(p, at, now=at) {
  const elapsed = judgementTime(p,at);
  while (rhythmOutcome(p) === null) {
    let due = Infinity, lane;
    for (const key of LANES) {
      const {next, hold} = p.lanes[key];
      const expiry = hold ? hold.end : p.notes[next]?.at + RHYTHM_WINDOWS.BAD;
      if (expiry < due && (hold ? elapsed >= expiry : elapsed > expiry)) {
        lane = key;
        due = expiry;
      }
    }
    if (!lane) break;
    const state = p.lanes[lane];
    if (state.hold) {
      mark(p,lane,state.hold.grade,state.hold.delta,now);
      state.hold = null;
    } else {
      consume(p,lane);
      mark(p,lane,'OUT',0,now);
    }
  }
}

export function applyRhythmInput(p, {lane,value,at}, now) {
  const errorsBefore = p.errors;
  advanceRhythm(p,at,now);
  if (rhythmOutcome(p)!==null) return;
  const state=p.lanes[lane];
  const elapsed=judgementTime(p,at);
  if (value==='release') {
    state.down=false;
    if (state.hold) {
      const {end,grade,delta}=state.hold;
      // Allow a small release tolerance. No extra tap is needed at the tail.
      if (elapsed >= end - RHYTHM_WINDOWS.GOOD) mark(p,lane,grade,delta,now);
      else mark(p,lane,'BAD',elapsed-end,now);
      state.hold=null;
    }
    return;
  }
  if (state.down) return;
  state.down=true;
  let note=p.notes[state.next];
  // On very fast doubles a missed note can still be inside BAD when
  // the next one is already perfect. Resolve the miss only once.
  if (note && elapsed-note.at>RHYTHM_WINDOWS.SOSO) {
    const next=p.notes.find((n,i)=>i>state.next && n.lane===lane);
    if (next && Math.abs(elapsed-next.at) < elapsed-note.at) {
      consume(p,lane);
      mark(p,lane,'OUT',0,now);
      if (rhythmOutcome(p)!==null) return;
      note=next;
    }
  }
  const delta=elapsed-note?.at;
  const grade=rhythmGrade(delta);
  if (grade==='OUT' || grade==='BAD') {
    const other=lane==='F'?'J':'F';
    const wrong=p.notes[p.lanes[other].next];
    if (wrong && Math.abs(elapsed-wrong.at)<=RHYTHM_WINDOWS.SOSO) {
      consume(p,other);
      mark(p,lane,'OUT',0,now);
      return;
    }
    if (grade==='OUT') {
      if(p.errors===errorsBefore) mark(p,lane,'OUT',0,now);
      return;
    }
  }
  const index=consume(p,lane);
  if (note.duration && grade!=='BAD') {
    state.hold={index,end:note.at+note.duration,grade,delta};
    mark(p,lane,'HOLD',delta,now);
  } else mark(p,lane,grade,delta,now);
}
