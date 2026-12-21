import React, { useEffect, useState } from 'react';
import { ATTACKS, DIFFICULTIES, ITEM_NAMES, TUTORIAL_DEFENSES } from '../shared/rules.js';
import MiniGame from './MiniGame.jsx';
import { RhythmSync, RhythmSpeed } from './RhythmGame.jsx';
import { readSpeed, saveSpeed } from './note-speed.js';
import Inventory from './Inventory.jsx';

export const formatTime = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

export function ResultScreen({ room, home }) {
  const survival=room.mode==='single'&&room.difficulty!=='tutorial';
  const challenge = room.difficulty === 'challenge', tutorial = room.difficulty === 'tutorial', win = room.winner === 'me';
  return <main className={`final-screen ${tutorial ? 'tutorial-result' : challenge ? 'challenge-result' : win ? 'victory' : 'defeat'}`} aria-labelledby="result-title">
    <svg className="victory-star" viewBox="0 0 200 240" aria-hidden="true"><path d="M100 8 L124 88 L190 120 L124 148 L100 232 L76 148 L10 120 L76 88 Z" /></svg>
    <h1 id="result-title">{tutorial ? 'TUTORIAL COMPLETE' : challenge ? 'CHALLENGE' : win ? 'VICTORY' : 'DEFEAT'}</h1>
    <h2>{tutorial ? '튜토리얼 완료! 이제 실전에 도전해 보세요.' : challenge ? `${room.me.clears}개 클리어` : win ? '승리! 당신의 별을 지켜냈습니다.' : '패배. 다음 대결에서 다시 도전해 보세요.'}</h2>
    {survival && !win && <p>하트를 모두 사용했어요. 다시 최고 기록에 도전해 보세요!</p>}<div className="final-stats"><span>플레이 시간 <strong>{formatTime(room.elapsed)}</strong></span><span>진행 턴 <strong>{room.round}</strong></span><span>방어 성공 <strong>{room.me.clears}회</strong></span></div>
    <button className="gold-button" onClick={home}>시작 화면으로 돌아가기</button>
  </main>;
}

