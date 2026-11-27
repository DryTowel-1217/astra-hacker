import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlayer,startGame,act,tick,view } from '../server/game.js';
import { solve } from './helpers.js';
function setup(difficulty){
  const a=makePlayer('a','A'),b=makePlayer('bot','AI');a.secret='1111';b.secret='2345';
  const room={mode:'single',difficulty,players:[a,b]};startGame(room,1000);return {room,a,b};
}
test('싱글 힌트는 누적 방어 3/4/6회마다 열리고 정답을 맞히면 즉시 승리',()=>{
  for(const [difficulty,every] of [['easy',3],['normal',4],['hard',6]]){
    const {room,a,b}=setup(difficulty);
    for(let i=1;i<=every*4;i++){
      const now=room.nextAt+10;
      act(room,a,{type:'attack',attack:'skip'},now);
      b.usedAt={};assert.equal(act(room,b,{type:'attack',attack:'ransom'},room.nextAt).ok,true);
      solve(room,a,room.pending.deadline-1);
      assert.equal(view(room,a).me.hint,b.secret.slice(0,Math.floor(i/every)));
      assert.equal(view(room,a).me.secret,null);assert.equal(a.lives,a.maxLives);
      tick(room,room.nextAt);
    }
    const result=act(room,a,{type:'attack',attack:'brute',guess:view(room,a).me.hint},room.nextAt+1);
    assert.equal(result.ok,true);assert.equal(room.phase,'finished');assert.equal(view(room,a).winner,'me');
  }
});
test('싱글 상자와 비밀번호 오답은 차례를 소비하고 브루스 포스는 연속 재사용 가능',()=>{
  const {room,a,b}=setup('normal');
  assert.equal(act(room,a,{type:'attack',attack:'box'},1100).ok,true);assert.equal(room.result.kind,'box');tick(room,room.nextAt);
  assert.equal(room.turn,1);b.usedAt={};act(room,b,{type:'attack',attack:'ransom'},room.nextAt);solve(room,a,room.pending.deadline-1);tick(room,room.nextAt);
  assert.equal(act(room,a,{type:'attack',attack:'brute',guess:'9999'},room.nextAt+1).ok,true);assert.equal(room.turn,1);assert.equal(room.phase,'playing');
  b.usedAt={};act(room,b,{type:'attack',attack:'ransom'},room.nextAt);solve(room,a,room.pending.deadline-1);tick(room,room.nextAt);
  assert.equal(act(room,a,{type:'attack',attack:'brute',guess:b.secret},room.nextAt+1).ok,true);assert.equal(room.phase,'finished');
});
