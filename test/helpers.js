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
export function chartInputs(p) {
  // A later tap on the other lane may arrive before a hold finishes.
  // Play in event order until the server confirms the target.
  return p.notes.flatMap(({at,lane,duration})=>[
    {at,lane,value:'hit'}, {at:at+(duration||40),lane,value:'release'},
  ]).sort((a,b)=>a.at-b.at);
}
export function playChart(room,player) {
  const p=room.pending;
  for(const input of chartInputs(p)){
    if(room.stage!=='defense')break;
    const at=p.startedAt+input.at+(p.offsetMs||0);
    assert.ok(act(room,player,{type:'defend',id:p.id,...input,at},at+60).ok);
  }
}
export function solve(room,player,now=1200) {
  const p=room.pending;
  const submit=(value,time=now)=>assert.equal(act(room,player,{type:'defend',id:p.id,value},time).ok,true);
  if(p.attack==='ransom')for(const letter of p.sequence)submit(letter);
  else if(p.attack==='replay')for(const key of mazePath(p.maze))submit(key);
  else if(p.attack==='memory')for(const cell of p.sequence)submit(cell,p.inputAt+10);
  else if(p.attack==='rhythm')playChart(room,player);
  else submit(p.attack==='intercept'?(p.answer+1)%p.options.length:p.answer);
}
export function fail(room,player,now=1200) {
  const p=room.pending;
  if(p.attack==='replay'){p.deadline=now;tick(room,now);return {ok:true};}
  if(p.attack==='rhythm'){tick(room,p.startedAt+p.notes[p.rhythm.maxErrors].at+1000);return {ok:true};}
  let value=p.attack==='ransom'?'!':p.attack==='memory'?-1:p.attack==='spoof'?p.options.find(v=>v!==p.answer):p.attack==='intercept'?p.answer:(p.answer+1)%p.options.length;
  return act(room,player,{type:'defend',id:p.id,value},p.attack==='memory'?p.inputAt+10:now);
}