export default function GameBoard({ room, playerName, send, busy, disabled, home, chooseGame }) {
  const [selected, setSelected] = useState(room.mode === 'single' ? 'brute' : 'ransom');
  const [route, setRoute] = useState(0), [guess, setGuess] = useState(''), [showSecret, setShowSecret] = useState(true);
  const action = (data) => send('action', data);
  const [tenths,setTenths]=useState(()=>readSpeed(playerName));
  const noteSpeed={tenths,setTenths};
  useEffect(()=>{
    if(playerName) saveSpeed(playerName,tenths);
  },[playerName,tenths]);
  const [sync,setSync]=useState(room.offsetMs ?? 0);
  const saveVersion=React.useRef(0);
  async function changeSync(offsetMs) {
    const version=++saveVersion.current;
    setSync(offsetMs);
    const saved=await send('setRhythmOffset',{offsetMs});
    if(!saved && version===saveVersion.current)setSync(room.offsetMs ?? 0);
  }
  const myAttack = room.myTurn && room.stage === 'attack';
  const myDefense = !room.myTurn && room.stage === 'defense';
  const survival=room.mode==='single'&&room.difficulty!=='tutorial';
  const challenge = room.difficulty === 'challenge', tutorialMode = room.difficulty === 'tutorial';
  const boxCooldown = room.mode === 'multi' ? room.cooldowns.box || 0 : 0;
  useEffect(() => {
    if ((selected === 'box' && boxCooldown > 0) || (selected !== 'box' && !room.available.includes(selected))) setSelected(room.mode === 'single' ? 'brute' : room.available.find((id) => id !== 'brute') || 'brute');
    if (route >= room.routeCount) setRoute(0);
  }, [room.available.join(','), room.routeCount, selected, route, room.mode, boxCooldown]);
  const exposure = room.me.exposure;
  const levelLabel = `Lv. ${room.level}${room.mode === 'multi' && room.attackBoost > 0 ? ` + ${room.attackBoost}` : ''}`;
  const attacks = room.mode === 'single' ? [['brute', ATTACKS.brute]] : Object.entries(ATTACKS);
  if (room.practice) {
    const game = ATTACKS[room.practice.game];
    return <main className="game-shell light-practice">
      <div className="game-topline"><div><p className="eyebrow">LIGHT / 라이트</p><h1>{game.name} 연습</h1></div>
        <div className="turn-status"><span>{room.me.defenses}회 도전 · {room.me.clears}회 성공</span><button className="quiet-button" onClick={chooseGame}>미니게임 선택</button><button className="quiet-button" onClick={home}>나가기</button></div>
      </div>
      {room.practice.game==='rhythm' && <>
        <RhythmSync offset={sync} change={changeSync}/>
        {!room.mini && <RhythmSpeed {...noteSpeed}/>}
      </>}
      <div className="battle-main">{room.mini ? <MiniGame key={room.mini.id} noteSpeed={noteSpeed} mini={room.mini} send={action} offset={sync} practice/> :
        room.result ? <section className="battle-panel defense-result">
          <span className="result-icon">{room.result.success ? '✦' : '✧'}</span>
          <p className="eyebrow">{game.name} / Lv. {room.level}</p><h2>{room.result.success ? '성공!' : '아쉬워요!'}</h2>
          <button className="gold-button" disabled={disabled} onClick={() => action({type:'retry'})}>다시 연습하기</button>
        </section> : <section className="battle-panel waiting-panel"><p className="eyebrow">Lv. {room.level}</p>
          <h2>{room.practice.game === 'spoof' ? `이 숫자를 기억하세요 · ${room.peerIp}` : game.description}</h2>
        </section>}</div>
    </main>;
  }
  return <main className="game-shell">
    <div className="game-topline"><div><p className="eyebrow">{room.mode === 'single' ? `SINGLE / ${DIFFICULTIES[room.difficulty].name}` : `MULTIPLAYER / ${room.code}`}</p><h1>{myDefense ? '미니게임에 도전하라' : myAttack ? '대결을 이어가라' : room.stage === 'result' ? '공방 결과' : '상대의 행동을 기다리는 중'}</h1></div><div className="turn-status"><strong>{room.round}턴</strong><button type="button" className="quiet-button" onClick={home}>나가기</button></div></div>
    {(!tutorialMode || room.tutorial.ready) && <div className={`dashboard ${challenge ? 'challenge-dashboard' : tutorialMode ? 'tutorial-dashboard' : ''}`}>
      {room.mode === 'multi' && <>
      <section className={`stat-panel own-security ${exposure >= 3 ? 'critical' : ''}`}><div className="secret-and-exposure"><div><div className="stat-label">내 비밀번호 <button className="tiny-button" onClick={() => setShowSecret(!showSecret)}>{showSecret ? '숨기기' : '보기'}</button></div><div className="password-slots small">{[...(showSecret ? room.me.secret : '••••')].map((digit, i) => <span key={i} className={i < exposure ? 'exposed' : ''}>{digit}</span>)}</div><p>내 숫자 코드 <b className="ip-text">{room.me.ip}</b></p></div><div className="exposure-meter" aria-label={`내 비밀번호 ${exposure}자리 노출`}><span>상대가 알아낸<br />내 비밀번호</span><strong>{exposure}<small> / 4</small></strong><div>{[0, 1, 2, 3].map((i) => <i key={i} className={i < exposure ? 'exposed' : ''} />)}</div><b>{exposure >= 3 ? '위험! 해제 직전' : exposure ? '일부 노출됨' : '아직 안전해요'}</b></div></div></section>
      </>}
      {survival&&!challenge&&<section className="stat-panel"><div className="stat-label">남은 하트</div><div className="lives">{'♥'.repeat(room.me.lives)}{'♡'.repeat(Math.max(0,room.me.maxLives-room.me.lives))}</div><p>방어 {DIFFICULTIES[room.difficulty].every}회마다 힌트 한 자리</p></section>}
      {!challenge && <><section className="stat-panel enemy-secret"><div className="stat-label">확보한 상대 비밀번호 힌트</div><div className="password-slots">{Array.from({ length: 4 }, (_, i) => <span className={room.me.hint[i] !== undefined ? 'revealed' : ''} key={i}>{room.me.hint[i] ?? '?'}</span>)}</div><p>{tutorialMode ? '공개된 네 자리를 입력하세요.' : '첫 번째 자리부터 공개됩니다.'} <span className="peer-ip">상대 숫자 코드 <b>{room.peerIp ?? '방어 중 숨김'}</b></span></p></section></>}
      <section className="stat-panel defense-record">
        <div className="defense-record-heading"><div className="stat-label">{challenge ? '남은 목숨 / 클리어' : '내 방어 기록'}</div><span className={`level-badge ${room.attackBoost > 0 ? 'boosted' : ''}`} aria-label="현재 공격 난이도">{levelLabel}</span></div>
        {challenge ? <div className="challenge-summary"><div className="lives">{'♥'.repeat(room.me.lives)}{'♡'.repeat(3 - room.me.lives)} <small>{room.me.clears}개 클리어</small></div><span className="peer-ip">상대 숫자 코드 <b>{room.peerIp ?? '방어 중 숨김'}</b></span></div> : <strong className="defense-count">{room.me.defenses}<small>회 방어 · {room.me.clears}회 성공</small></strong>}
        {!tutorialMode && <p>2턴마다 난이도 상승 · 아이템 자동 지급 없음</p>}
      </section>
    </div>}
    <div className="battle-layout"><div className="battle-main">
      {myDefense && room.mini ? <MiniGame key={room.mini.id} noteSpeed={noteSpeed} mini={room.mini} send={action} offset={room.offsetMs} busy={busy} levelLabel={room.mode === 'multi' ? levelLabel : undefined} /> : room.stage === 'result' && room.result ? room.result.kind === 'box' ? <section className="battle-panel box-result"><span className="box-emblem">✧</span><p className="eyebrow">STARLIGHT SUPPLY</p><h2>{room.result.actor === 'me' ? room.result.title : '상대가 보급 상자를 열었습니다.'}</h2><p>{room.result.actor === 'me' ? survival?'상자를 열었습니다. 잠시 후 다음 게임이 시작됩니다.':'공격 차례를 사용했습니다. 잠시 후 공수가 교대됩니다.' : '잠시 후 내 공격 차례가 됩니다.'}</p></section> : <section className={`battle-panel defense-result ${room.result.success || room.result.saved ? 'success' : 'failure'}`}><span className="result-icon">{room.result.success || room.result.saved ? '✦' : '!'}</span><p className="eyebrow">{room.result.defender === 'me' ? 'MY DEFENSE' : 'OPPONENT DEFENSE'}</p><h2>{room.result.defender === 'me' ? room.result.title : `상대 ${room.result.title}`}</h2>{room.result.reward && room.result.defender === 'me' && <strong className="reward-pill">{room.result.reward === 'none' ? '보상은 꽝 · 아이템 없음' : `${ITEM_NAMES[room.result.reward]} 1개 획득`}</strong>}<p>{ATTACKS[room.result.attack].name} · {tutorialMode ? room.tutorial.ready ? '이제 상대 비밀번호를 입력하세요.' : '곧 다음 방어 연습이 시작돼요.' : challenge ? '다음 공격이 옵니다!' : '잠시 후 공수가 바뀝니다.'}</p></section> : myAttack ? <section className="battle-panel attack-panel">
        <div className="section-heading"><div><p className="eyebrow">ATTACK</p><h2>{room.mode === 'single' && !tutorialMode ? '비밀번호 입력 또는 보급 선택' : tutorialMode ? '비밀번호 맞히기' : '미니게임 선택'}</h2></div>{room.attackSeconds !== null ? <div className={`attack-clock ${room.attackSeconds < 3 ? 'urgent' : ''}`}><strong>{Math.ceil(room.attackSeconds)}<small>초</small></strong><span>시간 초과 시 무작위 선택</span></div> : <div className="attack-clock"><strong>∞</strong><span>제한 시간 없음</span></div>}</div>
        {!tutorialMode && <div className="attack-grid">{attacks.map(([id, attack]) => <button key={id} className={`attack-card ${selected === id ? 'selected' : ''}`} disabled={disabled || !room.available.includes(id)} onClick={() => setSelected(id)}><span>{attack.icon}</span><strong>{attack.name}</strong><small>{!room.available.includes(id) ? room.cooldowns[id] ? `내 공격 ${room.cooldowns[id]}회 후 사용` : 'VPN 사용 전 잠금' : attack.description}</small></button>)}<button className={`attack-card supply-card ${selected === 'box' ? 'selected' : ''}`} disabled={disabled || boxCooldown > 0} onClick={() => setSelected('box')}><span>✧</span><strong>별빛 보급 상자</strong><small>{boxCooldown > 0 ? `내 공격 ${boxCooldown}회 후 사용` : room.mode === 'multi' ? '공격 차례 소비 · 사용 후 2턴 재사용 대기' : '공격 차례를 소비해 아이템 하나에 도전합니다.'}</small></button></div>}
        <form className="attack-form" onSubmit={(e) => { e.preventDefault(); action({ type: 'attack', attack: selected, guess, route }).then((ok) => { if (ok) setGuess(''); }); }}>
          {selected === 'brute' && <label className="code-field"><span className="sr-only">상대 비밀번호 입력</span><input aria-label="상대 비밀번호 입력" value={guess} onChange={(e) => setGuess(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="————" autoComplete="off" autoFocus required /></label>}
          {selected === 'intercept' && <fieldset className="route-picker"><legend>상대가 피해야 할 칸을 고르세요</legend>{Array.from({ length: room.routeCount }, (_, n) => <button type="button" key={n} className={route === n ? 'selected' : ''} onClick={() => setRoute(n)}>경로 {n + 1}</button>)}</fieldset>}
          {selected === 'box' && <div className="box-odds">{room.mode==='single'&&!tutorialMode?<><span>방화벽 <b>40%</b></span><span>버퍼링 <b>40%</b></span><span>꽝 <b>20%</b></span></>:['DDoS','VPN','방화벽','버퍼링','꽝'].map(name=><span key={name}>{name} <b>20%</b></span>)}<p>아이템을 얻지 못해도 공격 차례는 소비됩니다.</p></div>}
          <div className="attack-actions"><button className="gold-button" disabled={disabled || (selected === 'brute' && guess.length !== 4) || (selected === 'box' && boxCooldown > 0)}>{selected === 'box' ? '공격 대신 상자 열기' : selected === 'brute' ? '비밀번호 입력' : `${ATTACKS[selected].name} 공격`}</button>{room.mode === 'single' && !tutorialMode && <button type="button" className="quiet-button" disabled={disabled} onClick={() => action({ type: 'attack', attack: 'skip' })}>건너뛰기 →</button>}</div>
        </form>
      </section> : <section className="battle-panel waiting-panel"><span className="waiting-orbit">✧</span><p className="eyebrow">{room.stage === 'defense' ? 'ATTACK IN PROGRESS' : 'NEXT PHASE'}</p><h2>{room.stage === 'defense' ? `상대가 ${ATTACKS[room.mini.attack].name} 방어 중` : challenge ? '다음 방어를 준비하세요' : '상대의 공격을 기다리고 있습니다'}</h2><p>{room.stage === 'defense' ? '방어가 끝나면 결과가 공개됩니다.' : tutorialMode ? TUTORIAL_DEFENSES[room.tutorial.seen.length] === 'spoof' ? `이 숫자를 기억하세요 · ${room.peerIp}` : '제한 시간 없이 연습할 수 있습니다.' : '상대는 7.5초 안에 공격을 선택합니다.'}</p>{room.mini && room.mini.seconds !== null && <span className="waiting-timer">{room.mini.seconds.toFixed(1)}초</span>}</section>}
    </div><aside className="battle-sidebar">
      {tutorialMode && <section className="tutorial-practice-progress" aria-label="튜토리얼 진행 상황">
        <strong>방어 연습 {room.tutorial.seen.length} / {room.tutorial.total}</strong>
        <div>{TUTORIAL_DEFENSES.map((id,i) => {
          const done=room.tutorial.seen.includes(id);
          return <span key={id} className={done ? 'done' : room.tutorial.seen.length===i ? 'active' : ''}>
            {done ? '✓' : i+1}　{ATTACKS[id].name}
          </span>;
        })}</div>
        <p>{room.tutorial.ready ? '마지막으로 상대 비밀번호를 입력하세요.' : '성공 여부와 관계없이 여섯 가지를 한 번씩 연습하면 힌트가 모두 열려요.'}</p>
        {!room.tutorial.ready && <strong className="peer-ip">상대 숫자 코드 <b>{room.peerIp ?? '방어 중 숨김'}</b></strong>}
      </section>}
      {(!challenge && !tutorialMode) && <Inventory room={room} disabled={disabled} action={action} />}<section className="elapsed-panel" aria-label="게임 진행 시간"><p className="eyebrow">PLAY TIME</p><h2>게임 진행 시간</h2><strong>{formatTime(room.elapsed)}</strong><p>게임 시작부터 경과한 시간</p></section></aside></div>
  </main>;
}
