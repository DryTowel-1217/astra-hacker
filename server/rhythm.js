import { randomInt } from 'node:crypto';
import { tracksForLevel } from '../shared/tracks.js';
import { rhythmConfig, rhythmChart, initLanes, LANES, judgementTime, applyRhythmInput, RHYTHM_NETWORK_GRACE, RHYTHM_WINDOWS } from '../shared/rhythm.js';
export function initRhythm(p, now, offsetMs=0, trackId) {
  p.offsetMs = offsetMs;
  const pool = tracksForLevel(p.baseLevel);
  const config = rhythmConfig(p.baseLevel - 1, p.boost, trackId ?? pool[randomInt(pool.length)].id);
  Object.assign(p, { rhythm: config, hits:0, errors:0, startedAt:now, deadline:Infinity, duration:null, pauses:[], judgement:null });
  p.notes = rhythmChart(config, p.baseLevel - 1);
  p.lanes = initLanes(p.notes);
}

export function handleRhythm(p, data, now) {
  const {lane,value,at} = data;
  if(!LANES.includes(lane) || !['hit','release'].includes(value)) return {error:'F 또는 J를 눌러 주세요.'};
  if(!Number.isFinite(at) || at<now-RHYTHM_NETWORK_GRACE || at>now+30 || at<(p.lastInputAt??-Infinity)) {
    return {error:'지난 입력은 처리할 수 없어요.'};
  }
  // Releases during a freeze must clear the physical key, too.
  if(value==='hit' && (p.pauses.some(([start,end])=>at>=start&&at<end) ||
    judgementTime(p,at)<p.notes[0].at-RHYTHM_WINDOWS.BAD)) return {error:'준비 또는 버퍼링 중이에요.'};
  p.lastInputAt=at;
  applyRhythmInput(p,data,now);
}
