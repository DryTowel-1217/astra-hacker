import assert from 'node:assert/strict';
import { act, tick } from '../server/game.js';
export function mazePath(board) {
  const visit=(at,seen)=>{
    if(at===board.exit)return [];
    seen.add(at);
    for(const [key,delta,wall] of [['ArrowUp',-board.size,1],['ArrowRight',1,2],['ArrowDown',board.size,4],['ArrowLeft',-1,8]]){
      if(!(board.cells[at]&wall)&&!seen.has(at+delta)){const route=visit(at+delta,seen);if(route)return [key,...route];}
    }
    return null;
  };
  return visit(board.position,new Set());
}
export function solve(room,player,now=1200) {
  const p=room.pending;
  const submit=(value,time=now)=>assert.equal(act(room,player,{type:'defend',id:p.id,value},time).ok,true);
  if(p.attack==='ransom')for(const letter of p.sequence)submit(letter);
  else if(p.attack==='replay')for(const key of mazePath(p.maze))submit(key);
  else if(p.attack==='memory')for(const cell of p.sequence)submit(cell,p.showUntil+10);
  else if(p.attack==='rhythm')for(const beat of p.beats.slice(0,p.rhythm.target))submit('hit',p.startedAt+beat);
  else submit(p.attack==='intercept'?(p.answer+1)%p.options.length:p.answer);
}
export function fail(room,player,now=1200) {
  const p=room.pending;
  if(p.attack==='replay'){p.deadline=now;tick(room,now);return {ok:true};}
  if(p.attack==='rhythm'){tick(room,p.startedAt+p.beats[p.rhythm.maxErrors]+1000);return {ok:true};}
  let value=p.attack==='ransom'?'!':p.attack==='memory'?-1:p.attack==='spoof'?p.options.find(v=>v!==p.answer):p.attack==='intercept'?p.answer:(p.answer+1)%p.options.length;
  return act(room,player,{type:'defend',id:p.id,value},p.attack==='memory'?p.showUntil+10:now);
}
