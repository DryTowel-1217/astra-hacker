import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer,startGame,act,tick,view,availableAttacks } from '../server/game.js';
import { tracksForLevel, TRACKS } from '../shared/tracks.js';
import { playChart } from './helpers.js';
import { rhythmConfig,rhythmChart,rhythmGrade,rhythmElapsed } from '../shared/rhythm.js';
function setup(difficulty='hard',mode='multi'){
  const a=makePlayer('a','A'), b=makePlayer(mode==='single'?'bot':'b','B');a.secret='1234';b.secret='5678';
  const room={mode,difficulty,players:[a,b]};startGame(room,1000);room.turn=0;return {room,a,b};
}
test('버퍼링은 내 방어에서만 사용하며 3초 동안 표시 시간을 고정한다',()=>{
  const {room,a,b}=setup();a.items.buffering=1;b.items.buffering=2;
  assert.ok(act(room,b,{type:'buffering',id:'none'},1050).error);
  act(room,a,{type:'attack',attack:'ransom'},1100);const p=room.pending,deadline=p.deadline;
  assert.ok(act(room,a,{type:'buffering',id:p.id},1200).error);
  assert.equal(act(room,b,{type:'buffering',id:p.id},1200).ok,true);assert.equal(b.items.buffering,1);assert.equal(p.deadline,deadline+3000);
  assert.equal(view(room,b,1300).mini.seconds,view(room,b,4000).mini.seconds);assert.equal(view(room,b,4199).mini.frozen,true);assert.equal(view(room,b,4200).mini.frozen,false);
  tick(room,deadline+100);assert.equal(room.stage,'defense');tick(room,deadline+3000);assert.equal(room.result.success,false);
  assert.ok(act(room,b,{type:'buffering',id:p.id},deadline+3100).error);
});
test('리듬 버퍼링은 패킷 시간도 정지시키고 중첩 사용도 정확히 계산한다',()=>{
  const {room,a,b}=setup();b.items.buffering=2;act(room,a,{type:'attack',attack:'rhythm'},1100);const p=room.pending;
  act(room,b,{type:'buffering',id:p.id},3300);act(room,b,{type:'buffering',id:p.id},3500);
  assert.equal(rhythmElapsed(p,4000),2200);assert.equal(rhythmElapsed(p,9000),2200);assert.equal(rhythmElapsed(p,9500),2400);
  assert.ok(act(room,b,{type:'defend',id:p.id,value:'hit',lane:'F',at:4000},4000).error);
});
test('리듬은 2초 준비, 엇박, 무제한 시간, 레벨별 선곡과 고정 목표를 사용한다',()=>{
  const lo=rhythmConfig(0),hi=rhythmConfig(8);assert.equal(lo.prepareMs,2000);assert.equal(lo.maxErrors,10);assert.equal(hi.maxErrors,10);assert.ok(hi.bpm>lo.bpm);
  const {room,a,b}=setup();act(room,a,{type:'attack',attack:'rhythm'},1100);const p=room.pending;assert.equal(p.deadline,Infinity);
  assert.equal(lo.bpm,145);
  assert.ok(new Set(p.notes.slice(1).map((n,i)=>Math.round(n.at-p.notes[i].at))).size>=3);
  for(let level=0;level<=8;level++) {
    const game=setup();game.room.round=2*level+1;
    act(game.room,game.a,{type:'attack',attack:'rhythm'},1100);
    const m=game.room.pending;
    assert.equal(m.rhythm.target,[20,25,30][Math.floor(level/3)]);
    assert.equal(m.rhythm.maxErrors,10);
    assert.ok(tracksForLevel(level+1).some(song=>song.id===m.rhythm.trackId));
    playChart(game.room,game.b);
    assert.equal(game.room.result.success,true);
  }
  assert.ok(act(room,b,{type:'defend',id:p.id,value:'hit',lane:'F',at:1500},1500).error);assert.equal(p.errors,0);
});
test('리듬 판정은 다섯 단계이며 BAD/OUT만 실패 게이지에 누적한다',()=>{
  for(const [offset,grade] of [[0,'PERFECT'],[50,'PERFECT'],[51,'GOOD'],[100,'GOOD'],[101,'SOSO'],[135,'SOSO'],[136,'BAD'],[165,'BAD'],[166,'OUT']]){
    assert.equal(rhythmGrade(offset),grade);
    assert.equal(rhythmGrade(-offset),grade);
  }
  const {room,a,b}=setup();act(room,a,{type:'attack',attack:'rhythm'},1100);const p=room.pending;
  let now=p.startedAt+p.notes[0].at-60;act(room,b,{type:'defend',id:p.id,value:'hit',lane:p.notes[0].lane,at:now},now+100);assert.equal(p.hits,1);assert.equal(p.judgement.grade,'GOOD');assert.equal(p.judgement.timing,'FAST');
  act(room,b,{type:'defend',id:p.id,value:'release',lane:p.notes[0].lane,at:now+100},now+120);
  now=p.startedAt+p.notes[1].at+145;act(room,b,{type:'defend',id:p.id,value:'hit',lane:p.notes[1].lane,at:now},now);assert.equal(p.errors,1);assert.equal(p.hits,1);assert.equal(room.stage,'defense');assert.equal(p.judgement.timing,'SLOW');
  assert.ok(act(room,b,{type:'defend',id:p.id,value:'hit',lane:p.notes[1].lane,at:now-500},now).error);
});
test('싱크는 수신 유예와 별개로 타격, 자동 미스, 시작 판정에 일관되게 적용된다',()=>{
  for(const offset of [-150,0,150]){
    const {room,a,b}=setup();b.offsetMs=offset;
    act(room,a,{type:'attack',attack:'rhythm'},1100);
    const p=room.pending;
    const at=p.startedAt+p.notes[0].at+offset;
    const press=time=>act(room,b,{type:'defend',id:p.id,value:'hit',lane:p.notes[0].lane,at:time},time+220);
    assert.ok(press(at-200).error);
    assert.equal(p.errors,0);
    assert.ok(press(at).ok);assert.equal(p.judgement.grade,'PERFECT');
    const miss=p.startedAt+p.notes[1].at+offset+165+250;
    tick(room,miss-1);assert.equal(p.errors,0);
    tick(room,miss+1);assert.equal(p.errors,1);
  }
});
test('불빛은 2초 대기 후 켜지고 대기 중에는 입력할 수 없다',()=>{
  const {room,a,b}=setup();act(room,a,{type:'attack',attack:'memory'},1100);const p=room.pending;
  assert.equal(view(room,b,3099).mini.preparing,true);assert.equal(view(room,b,3099).mini.flash,null);assert.equal(view(room,b,3100).mini.flash,p.sequence[0]);
  assert.ok(act(room,b,{type:'defend',id:p.id,value:p.sequence[0]},2000).error);
});
test('싱글은 내 비밀번호 대신 하트5/4/3을 쓰며 상대 비밀번호 입력은 유지한다',()=>{
  for(const [difficulty,lives] of [['easy',5],['normal',4],['hard',3]]){
    const {room,a,b}=setup(difficulty,'single');assert.equal(a.lives,lives);assert.equal(view(room,a).me.secret,null);assert.equal(view(room,a).requiresPassword,false);assert.equal(availableAttacks(room,a).includes('brute'),true);
    assert.ok(act(room,a,{type:'attack',attack:'brute',guess:'x'},1100).error);
    a.items.firewall=1;
    for(let i=0;i<lives+1;i++){
      room.stage='attack';room.turn=1;room.attackDeadline=null;b.usedAt={};act(room,b,{type:'attack',attack:'ransom'},2000+i*10000);const p=room.pending;
      act(room,a,{type:'defend',id:p.id,value:'Z'},2100+i*10000);assert.equal(a.lives,lives-Math.max(0,i));assert.equal(b.hintCount,0);
    }
    assert.equal(room.phase,'finished');const elapsed=view(room,a,room.endedAt).elapsed;assert.equal(view(room,a,room.endedAt+99999).elapsed,elapsed);
  }
});
test('트랙 10개는 레벨 구간에 맞고 높은 레벨에서 노트가 더 촘촘하다',()=>{
  assert.deepEqual([1,4,7].map(n=>tracksForLevel(n).map(t=>t.id)),[[1,2,3],[4,5,6,7],[8,9,10]]);
  for(const song of TRACKS) {
    let last=Infinity;
    for(let level=song.minLevel-1;level<song.minLevel+2;level++) {
      const config=rhythmConfig(level,0,song.id), notes=rhythmChart(config,level), beats=notes.map(n=>n.at);
      assert.equal(config.target,[20,25,30][Math.floor(level/3)]);
      assert.equal(beats.length,config.target+10);
      assert.equal(rhythmConfig(level,3,song.id).target,config.target+6);
      assert.equal(beats[0],3500);
      assert.ok(beats.every((time,i)=>!i||time>beats[i-1]));
      assert.ok(beats[config.target-1] < last);
      last=beats[config.target-1];
    }
  }
});
test('리듬에 DDoS 중첩은 선곡과 BPM을 유지하고 목표와 실수 허용량만 바꾼다',()=>{
  for (const boost of [0,1,2,9,12]) {
    const {room,a,b}=setup();
    a.items.ddos=boost;
    for(let i=0;i<boost;i++)assert.ok(act(room,a,{type:'ddos'},1050).ok);
    act(room,a,{type:'attack',attack:'rhythm'},1100);
    const p=room.pending, {target,maxErrors,trackId}=p.rhythm;
    assert.equal(target,20+boost*2);
    assert.equal(maxErrors,Math.max(1,10-boost));
    assert.ok(trackId<=3);
    tick(room,p.startedAt+p.notes[maxErrors-1].at+416);
    assert.equal(p.errors,maxErrors);
    assert.equal(room.stage,'defense');
    tick(room,p.startedAt+p.notes[maxErrors].at+416);
    assert.equal(room.result.success,false);
    assert.equal(b.incomingBoost,0);
  }
});
test('불빛 표시와 3·2·1은 입력 시간을 소모하지 않고 입력과 버퍼링을 차단한다',()=>{
  for(const difficulty of ['easy','normal','hard','tutorial']){
    const {room,a,b}=setup(difficulty,'single');
    room.turn=1;
    if(difficulty==='tutorial'){
      room.tutorial.index=2;
      room.nextAt=1100;
      tick(room,1100);
    }else{
      room.stage='attack';
      room.attackDeadline=null;
      assert.ok(act(room,b,{type:'attack',attack:'memory'},1100).ok);
    }
    const p=room.pending;
    a.items.buffering=1;
    const input = {type:'defend',id:p.id,value:p.sequence[0]};
    for(const [at,count] of [[1100,0],[p.showStart,0],[p.showUntil-1,0],[p.showUntil,3],[p.showUntil+1000,2],[p.showUntil+2000,1],[p.inputAt-1,1]]) {
      const m=view(room,a,at).mini;
      assert.equal(m.seconds,p.duration);
      assert.equal(m.countdown,count);
      if (count) assert.equal(m.flash,null);
      assert.ok(act(room,a,input,at).error);
      assert.ok(act(room,a,{type:'buffering',id:p.id},at).error);
      assert.equal(a.items.buffering,1);
    }
    assert.equal(view(room,a,p.inputAt).mini.countdown,0);
    assert.ok(act(room,a,input,p.inputAt).ok);
    assert.equal(p.progress,1);
    assert.equal(view(room,a,p.inputAt+500).mini.seconds,p.duration===null?null:p.duration-.5);
    if(p.duration!==null){
      assert.equal(p.deadline,p.inputAt+p.duration*1000);
      assert.ok(act(room,a,{type:'buffering',id:p.id},p.inputAt+600).ok);
      assert.equal(view(room,a,p.inputAt+1700).mini.seconds,p.duration-.6);
      tick(room,p.deadline);
      assert.equal(room.result.success,false);
    }
  }
});
