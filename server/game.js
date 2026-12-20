import { initRhythm, hitRhythm, advanceRhythm, rhythmOutcome } from './rhythm.js';
import { rhythmElapsed, judgementTime, RHYTHM_NETWORK_GRACE, RHYTHM_WINDOWS } from '../shared/rhythm.js';
import { maze, moveMaze } from './minigames.js';
import { randomInt, randomBytes } from 'node:crypto';
import { ATTACKS, DIFFICULTIES, validPassword, interceptOptions, ARROWS, ITEM_NAMES, ITEM_ODDS, SINGLE_ITEM_ODDS, TUTORIAL_DEFENSES } from '../shared/rules.js';

export const pick = (list) => list[randomInt(list.length)];
export const newPassword = () => String(randomInt(10000)).padStart(4, '0');
export const newIp = () => String(randomInt(100, 1000));
export function rollItem(source, roll = randomInt(100), mode = 'multi', difficulty) {
  if (mode === 'single' && ['challenge', 'tutorial', 'light'].includes(difficulty)) return 'none';
  for (const [item, odds] of mode === 'single' ? SINGLE_ITEM_ODDS : ITEM_ODDS[source]) { if (roll < odds) return item; roll -= odds; }
  throw new Error('Invalid reward roll');
}
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) { const j = randomInt(i + 1); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
export const makePlayer = (id, name) => ({ id, name, secret: null, ip: newIp(), ready: false, tutorialDone: false, attackCount: 0, usedAt: {}, spoofBlockedIp: null, hintCount: 0, defenses: 0, clears: 0, lives: 3, items: { vpn: 0, firewall: 0, ddos: 0, buffering: 0 }, incomingBoost: 0, logs: [] });
function log(player, text) {
  player.logs.unshift({ id: (player.logId = (player.logId || 0) + 1), text });
  player.logs = player.logs.slice(0, 30);
}
function hint(room, player, reason) {
  if (player.hintCount >= 4) { log(player, `${reason} · 이미 비밀번호 4자리를 모두 확보했습니다.`); return; }
  player.hintCount++;
  log(player, `${reason} · 상대 비밀번호 ${player.hintCount}번째 자리 확보!`);
}
export const levelOf = (room) => Math.floor((room.round - 1) / 2);
export const cooldown = (player, id) => id === 'brute' || player.usedAt[id] === undefined ? 0 : Math.max(0, 3 - (player.attackCount - player.usedAt[id]));
export function availableAttacks(room, player) {
  if (room.mode === 'single' && player.id !== 'bot') {
    if (room.difficulty === 'challenge' || room.difficulty === 'light') return [];
    if (room.difficulty === 'tutorial' && room.tutorial?.seen.length !== TUTORIAL_DEFENSES.length) return [];
    return ['brute'];
  }
  const peer = room.players.find((p) => p !== player);
  return Object.keys(ATTACKS).filter((id) => {
    if (id === 'brute') return room.difficulty !== 'challenge';
    if (id === 'intercept' && room.mode === 'single') return false;
    if (id === 'spoof' && room.mode === 'single' && player.id === 'bot' && room.round <= 3) return false;
    return !cooldown(player, id) && !(id === 'spoof' && player.spoofBlockedIp === peer.ip);
  });
}
function defenseSeconds(room, attack) {
  if (room.difficulty === 'tutorial') return null;
  const standard = ATTACKS[attack].seconds;
  const seconds = room.difficulty === 'easy' ? Math.max(standard, attack === 'ransom' ? 15 : 10) : room.difficulty === 'normal' ? Math.max(standard, attack === 'ransom' ? 10 : 7) : standard;
  return seconds * 0.75;
}
function hasNoTimer(room) { return room.mode === 'single' && room.difficulty === 'tutorial'; }
const baseLevel = (room) => room.practice ? room.practice.level - 1 : hasNoTimer(room) ? 0 : Math.min(8, levelOf(room));
const defenseLevel = (room, player) => baseLevel(room) + player.incomingBoost;
function useVpn(room, player) {
  const peer = room.players.find((p) => p !== player);
  player.items.vpn--;
  const previous = player.ip;
  do { player.ip = newIp(); } while (player.ip === previous || player.ip === peer.ip);
  log(player, `VPN 사용 · 내 IP가 ${player.ip}로 변경됐습니다.`);
  log(peer, '상대가 VPN으로 IP를 변경했습니다.');
}
function grantItem(room, player, item, source) {
  if (item !== 'none') player.items[item]++;
  log(player, `${source} · ${ITEM_NAMES[item]}${item === 'none' ? '' : ' 1개 획득'}`);
}
function endGame(room, winner, now) { room.phase = 'finished'; room.winner = winner; room.endedAt = now; }
export function startGame(room, now = Date.now()) {
  room.phase = 'playing'; room.round = 1; room.halfTurns = 0; room.pending = null;
  room.startedAt = now; room.endedAt = null;
  if(room.mode==='single'){const p=room.players[0];p.maxLives=DIFFICULTIES[room.difficulty].lives || 3;p.lives=p.maxLives;}
  if (hasNoTimer(room)) room.tutorial = { seen: [], index: 0 };
  const autoStart = ['tutorial', 'challenge', 'light'].includes(room.difficulty);
  room.turn = autoStart ? 1 : room.mode === 'single' ? 0 : randomInt(2);
  room.stage = autoStart ? 'preparing' : 'attack';
  room.nextAt = now + (room.practice?.game === 'spoof' ? 3000 : 1000);
  room.attackDeadline = room.stage === 'attack' && !hasNoTimer(room) ? now + 7500 : null;
  for (const player of room.players) log(player, `${room.players[room.turn].name} 선공 · Astra Hacker 시작`);
}
function next(room, now) {
  if (room.mode === 'multi') room.players[1 - room.turn].incomingBoost = 0;
  room.pending = null; room.result = null;
  if (room.mode === 'single' && room.difficulty === 'challenge') {
    room.round++; room.stage = 'preparing'; room.nextAt = now + 1200; return;
  }
  if (hasNoTimer(room)) {
    const ready = room.tutorial.seen.length === TUTORIAL_DEFENSES.length;
    room.turn = ready ? 0 : 1;
    room.stage = ready ? 'attack' : 'preparing';
    room.round = room.tutorial.seen.length + 1;
    room.nextAt = now + (TUTORIAL_DEFENSES[room.tutorial.index] === 'spoof' ? 3000 : 900);
    return;
  }
  room.halfTurns++;
  const previous = room.round;
  room.round = Math.floor(room.halfTurns / 2) + 1;
  room.turn = 1 - room.turn; room.stage = 'attack';
  room.nextAt = now + 1300;
  room.attackDeadline = hasNoTimer(room) ? null : now + 7500;
  if (room.round !== previous && levelOf(room) !== Math.floor((previous - 1) / 2)) {
    for (const p of room.players) log(p, `난이도 상승 · Lv.${levelOf(room) + 1}`);
  }
}
function finishDefense(room, success, now) {
  const pending = room.pending;
  const attacker = room.players[room.turn];
  const defender = room.players[1 - room.turn];
  defender.defenses++;
  let saved = false;
  if (success) {
    defender.clears++;
    if (pending.attack === 'spoof') attacker.spoofBlockedIp = defender.ip;
    if (pending.attack === 'phishing' && pending.reward !== 'none') grantItem(room, defender, pending.reward, '피싱 방어 보상');
  } else if (defender.items.firewall > 0) {
    defender.items.firewall--; saved = true;
    log(defender, '방화벽 자동 사용 · 방어 실패를 1회 만회했습니다.');
  }
  const challenge = room.mode === 'single' && room.difficulty === 'challenge';
  if (!success && !saved && !room.practice) {
    if (room.mode === 'single' && !hasNoTimer(room)) defender.lives--;
    else if (!hasNoTimer(room)) hint(room, attacker, '상대 방어 실패');
  }
  if (hasNoTimer(room) && defender.id !== 'bot') {
    if (!room.tutorial.seen.includes(pending.attack)) room.tutorial.seen.push(pending.attack);
    if (room.tutorial.seen.length === TUTORIAL_DEFENSES.length) {
      defender.hintCount = 4;
      log(defender, '모든 미니게임 체험 완료 · 비밀번호 힌트 전체 공개! 내 공격 차례에 정답을 입력하세요.');
    }
  }
  if(room.mode==='single'&&!hasNoTimer(room)&&!challenge&&!room.practice&&defender.id!=='bot'&&defender.defenses%DIFFICULTIES[room.difficulty].every===0)hint(room,defender,`방어 ${defender.defenses}회 달성`);

  const title = success ? '방어 성공' : saved ? '방화벽으로 보호됨' : '방어 실패';
  if (room.mode === 'multi') defender.incomingBoost = 0;
  log(defender, `${ATTACKS[pending.attack].name} · ${title}`);
  log(attacker, `${ATTACKS[pending.attack].name} · 상대 ${title}`);
  room.result = { kind: 'defense', attack: pending.attack, defender: defender.id, success, saved, title, ...(success && pending.attack === 'phishing' && !room.practice && !hasNoTimer(room) ? { reward: pending.reward } : {}) };
  room.stage = 'result'; room.nextAt = room.practice ? Infinity : now + 1900;
  if (room.practice) room.pending = null;
  if (room.mode === 'single' && !hasNoTimer(room) && defender.id !== 'bot' && defender.lives <= 0) endGame(room, null, now);
}
function makePending(room, attack, route, now) {
  const defender = room.players[1 - room.turn];
  const boost = defender.incomingBoost;
  const level = defenseLevel(room, defender);
  if (room.mode !== 'multi') defender.incomingBoost = 0;
  const id = randomBytes(8).toString('hex');
  const seconds = defenseSeconds(room, attack);
  const pending = { id, attack, level, baseLevel: baseLevel(room) + 1, boost, progress: 0, duration: seconds, deadline: seconds === null ? Infinity : now + seconds * 1000, botAt: now + 1700 };
  if (attack === 'spoof') {
    const realIp = room.players[room.turn].ip;
    const options = new Set([realIp]);
    while (options.size < 3 + level) options.add(newIp());
    pending.options = shuffle([...options]); pending.answer = realIp;
  }
  if (attack === 'ransom') { pending.sequence = Array.from({ length: 3 + level }, (_, i) => String.fromCharCode(65 + i)); pending.options = shuffle(pending.sequence); }
  if (attack === 'intercept') { pending.options = Array.from({ length: interceptOptions(level) }, (_, i) => i); pending.answer = route; }
  if (attack === 'phishing') {
    pending.reward = rollItem('phishing', randomInt(100), room.mode, room.difficulty);
    pending.reference = { title: '아이템 획득', item: ITEM_NAMES[pending.reward], stars: pick([2, 3, 4]), seal: '✦' };
    pending.answer = randomInt(2 + level);
    pending.options = Array.from({ length: 2 + level }, (_, i) => i === pending.answer ? { ...pending.reference } : ({ ...pending.reference, ...pick([{ title: '아이템 획득!' }, { item: `${pending.reference.item} +` }, { stars: pending.reference.stars + 1 }, { seal: '✧' }]) }));
  }
  if (attack === 'replay') pending.maze = maze(Math.min(9, 4 + Math.floor(level / 2)));
  if (attack === 'memory') {
    pending.size = 3;
    pending.sequence = Array.from({length: 3 + level}, () => randomInt(pending.size * pending.size));
    pending.showStart = now + 2000;
    pending.showUntil = pending.showStart + pending.sequence.length * 650;
    pending.inputAt = pending.showUntil + 3000;
    pending.deadline = seconds === null ? Infinity : pending.inputAt + seconds * 1000;
  }
  if (attack === 'rhythm') initRhythm(pending, now, defender.offsetMs, room.practice?.trackId);
  room.pending = pending; room.stage = 'defense';
}
export function act(room, player, input, now = Date.now()) {
  const data = input && typeof input === 'object' ? input : {};
  const { type } = data;
  if (room.phase !== 'playing') return { error: '진행 중인 게임이 아닙니다.' };
  const mine = room.players.indexOf(player);
  if (type === 'retry' && room.practice && mine === 0 && room.stage === 'result') {
    room.result = null;
    room.stage = 'preparing';
    room.round++;
    if (room.practice.game === 'spoof') {
      const bot = room.players[1], previous = bot.ip;
      do { bot.ip = newIp(); } while (bot.ip === previous);
    }
    room.nextAt = now + (room.practice.game === 'spoof' ? 3000 : 800);
    return { ok: true };
  }
  if (type === 'buffering') {
    const p=room.pending;
    if(room.stage!=='defense'||mine===room.turn||data.id!==p?.id)return {error:'내 미니게임 진행 중에 사용할 수 있어요.'};
    if(room.difficulty==='challenge'||player.items.buffering<1)return {error:'버퍼링 아이템이 없습니다.'};
    if(p.deadline!==Infinity&&now>=p.deadline){finishDefense(room,false,now);return {error:'이미 제한 시간이 끝났습니다.'};}
    if(p.deadline===Infinity&&p.attack!=='rhythm')return {error:'제한 시간이 없는 연습에서는 필요하지 않아요.'};
    if(now < p.inputAt) return {error:'카운트다운 후에 사용할 수 있어요.'};
    player.items.buffering--;
    const from=Math.max(now,p.freezeUntil||0);p.freezeUntil=from+3000;
    if(p.deadline!==Infinity)p.deadline+=3000;
    if(p.attack==='rhythm')p.pauses.push([from,p.freezeUntil]);
    return {ok:true};
  }
  if (type === 'vpn') {
    if (room.mode === 'single' && room.difficulty !== 'tutorial') return { error: '싱글 모드에서는 VPN을 사용하지 않습니다.' };
    if (player.items.vpn < 1) return { error: 'VPN 아이템이 없습니다.' };
    useVpn(room, player);
    return { ok: true };
  }
  if (type === 'ddos') {
    if (room.mode === 'single' && room.difficulty !== 'tutorial') return { error: '싱글 모드에서는 DDoS를 사용하지 않습니다.' };
    if (player.items.ddos < 1) return { error: 'DDoS 아이템이 없습니다.' };
    const target = room.mode === 'single' ? player : room.players[1 - mine];
    if (room.mode === 'multi' && (room.turn !== mine || room.stage !== 'attack')) return { error: '내 공격 선택 중에 DDoS를 사용할 수 있습니다.' };
    if (room.mode !== 'multi' && target.incomingBoost > 0) return { error: '이미 다음 공격에 DDoS가 적용되어 있습니다.' };
    player.items.ddos--; target.incomingBoost++;
    log(player, `DDoS 사용 · 방어 난이도 +${target.incomingBoost}`);
    log(target, `DDoS 감지 · 방어 난이도 +${target.incomingBoost}`);
    return { ok: true };
  }
  if (type === 'defend') {
    const pending = room.pending;
    if (room.stage !== 'defense' || mine === room.turn || data.id !== pending?.id) return { error: '현재 진행 중인 내 방어가 아닙니다.' };
    if (now >= pending.deadline) { finishDefense(room, false, now); return { ok: true }; }
    if (pending.attack === 'ransom') {
      if(data.value!==pending.sequence[pending.progress])finishDefense(room,false,now);
      else if(++pending.progress===pending.sequence.length)finishDefense(room,true,now);
    } else if (pending.attack === 'replay') {
      if (!ARROWS.includes(data.value)) return { error: '방향키를 입력해 주세요.' };
      moveMaze(pending.maze, data.value);
      if (pending.maze.position === pending.maze.exit) finishDefense(room, true, now);
    } else if (pending.attack === 'memory') {
      if (now < pending.inputAt) return { error: '카운트다운 후에 눌러 주세요.' };
      if (data.value !== pending.sequence[pending.progress]) finishDefense(room, false, now);
      else if (++pending.progress === pending.sequence.length) finishDefense(room, true, now);
    } else if (pending.attack === 'rhythm') {
      if(data.value!=='hit')return {error:'캐치 버튼을 사용하세요.'};
      const at=Number.isFinite(data.at)?data.at:now;
      if(at<now-RHYTHM_NETWORK_GRACE||at>now+30||at<=(pending.lastInputAt??-Infinity))return {error:'지난 입력은 처리할 수 없어요.'};
      if(pending.pauses.some(([start,end])=>at>=start&&at<end) ||
         judgementTime(pending,at)<pending.beats[0]-RHYTHM_WINDOWS.BAD)return {error:'준비 또는 버퍼링 중이에요.'};
      pending.lastInputAt=at;hitRhythm(pending,at,now);
      const outcome=rhythmOutcome(pending);if(outcome!==null)finishDefense(room,outcome,now);
    } else {
      if (pending.attack === 'spoof' && !pending.options.includes(data.value)) return { error: '표시된 숫자를 선택해 주세요.' };
      if (['intercept', 'phishing'].includes(pending.attack) && (!Number.isInteger(data.value) || data.value < 0 || data.value >= pending.options.length)) return { error: '표시된 선택지를 골라 주세요.' };
      finishDefense(room, pending.attack === 'intercept' ? data.value !== pending.answer : data.value === pending.answer, now);
    }
    return { ok: true };
  }
  if (type !== 'attack' || room.stage !== 'attack' || mine !== room.turn) return { error: '지금은 내 공격 시간이 아닙니다.' };
  if (room.attackDeadline !== null && now >= room.attackDeadline) { autoAttack(room, now); return { ok: true }; }
  if (room.practice || (hasNoTimer(room) && (mine !== 0 || data.attack !== 'brute'))) {
    return { error: '연습에서는 다른 공격을 선택할 수 없습니다.' };
  }
  if (data.attack === 'box') {
    if (room.mode === 'multi' && cooldown(player, 'box') > 0) return { error: '보급 상자는 다음 내 공격 차례 2회 동안 사용할 수 없습니다.' };
    const item = rollItem('box', randomInt(100), room.mode, room.difficulty);
    if (room.mode === 'multi') player.usedAt.box = player.attackCount;
    player.attackCount++;
    grantItem(room, player, item, '별빛 보급 상자');
    room.result = { kind: 'box', actor: player.id, item, title: item === 'none' ? '아쉽지만 꽝!' : `${ITEM_NAMES[item]} 1개 획득` };
    room.stage = 'result'; room.nextAt = now + 1900;
    return { ok: true };
  }
  if (room.mode === 'single' && mine === 0) {
    if (room.difficulty === 'challenge') return { error: '챌린지는 방어만 진행합니다.' };
    if (data.attack === 'skip') { player.attackCount++; log(player, '공격 건너뛰기'); next(room, now); return { ok: true }; }
    if (room.difficulty !== 'tutorial' && data.attack !== 'brute') return { error: '싱글은 비밀번호 입력, 건너뛰기 또는 보급 상자를 선택하세요.' };
  }
  if (!availableAttacks(room, player).includes(data.attack)) return { error: '2턴 재사용 대기 또는 숫자 기억 잠금으로 선택할 수 없는 공격입니다.' };
  if (data.attack === 'brute') {
    if (hasNoTimer(room) && room.tutorial.seen.length < TUTORIAL_DEFENSES.length) return { error: '먼저 모든 미니게임을 한 번씩 경험해 주세요.' };
    if (!validPassword(data.guess)) return { error: '숫자 4자리 비밀번호를 입력해 주세요.' };
    const peer = room.players[1 - mine];
    player.attackCount++;
    if (data.guess === peer.secret) { endGame(room, player.id, now); log(player, hasNoTimer(room) ? '튜토리얼 완료 · 비밀번호를 맞혔습니다.' : '비밀번호 맞히기 성공 · 상대 비밀번호 해제'); }
    else if (hasNoTimer(room)) return { error: '공개된 비밀번호 네 자리를 확인하고 다시 입력하세요.' };
    else { log(player, '비밀번호 맞히기 실패 · 비밀번호가 다릅니다.'); next(room, now); }
    return { ok: true };
  }
  const effectiveLevel = defenseLevel(room, room.players[1 - mine]);
  if (data.attack === 'intercept' && (!Number.isInteger(data.route) || data.route < 0 || data.route >= interceptOptions(effectiveLevel))) return { error: '가로챌 경로를 선택해 주세요.' };
  player.usedAt[data.attack] = player.attackCount; player.attackCount++;
  makePending(room, data.attack, data.route, now);
  log(player, `${ATTACKS[data.attack].name} 공격 · 상대 방어 진행 중`);
  return { ok: true };
}
function autoAttack(room, now) {
  const player = room.players[room.turn];
  // Extend only for this synchronous server action; the chosen action consumes the turn.
  room.attackDeadline = now + 1;
  log(player, '공격 시간 초과 · 서버가 무작위 행동을 선택했습니다.');
  if (room.mode === 'single' && room.turn === 0) {
    const attack=pick(['brute','skip']),peer=room.players[1];
    return act(room, player, { type: 'attack', attack, guess:peer.secret.slice(0,player.hintCount)+newPassword().slice(player.hintCount) }, now);
  }
  const attack = pick(availableAttacks(room, player).filter((id) => id !== 'brute'));
  return act(room, player, { type: 'attack', attack, route: randomInt(interceptOptions(defenseLevel(room, room.players[1 - room.turn]))) }, now);
}
export function tick(room, now = Date.now()) {
  if (room.phase !== 'playing') return;
  if (room.stage === 'result' && now >= room.nextAt) { next(room, now); return; }
  if (room.stage === 'defense') {
    if(room.pending.attack==='rhythm'){
      advanceRhythm(room.pending,now-RHYTHM_NETWORK_GRACE,now);
      const outcome=rhythmOutcome(room.pending);if(outcome!==null){finishDefense(room,outcome,now);return;}
    }
    if (room.pending.deadline !== Infinity && now >= room.pending.deadline) { finishDefense(room, false, now); return; }
    const defender = room.players[1 - room.turn];
    if (defender.id === 'bot' && now >= room.pending.botAt) finishDefense(room, randomInt(100) < 55, now);
    return;
  }
  if (room.stage === 'preparing' && now >= room.nextAt) {
    room.turn = 1;
    const bot = room.players[1];
    const attack = room.practice?.game ?? (hasNoTimer(room)
      ? TUTORIAL_DEFENSES[room.tutorial.index++]
      : pick(availableAttacks(room, bot).filter((id) => id !== 'brute')));
    bot.usedAt[attack] = bot.attackCount; bot.attackCount++;
    makePending(room, attack, randomInt(interceptOptions(defenseLevel(room, room.players[0]))), now);
    return;
  }
  if (room.stage === 'attack') {
    if (room.attackDeadline !== null && now >= room.attackDeadline) { autoAttack(room, now); return; }
    const bot = room.players[room.turn];
    if (bot.id === 'bot' && now >= room.nextAt) {
      const available = availableAttacks(room, bot).filter((id) => id !== 'brute');
      const attack = pick(available);
      act(room, bot, { type: 'attack', attack, route: randomInt(interceptOptions(defenseLevel(room, room.players[0]))) }, now);
    }
  }
}
export function view(room, player, now = Date.now()) {
  const index = room.players.indexOf(player), peer = room.players[1 - index];
  const pending = room.pending;
  let mini = null;
  if (pending && room.stage === 'defense') {
    mini = { attack: pending.attack, seconds: pending.deadline === Infinity ? null : Math.max(0, (pending.deadline - Math.max(now,pending.freezeUntil||0,pending.inputAt||0)) / 1000), duration: pending.duration, level: pending.level, baseLevel: pending.baseLevel, boost: pending.boost, frozen:now<(pending.freezeUntil||0), freezeSeconds:Math.max(0,((pending.freezeUntil||0)-now)/1000), serverNow:now };
    if (index !== room.turn) {
      mini = { ...mini, id: pending.id, progress: pending.progress,
        ...(pending.options ? { options: pending.options } : {}),
        ...(pending.attack === 'ransom' ? { sequence: pending.sequence } : {}),
        ...(pending.maze ? { maze: pending.maze } : {}),
        ...(pending.attack === 'memory' ? {
          size:pending.size, sequenceLength:pending.sequence.length,
          preparing:now<pending.showStart, showing:now<pending.showUntil,
          countdown:now>=pending.showUntil && now<pending.inputAt ? Math.ceil((pending.inputAt-now)/1000) : 0,
          flash:now>=pending.showStart && now<pending.showUntil && (now-pending.showStart)%650<440
            ? pending.sequence[Math.floor((now-pending.showStart)/650)] : null,
        } : {}),
        ...(pending.beats ? { beats:pending.beats, lastInputAt:pending.lastInputAt, beatElapsed:rhythmElapsed(pending,now), startedAt:pending.startedAt, rhythm:pending.rhythm, hits:pending.hits, errors:pending.errors, judgement:pending.judgement, pauses:pending.pauses } : {}),
        ...(pending.reference ? { reference: pending.reference } : {}),
      };
    }
  }
  return {
    requiresPassword:room.mode==='multi', practice:room.practice, offsetMs:player.offsetMs ?? 0,
    code: room.code, mode: room.mode, difficulty: room.difficulty, phase: room.phase, stage: room.stage,
    host: room.host === player.id, myTurn: index === room.turn, round: room.round || 1, level: room.round ? baseLevel(room) + 1 : 1,
    attackBoost: room.mode === 'multi' && ['attack', 'defense'].includes(room.stage) ? room.players[1 - room.turn].incomingBoost : 0,
    winner: room.winner ? (room.winner === player.id ? 'me' : 'opponent') : null,
    ...(hasNoTimer(room) && room.tutorial ? { tutorial: { seen: [...room.tutorial.seen], total: TUTORIAL_DEFENSES.length, ready: room.tutorial.seen.length === TUTORIAL_DEFENSES.length } } : {}),
    players: room.players.map((p) => ({ name: p.name, me: p.id === player.id, ready: p.ready, tutorialDone: p.tutorialDone })),
    me: { secret: room.mode==='single'?null:player.secret, ip: player.ip, tutorialDone: player.tutorialDone, exposure: peer?.hintCount || 0, items: player.items, hint:room.difficulty==='challenge'?'':peer?.secret?.slice(0,player.hintCount)||'', defenses: player.defenses, clears: player.clears, lives: player.lives, maxLives:player.maxLives||3, boost: player.incomingBoost },
    peerIp: room.stage === 'defense' && index !== room.turn && pending?.attack === 'spoof' ? null : peer?.ip,
    cooldowns: { ...Object.fromEntries(Object.keys(ATTACKS).map((id) => [id, cooldown(player, id)])), box: room.mode === 'multi' ? cooldown(player, 'box') : 0 },
    elapsed: room.startedAt ? Math.max(0, Math.floor(((room.endedAt ?? now) - room.startedAt) / 1000)) : 0,
    available: peer ? availableAttacks(room, player) : [],
    routeCount: peer ? interceptOptions(room.round ? defenseLevel(room, peer) : 0) : 4,
    mini, logs: player.logs,
    attackSeconds: room.attackDeadline !== null && room.attackDeadline !== undefined ? Math.max(0, (room.attackDeadline - now) / 1000) : null,
    result: room.result ? { ...room.result, defender: room.result.defender === player.id ? 'me' : 'opponent', actor: room.result.actor === player.id ? 'me' : 'opponent' } : null,
  };
}
