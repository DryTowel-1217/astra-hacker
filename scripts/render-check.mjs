import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { makePlayer, startGame, view, act } from '../server/game.js';
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { default: GameBoard, ResultScreen } = await vite.ssrLoadModule('/src/GameBoard.jsx');
  const { default: Tutorial } = await vite.ssrLoadModule('/src/Tutorial.jsx');
  const a = makePlayer('a', 'Player 1'), b = makePlayer('b', 'Player 2');
  a.secret = '0012'; b.secret = '3456';
  const room = { players: [a, b], mode: 'multi', difficulty: 'normal' };
  startGame(room, 1000); room.turn = 0;
  const html = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 1100), send: () => {}, home: () => {} }));
  for (const text of ['별빛 보급 상자', '게임 진행 시간', '상대가 알아낸']) assert.ok(html.includes(text), text);
  assert.equal(html.includes('SYSTEM LOG'), false);
  const tutorial = renderToStaticMarkup(React.createElement(Tutorial, { onFinish: () => {}, onExit: () => {} }));
  assert.ok(tutorial.includes('HOW TO PLAY'));
  act(room, a, { type: 'attack', attack: 'spoof' }, 1100);
  const defense = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, b, 1200), send: () => {}, home: () => {} }));
  assert.equal(defense.includes('상대의 진짜 IP'), false);
  assert.ok(defense.includes('방어 중 숨김'));
  for (const winner of ['me', 'opponent']) {
    const result = renderToStaticMarkup(React.createElement(ResultScreen, { room: { ...view(room, a, 1300), winner }, home: () => {} }));
    assert.ok(result.includes(winner === 'me' ? 'VICTORY' : 'DEFEAT'));
    assert.equal(result.includes('DUEL COMPLETE'), false);
    assert.equal(result.includes('ASTRA HACKER /'), false);
  }
  room.mode = 'single'; room.stage = 'attack'; room.pending = null; room.turn = 0;
  const single = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 1300), send: () => {}, home: () => {} }));
  assert.equal(single.includes('VPN'), false);
  assert.equal(single.includes('DDoS'), false);
  assert.ok(single.includes('남은 하트'));assert.equal(single.includes('상대 비밀번호 입력'),true);assert.equal(single.includes('emote-dock'),false);
  assert.ok(single.includes('확보한 상대 비밀번호 힌트'));assert.ok(single.includes('별빛 보급 상자'));
  room.difficulty = 'challenge'; room.stage = 'preparing'; room.turn = 1;
  const challenge = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 1400), send: () => {}, home: () => {} }));
  assert.equal(challenge.includes('INVENTORY'), false);
  assert.equal(challenge.includes('내 아이템'), false);
  assert.ok(challenge.includes('게임 진행 시간'));
  for (const text of ['내 비밀번호', '내 IP', '확보한 상대 비밀번호 힌트', 'password-slots']) assert.equal(challenge.includes(text), false, text);
  assert.ok(challenge.includes('상대 숫자 코드'));
  room.stage = 'result'; room.result = { kind: 'defense', attack: 'ransom', defender: 'a', success: true, saved: false, title: '방어 성공' };
  const challengeResult = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 1400), send: () => {}, home: () => {} }));
  assert.ok(challengeResult.includes('다음 공격이 옵니다!'));
  assert.equal(challengeResult.includes('잠시 후 공수가 바뀝니다.'), false);
  room.mode = 'multi'; room.difficulty = 'normal'; room.stage = 'attack'; room.turn = 0;
  a.usedAt.box = 0; a.attackCount = 1;
  const lockedBox = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 1500), send: () => {}, home: () => {} }));
  assert.match(lockedBox, /class="[^"]*supply-card[^"]*" disabled=""/);
  assert.ok(lockedBox.includes('내 공격 2회 후 사용'));
  b.incomingBoost = 3;
  const boosted = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 1600), send: () => {}, home: () => {} }));
  assert.match(boosted, /defense-record-heading[\s\S]*Lv\. 1 \+ 3/);
  assert.doesNotMatch(boosted, /turn-status[\s\S]*?<span>난이도/);
  room.mode = 'single'; room.difficulty = 'tutorial';
  startGame(room, 2000);
  const practice = renderToStaticMarkup(React.createElement(GameBoard, { room: view(room, a, 2100), send: () => {}, home: () => {} }));
  assert.ok(practice.includes('튜토리얼 진행 상황'));
  assert.doesNotMatch(practice,/내 비밀번호|별빛 보급 상자|건너뛰기|내 아이템/);
  room.stage='attack';room.turn=0;room.tutorial.seen=Array(6).fill('ransom');a.hintCount=4;
  const last=renderToStaticMarkup(React.createElement(GameBoard,{room:view(room,a,2200)}));
  assert.match(last,/비밀번호 맞히기/);assert.doesNotMatch(last,/별빛 보급 상자|건너뛰기|attack-card/);
  const complete = renderToStaticMarkup(React.createElement(ResultScreen, { room: { ...view(room, a, 2200), winner: 'me' }, home: () => {} }));
  assert.ok(complete.includes('TUTORIAL COMPLETE'));
  assert.ok(complete.includes('튜토리얼 완료!'));
  room.mode='multi';room.difficulty='normal';
  for(const attack of ['ransom','replay','memory','rhythm','phishing']){
    startGame(room,1000);room.turn=0;a.usedAt={};a.attackCount=0;a.spoofBlockedIp=null;
    act(room,a,{type:'attack',attack},1100);
    const miniHtml=renderToStaticMarkup(React.createElement(GameBoard,{room:view(room,b,1200),send:()=>{},home:()=>{}}));
    assert.ok(miniHtml.includes('미니게임'));assert.ok(miniHtml.includes('버퍼링'));
    if(attack==='rhythm'){assert.ok(miniHtml.includes('성공 목표'));assert.ok(miniHtml.includes('실수 / 허용 횟수'));assert.ok(miniHtml.includes('PERFECT'));
      assert.ok(miniHtml.includes('F 레인') && miniHtml.includes('J 레인'));
      assert.ok(miniHtml.includes('rhythm-bar long'));
      assert.match(miniHtml,/노트 배속 설정/);
      assert.match(miniHtml,/3\.0×/);
      assert.doesNotMatch(miniHtml,/판정 싱크 설정/);
      const light={...view(room,b,1200),mode:'single',practice:{game:'rhythm'}};
      const lightHtml=renderToStaticMarkup(React.createElement(GameBoard,{room:light}));
      assert.match(lightHtml,/판정 싱크 설정/);
      assert.equal(lightHtml.match(/노트 배속 설정/g)?.length,1);
      assert.doesNotMatch(miniHtml,/<iframe|<video|아무 키/);}
    if(attack==='ransom'){assert.equal(miniHtml.includes('draggable'),false);assert.ok(miniHtml.includes('다음 알파벳'));}
  }
  console.log('PASS: 공격 화면, 노출도, 타이머, 상자, 튜토리얼, 스푸핑 IP 숨김, 승리/패배 화면 렌더링');
} finally { await vite.close(); }
