import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../shared/tracks.js';
import { advanceRhythm, initLanes, rhythmOutcome } from '../shared/rhythm.js';
import { initRhythm, handleRhythm } from '../server/rhythm.js';
import { chartInputs } from './helpers.js';

test('10곡 × 3단계에서 단타·롱노트를 양손으로 끝까지 연주할 수 있다',()=>{
  for(const track of TRACKS){
    assert.equal(track.pattern.length,64);
    for(const token of track.pattern) assert.match(token,/^(?:\.|[FJ][012][23]?)$/);
    for(let tier=0;tier<3;tier++) {
      for(const boost of [0,10]) {
        const p={baseLevel:track.minLevel+tier, boost};
        initRhythm(p,10000,[-150,0,150][tier],track.id);
        const context='track '+track.id+' level '+p.baseLevel+' boost '+boost;
        const first=p.notes.slice(0,p.rhythm.target);
        for(const lane of ['F','J']) {
          assert.ok(first.some(n=>n.lane===lane && n.duration===0),context);
          assert.ok(first.some(n=>n.lane===lane && n.duration>0),context);
          let end=0;
          for(const n of p.notes.filter(n=>n.lane===lane)){
            assert.ok(n.at-end>=150,context);
            end=n.at+n.duration;
          }
        }
        for(const event of chartInputs(p)){
          if(rhythmOutcome(p)!==null)break;
          const at=p.startedAt+event.at+p.offsetMs;
          advanceRhythm(p,at-190);
          assert.equal(handleRhythm(p,{...event,at},at+60),undefined);
        }
        assert.equal(p.errors,0,context);
        assert.equal(p.hits,p.rhythm.target,context);
        assert.equal(rhythmOutcome(p),true,context);
      }
    }
  }
});

function fixture(){
  const p={baseLevel:1,boost:0};
  initRhythm(p,0,0,1);
  p.notes=[
    {lane:'F',at:3500,duration:900}, {lane:'J',at:3800,duration:0},
    {lane:'J',at:4200,duration:0}, {lane:'F',at:4750,duration:0},
  ];
  p.lanes=initLanes(p.notes);
  const send=(lane,at,value='hit',now=at)=>handleRhythm(p,{lane,at,value},now);
  return {p,send};
}

test('롱노트 유지 중 반대쪽 입력, 반복 입력 차단, 끝을 지나면 한 번만 성공',()=>{
  const {p,send}=fixture();
  send('F',3500);
  assert.equal(p.hits,0);
  assert.equal(p.judgement.grade,'HOLD');
  send('F',3650);
  send('J',3800);
  send('J',3920,'release');
  send('J',4200);
  assert.equal(p.hits,2);
  advanceRhythm(p,4399);
  assert.equal(p.hits,2);
  advanceRhythm(p,4400);
  assert.equal(p.hits,3);
  send('F',4450,'release');
  assert.equal(p.hits,3);
  assert.equal(p.errors,0);
});

test('롱노트를 일찍 떼면 한 번만 실패하고 끝 100ms 이내에 떼면 성공',()=>{
  for(const gap of [101,100]){
    const {p,send}=fixture();
    send('F',3500);
    send('J',3800);
    send('J',3890,'release');
    send('J',4200);
    send('F',4400-gap,'release');
    advanceRhythm(p,4600);
    assert.equal(p.errors,Number(gap===101));
    assert.equal(p.hits,gap===101?2:3);
    assert.equal(p.lanes.F.hold,null);
  }
});

test('잘못된 키, 같은 키 자동 반복, 잘못된 시각으로 판정을 얻지 못한다',()=>{
  const {p,send}=fixture();
  assert.ok(send('Space',3500).error);
  assert.ok(send(undefined,3500).error);
  assert.ok(send('F',3500,'hit',3751).error);
  send('J',3500);
  assert.equal(p.errors,1);
  send('J',3800);
  assert.equal(p.hits,0);
  send('J',3801,'release');
  send('J',3802);
  assert.equal(p.hits,1);
  assert.equal(p.errors,1);
});

test('버퍼링 동안 롱노트 시간은 정지하고 키를 놓을 수 있다',()=>{
  for(const release of [true,false]){
    const {p,send}=fixture();
    send('F',3500);
    p.pauses.push([3600,6600]);
    assert.ok(send('J',3800).error);
    if(release)send('F',4500,'release');
    advanceRhythm(p,6599);
    assert.equal(p.hits,0);
    send('J',6800);
    send('J',6850,'release');
    send('J',7200);
    advanceRhythm(p,7400);
    assert.equal(p.hits,release?2:3);
    assert.equal(p.errors,Number(release));
  }
});

