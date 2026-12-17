import { randomInt } from 'node:crypto';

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
