import { randomInt } from 'node:crypto';
import { QUIZZES } from '../shared/quiz-bank.js';

export function maze(size) {
  const cells = Array(size * size).fill(15), seen = new Set([0]), stack = [0];
  const directions = [[0,-1,1,4],[1,0,2,8],[0,1,4,1],[-1,0,8,2]];
  while (stack.length) {
    const at = stack.at(-1), x = at % size, y = Math.floor(at / size);
    const choices = directions.filter(([dx,dy]) => x+dx>=0 && x+dx<size && y+dy>=0 && y+dy<size && !seen.has(at+dx+dy*size));
    if (!choices.length) { stack.pop(); continue; }
    const [dx,dy,wall,opposite] = choices[randomInt(choices.length)], to=at+dx+dy*size;
    cells[at] &= ~wall; cells[to] &= ~opposite; seen.add(to); stack.push(to);
  }
  return { size, cells, position: 0, exit: size*size-1 };
}
export function moveMaze(board, key) {
  const moves = { ArrowUp: [-board.size,1], ArrowRight: [1,2], ArrowDown: [board.size,4], ArrowLeft: [-1,8] };
  const move = moves[key];
  if (move && !(board.cells[board.position] & move[1])) board.position += move[0];
}
export function quiz(level=0, player={quizSeen:[]}) {
  if(!player.quizSeen)player.quizSeen=[];
  let available=QUIZZES.filter(q=>!player.quizSeen.includes(q.id));
  if(!available.length){player.quizSeen=[];available=QUIZZES;}
  const tier=Math.min(2,Math.floor(level/3));
  const distance=Math.min(...available.map(q=>Math.abs(q.tier-tier)));
  const pool=available.filter(q=>Math.abs(q.tier-tier)===distance);
  const q = pool[randomInt(pool.length)];player.quizSeen.push(q.id);
  const options = q.options.map((text,i)=>({text,correct:i===q.answer}));
  for(let i=options.length-1;i>0;i--){const j=randomInt(i+1);[options[i],options[j]]=[options[j],options[i]];}
  return { quizId:q.id, quizTier:q.tier, question:q.question, options:options.map(o=>o.text), answer:options.findIndex(o=>o.correct) };
}
