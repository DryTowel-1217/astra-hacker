import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makePlayer,startGame,act,view,tick,availableAttacks,levelOf } from '../server/game.js';
import { createLeaderboard,validName } from '../server/leaderboard.js';
import { solve,mazePath } from './helpers.js';
function setup(difficulty='challenge',mode='single') {
  const a=makePlayer('a','A'),b=makePlayer(mode==='single'?'bot':'b','B');a.secret='1234';b.secret='5678';
  const room={mode,difficulty,players:[a,b]};startGame(room,1000);room.stage='attack';room.turn=1;room.attackDeadline=null;
  return {room,a,b};
}
function launch(room,b,id){assert.equal(act(room,b,{type:'attack',attack:id},1100).ok,true);}
test('싱글의 모든 난이도는 찍기를 제외하고 멀티는 유지한다',()=>{
  for(const d of ['easy','normal','hard','challenge','tutorial']){const {room,a,b}=setup(d);assert.equal(availableAttacks(room,b).includes('intercept'),false);assert.equal(availableAttacks(room,a).includes('intercept'),false);}
  const {room,b}=setup('normal','multi');assert.ok(availableAttacks(room,b).includes('intercept'));
});
test('기억력은 3×3·3개로 시작, 판 고정, 표시 중 입력 차단',()=>{
  for(const [round,size,count] of [[1,3,3],[9,3,7],[17,3,11]]){
    const {room,a,b}=setup();room.round=round;launch(room,b,'memory');
    assert.equal(room.pending.size,size);assert.equal(room.pending.sequence.length,count);
    assert.ok(act(room,a,{type:'defend',id:room.pending.id,value:room.pending.sequence[0]},1200).error);
    assert.equal(view(room,a,1200).mini.sequence,undefined);assert.equal(view(room,b,1200).mini.flash,undefined);
    const after=view(room,a,room.pending.showUntil+1).mini;assert.equal(after.flash,null);assert.equal(after.showing,false);
    solve(room,a);assert.equal(room.result.success,true);
  }
});
test('리듬은 서버 수신 시각으로 판정하고 놓친 패킷은 자동 실패한다',()=>{
  const {room,a,b}=setup();launch(room,b,'rhythm');solve(room,a);assert.equal(room.result.success,true);
  const other=setup('hard');launch(other.room,other.b,'rhythm');tick(other.room,other.room.pending.startedAt+other.room.pending.notes[other.room.pending.rhythm.maxErrors].at+1000);assert.equal(other.room.result.success,false);
});
test('멀티에서 퀴즈는 선택 불가, DDoS 두 개는 불빛만 두 개 늘린다',()=>{
  const {room,a,b}=setup('normal','multi');room.round=9;
  assert.ok(act(room,b,{type:'attack',attack:'quiz'},1100).error);
  b.items.ddos=2;
  for(let i=0;i<2;i++)assert.ok(act(room,b,{type:'ddos'},1100).ok);
  launch(room,b,'memory');
  assert.equal(room.pending.size,3);assert.equal(room.pending.sequence.length,9);
  solve(room,a);assert.equal(a.incomingBoost,0);
});
test('미로는 항상 출구에 도달 가능하고 벽 통과를 차단한다',()=>{
  for(let n=0;n<30;n++){const {room,a,b}=setup();launch(room,b,'replay');const p=room.pending;assert.ok(mazePath(p.maze).length>0);act(room,a,{type:'defend',id:p.id,value:'ArrowUp'},1200);assert.equal(p.maze.position,0);solve(room,a);assert.equal(room.result.success,true);}
});
test('알파벳은 서버가 매 클릭 순서를 검증한다',()=>{
  const {room,a,b}=setup();launch(room,b,'ransom');const p=room.pending;
  act(room,a,{type:'defend',id:p.id,value:'A'},1200);assert.equal(p.progress,1);
  act(room,a,{type:'defend',id:p.id,value:'C'},1201);assert.equal(room.result.success,false);
});
test('난이도는 2턴마다 오르고 행동 시간은 7.5초다',()=>{
  const {room}=setup('hard');room.round=1;assert.equal(levelOf(room),0);room.round=2;assert.equal(levelOf(room),0);room.round=3;assert.equal(levelOf(room),1);startGame(room,1000);assert.equal(room.attackDeadline,8500);
});
test('같은 아이디의 최고 기록만 저장하고 재시작 후 복원한다',()=>{
  const folder=mkdtempSync(join(tmpdir(),'astra-ranking-'));
  try{
    const file=join(folder,'scores.json'), store=createLeaderboard(file);
    store.record('학번_김일맥',8);store.record('학번_김일맥',3);store.record('다른플레이어',9);store.record('__proto__',2);
    assert.equal(store.best('학번_김일맥'),8);assert.equal(store.list()[0].score,9);
    const reloaded=createLeaderboard(file);assert.equal(reloaded.best('학번_김일맥'),8);reloaded.record('학번_김일맥',12);assert.equal(reloaded.list()[0].name,'학번_김일맥');assert.equal(reloaded.best('__proto__'),2);
    assert.equal(store.best('학번_김일맥'),12);assert.deepEqual(store.list(),reloaded.list());
    assert.equal(validName('a'),false);assert.equal(validName('학번_김일맥'),true);
  }finally{rmSync(folder,{recursive:true,force:true});}
});
