import { existsSync } from 'node:fs';
import { tracksForLevel, TRACKS } from '../shared/tracks.js';
import { adminPassword, addAdminRoutes } from './admin.js';
import { dirname, join } from 'node:path';
import express from 'express';
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { DIFFICULTIES, TUTORIAL_DEFENSES, validPassword } from '../shared/rules.js';
import { createLeaderboard, validName } from './leaderboard.js';
import { createRhythmSettings } from './rhythm-settings.js';
import { validOffset } from '../shared/rhythm.js';
import { act, makePlayer, newPassword, startGame, tick, view } from './game.js';

const app = express(), http = createServer(app), io = new Server(http);
const rooms = new Map();
const rankingFile=process.env.LEADERBOARD_FILE || fileURLToPath(new URL('../data/leaderboard.json', import.meta.url));
const leaderboard=createLeaderboard(rankingFile);
const rhythmSettings=createRhythmSettings(join(dirname(rankingFile),'rhythm-settings.json'));
app.use(express.json({limit:'8kb'}));
addAdminRoutes(app,leaderboard,adminPassword(join(dirname(rankingFile),'admin-password.txt')),()=>io.emit('leaderboardChanged'));
function publish(room) {
  if (room.phase === 'finished' && room.difficulty === 'challenge' && !room.recorded) {
    leaderboard.record(room.rankingName, room.players[0].clears); room.recorded = true;io.emit('leaderboardChanged');
  }
  for (const player of room.players) if (player.id !== 'bot') io.to(player.id).emit('room', view(room, player));
}
function launch(room) {
  startGame(room);
  room.timer = setInterval(() => {
    tick(room);
    if (room.phase === 'finished') clearInterval(room.timer);
    publish(room);
  }, 150);
}
function leave(socket) {
  const room = rooms.get(socket.data.roomCode);
  if (!room) return;
  clearInterval(room.timer); rooms.delete(room.code);
  for (const player of room.players) {
    if (player.id === socket.id || player.id === 'bot') continue;
    const peer = io.sockets.sockets.get(player.id);
    if (peer) { peer.data.roomCode = null; peer.emit('roomClosed', '상대가 나가서 방이 종료되었습니다.'); }
  }
  socket.data.roomCode = null;
}
io.on('connection', (socket) => {
  function handle(event, callback) {
    socket.on(event, (input, reply) => {
      if (typeof reply !== 'function') return;
      const data = input && typeof input === 'object' ? input : {};
      callback(data, reply);
    });
  }
  handle('login', (data, reply) => {
    if (!validName(data.name)) return reply({error:'아이디를 2~30자로 입력해 주세요.'});
    socket.data.playerName = data.name.trim();
    reply({ok:true,name:socket.data.playerName,best:leaderboard.best(socket.data.playerName),offsetMs:rhythmSettings.get(socket.data.playerName)});
  });
  handle('setRhythmOffset', ({offsetMs}, reply) => {
    const room=rooms.get(socket.data.roomCode);
    const name=socket.data.playerName;
    if (!name || room?.rankingName !== name || room?.practice?.game !== 'rhythm' || !validOffset(offsetMs)) {
      return reply({error:'로그인 후 라이트 모드의 리듬 캐치에서 싱크를 조절하세요.'});
    }
    try {
      rhythmSettings.set(name,offsetMs);
    } catch {
      return reply({error:'싱크를 저장하지 못했어요. 다시 시도해 주세요.'});
    }
    room.players[0].offsetMs=offsetMs;
    if (room.pending?.attack==='rhythm') room.pending.offsetMs=offsetMs;
    publish(room);
    reply({ok:true});
  });
  handle('logout', (_data, reply) => { leave(socket); socket.data.playerName = null; reply({ok:true}); });
  handle('syncClock',(_data,reply)=>reply({now:Date.now()}));
  handle('createRoom', (data, reply) => {
    const mode = data.mode === 'single' ? 'single' : 'multi';
    const difficulty = mode === 'single' && Object.hasOwn(DIFFICULTIES, data.difficulty) ? data.difficulty : mode === 'multi' ? 'normal' : 'easy';
    if (difficulty === 'challenge' && !socket.data.playerName) return reply({error:'챌린지 기록을 남기려면 먼저 로그인해 주세요.'});
    if (mode==='multi' && !validPassword(data.secret)) return reply({ error: '숫자 4자리 비밀번호를 설정해 주세요.' });
    if (difficulty === 'light' && (!TUTORIAL_DEFENSES.includes(data.game) ||
        !Number.isInteger(data.level) || data.level < 1 || data.level > 9 ||
        (data.game === 'rhythm' && data.trackId !== undefined && !tracksForLevel(data.level).some(t => t.id === data.trackId)))) {
      return reply({ error: '연습할 미니게임과 레벨을 선택해 주세요.' });
    }
    leave(socket);
    let code; do { code = String(randomInt(10000, 100000)); } while (rooms.has(code));
    const player = makePlayer(socket.id, 'Player 1');
    player.offsetMs = rhythmSettings.get(socket.data.playerName);
    player.secret = mode === 'multi' ? data.secret : null; player.ready = true;
    const room = { code, host: socket.id, mode, difficulty, phase: 'lobby', players: [player], winner: null };
    room.rankingName = socket.data.playerName;
    if (mode === 'single') {
      if (difficulty === 'light') {
        room.practice = { game: data.game, level: data.level };
        if (data.game === 'rhythm') room.practice.trackId = data.trackId ?? tracksForLevel(data.level)[0].id;
      }
      player.items.firewall = DIFFICULTIES[difficulty].firewalls;
      const bot = makePlayer('bot', 'AI'); bot.secret = newPassword(); bot.ready = true; bot.tutorialDone = true;
      room.players.push(bot);
    }
    rooms.set(code, room); socket.data.roomCode = code;
    if (difficulty === 'light' || difficulty === 'tutorial') {
      player.tutorialDone = true;
      launch(room);
    }
    publish(room); reply({ ok: true });
  });
  handle('joinRoom', (data, reply) => {
    const room = rooms.get(typeof data.code === 'string' ? data.code.trim() : '');
    if (!room) return reply({ error: '방 코드를 확인해 주세요.' });
    if (room.mode !== 'multi' || room.phase !== 'lobby' || room.players.length >= 2) return reply({ error: '이미 입장이 완료되었거나 시작한 방입니다.' });
    leave(socket);
    const player=makePlayer(socket.id, 'Player 2');
    player.offsetMs=rhythmSettings.get(socket.data.playerName);
    room.players.push(player);
    socket.data.roomCode = room.code; publish(room); reply({ ok: true });
  });
  handle('setSecret', (data, reply) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.mode !== 'multi' || room.phase !== 'lobby') return reply({ error: '대기실에서만 설정할 수 있습니다.' });
    if (!validPassword(data.secret)) return reply({ error: '숫자 4자리를 입력해 주세요.' });
    const player = room.players.find((p) => p.id === socket.id);
    player.secret = data.secret; player.ready = true; publish(room); reply({ ok: true });
  });
  handle('setReady', (_data, reply) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== 'lobby') return reply({ error: '대기실에서만 준비할 수 있습니다.' });
    const player = room.players.find((p) => p.id === socket.id);
    if (!player.secret) return reply({ error: '비밀번호를 먼저 설정해 주세요.' });
    player.ready = !player.ready; publish(room); reply({ ok: true });
  });
  handle('tutorialComplete', (_data, reply) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== 'lobby') return reply({ error: '게임 시작 전에 튜토리얼을 완료해 주세요.' });
    const player = room.players.find((p) => p.id === socket.id);
    if (room.mode === 'multi' && !player.secret) return reply({ error: '비밀번호를 먼저 설정해 주세요.' });
    player.tutorialDone = true;
    if (room.mode === 'single') launch(room);
    publish(room); reply({ ok: true });
  });
  handle('startGame', (_data, reply) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.host !== socket.id || room.phase !== 'lobby') return reply({ error: '방장만 게임을 시작할 수 있습니다.' });
    if (room.players.length !== 2 || !room.players.every((p) => p.ready && p.secret && p.tutorialDone)) return reply({ error: '두 플레이어 모두 튜토리얼과 준비를 완료해 주세요.' });
    launch(room); publish(room); reply({ ok: true });
  });
  handle('action', (data, reply) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room) return reply({ error: '진행 중인 방이 없습니다.' });
    const player = room.players.find((p) => p.id === socket.id);
    const result = act(room, player, data);
    if (!result.error) { if (room.phase === 'finished') clearInterval(room.timer); publish(room); }
    reply(result);
  });
  socket.on('leaveRoom', () => leave(socket)); socket.on('disconnect', () => leave(socket));
});
// Prefer a clip cut to the first note. Uncut files have an explicit suffix
// so their duration never has to be guessed. No third-party video requests.
const audioDir = fileURLToPath(new URL(process.argv.includes('--production') ? '../dist/tracks/' : '../public/tracks/',import.meta.url));
app.get('/api/rhythm/audio/:id',(req,res)=>{
  const track = TRACKS.find(t=>String(t.id)===req.params.id);
  if(!track) return res.sendStatus(404);
  const clip = join(audioDir,'track-'+track.id+'.mp3');
  if(existsSync(clip)) return res.sendFile(clip);
  const full = join(audioDir,'track-'+track.id+'-full.mp3');
  if(existsSync(full)) return res.set('X-Cue-Ms',String(track.cueMs)).sendFile(full);
  res.status(204).end();
});
app.get('/api/health', (_req, res) => res.json({ ok: true, game: 'Astra Hacker' }));
app.get('/api/leaderboard', (_req,res)=>res.set('Cache-Control','no-store').json(leaderboard.list()));
app.get('/leaderboard', (_req,res)=>res.redirect('/?leaderboard=1'));
app.get('/leaderboard-admin', (_req,res)=>res.redirect('/?admin=1'));
if (process.argv.includes('--production')) app.use(express.static(fileURLToPath(new URL('../dist', import.meta.url))));
else {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server: http },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/backups/**'] },
    watch: { ignored: ['**/data/**'] },
  }, appType: 'spa' });
  app.use(vite.middlewares);
}
const port = Number(process.env.PORT || 3000);
http.listen(port, '0.0.0.0', () => {
  console.log(`Local: http://localhost:${port}`);
  for (const entries of Object.values(networkInterfaces())) for (const entry of entries || []) if (entry.family === 'IPv4' && !entry.internal) console.log(`Network: http://${entry.address}:${port}`);
});
