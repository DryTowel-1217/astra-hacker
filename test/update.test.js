import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer,startGame,act,tick,view,availableAttacks } from '../server/game.js';
import { rhythmConfig,rhythmGrade,rhythmElapsed } from '../shared/rhythm.js';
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
  assert.ok(act(room,b,{type:'defend',id:p.id,value:'hit'},4000).error);
});
test('리듬은 2초 준비, 엇박, 무제한 시간, 레벨별 BPM/실패 한계를 사용한다',()=>{
  const lo=rhythmConfig(0),hi=rhythmConfig(8);assert.equal(lo.prepareMs,2000);assert.equal(lo.maxErrors,6);assert.equal(hi.maxErrors,1);assert.ok(hi.bpm>lo.bpm);
  const {room,a,b}=setup();act(room,a,{type:'attack',attack:'rhythm'},1100);const p=room.pending;assert.equal(p.deadline,Infinity);
  assert.equal(lo.bpm,158);
  assert.ok(new Set(p.beats.slice(1).map((b,i)=>Math.round(b-p.beats[i]))).size>=3);
  for(let level=0;level<=8;level++) {
    const game=setup();game.room.round=2*level+1;
    act(game.room,game.a,{type:'attack',attack:'rhythm'},1100);
    const m=game.room.pending;
    assert.equal(m.rhythm.target,12+2*level);
    for(const beat of m.beats.slice(0,m.rhythm.target)) {
      const at=m.startedAt+beat;
      assert.ok(act(game.room,game.b,{type:'defend',id:m.id,value:'hit',at},at+60).ok);
    }
    assert.equal(game.room.result.success,true);
  }
  assert.ok(act(room,b,{type:'defend',id:p.id,value:'hit'},1500).error);assert.equal(p.errors,0);
});
test('리듬 판정은 다섯 단계이며 BAD/OUT만 실패 게이지에 누적한다',()=>{
  for(const [offset,grade] of [[0,'PERFECT'],[50,'PERFECT'],[51,'GOOD'],[100,'GOOD'],[101,'SOSO'],[135,'SOSO'],[136,'BAD'],[165,'BAD'],[166,'OUT']]){
    assert.equal(rhythmGrade(offset),grade);
    assert.equal(rhythmGrade(-offset),grade);
  }
  const {room,a,b}=setup();act(room,a,{type:'attack',attack:'rhythm'},1100);const p=room.pending;
  let now=p.startedAt+p.beats[0]-60;act(room,b,{type:'defend',id:p.id,value:'hit',at:now},now+100);assert.equal(p.hits,1);assert.equal(p.judgement.grade,'GOOD');assert.equal(p.judgement.timing,'FAST');
  now=p.startedAt+p.beats[1]+145;act(room,b,{type:'defend',id:p.id,value:'hit'},now);assert.equal(p.errors,1);assert.equal(p.hits,1);assert.equal(room.stage,'defense');assert.equal(p.judgement.timing,'SLOW');
  assert.ok(act(room,b,{type:'defend',id:p.id,value:'hit',at:now-500},now).error);
});
test('싱크는 수신 유예와 별개로 타격, 자동 미스, 시작 판정에 일관되게 적용된다',()=>{
  for(const offset of [-150,0,150]){
    const {room,a,b}=setup();b.offsetMs=offset;
    act(room,a,{type:'attack',attack:'rhythm'},1100);
    const p=room.pending;
    const at=p.startedAt+p.beats[0]+offset;
    const press=time=>act(room,b,{type:'defend',id:p.id,value:'hit',at:time},time+220);
    assert.ok(press(at-200).error);
    assert.equal(p.errors,0);
    assert.ok(press(at).ok);assert.equal(p.judgement.grade,'PERFECT');
    const miss=p.startedAt+p.beats[1]+offset+165+250;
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
