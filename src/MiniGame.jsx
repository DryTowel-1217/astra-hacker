import RhythmGame from './RhythmGame.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { ATTACKS, ARROWS, ARROW_SYMBOL } from '../shared/rules.js';
import { Popup } from './Popup.jsx';

export default function MiniGame({mini,send,levelLabel,offset=0,practice=false,noteSpeed}) {
  const [position,setPosition]=useState(mini.maze?.position || 0);
  const [progress,setProgress]=useState(mini.progress);
  const progressRef=useRef(mini.progress), positionRef=useRef(mini.maze?.position || 0), submitRef=useRef(null);
  progressRef.current=Math.max(progressRef.current,mini.progress);
  const active=useRef(true), sent=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);

  function submit(value) {
    if(!active.current) return;
    if(mini.attack==='ransom'){
      const step=progressRef.current;if(step>=mini.sequence.length)return;
      if(value===mini.sequence[step]){progressRef.current++;setProgress(progressRef.current);}else active.current=false;
    }else if(mini.attack==='memory') {
      if(mini.showing || mini.countdown) return;
      progressRef.current++;setProgress(progressRef.current);
    } else if(mini.attack==='replay') {
      const board=mini.maze, moves={ArrowUp:[-board.size,1],ArrowRight:[1,2],ArrowDown:[board.size,4],ArrowLeft:[-1,8]}, move=moves[value];
      if(!move || (board.cells[positionRef.current]&move[1])) return;
      positionRef.current+=move[0];setPosition(positionRef.current);
    } else { if(sent.current)return;sent.current=true; }
    return send({type:'defend',id:mini.id,value});
  }
  submitRef.current=submit;
  useEffect(()=>{
    if(mini.attack!=='replay')return;
    const keydown=e=>{
      if(e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName))return;
      const key=({w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight'})[e.key.toLowerCase()] || e.key;
      if(mini.attack==='replay'&&ARROWS.includes(key)){e.preventDefault();submitRef.current(key);}
    };
    window.addEventListener('keydown',keydown);return()=>window.removeEventListener('keydown',keydown);
  },[mini.id,mini.attack]);
  if(mini.attack==='rhythm') return <section className="mini-game rhythm-game" aria-label="리듬 캐치 미니게임">
    <RhythmGame {...{mini,send,offset,practice,levelLabel,noteSpeed}}/>
  </section>;
  const displayedProgress=Math.max(progress,mini.progress);
  return <section className="mini-game" aria-label={`${ATTACKS[mini.attack].name} 미니게임`}>
    <div className="mini-heading"><div><span className="eyebrow">PLAY / {levelLabel || `Lv. ${mini.level+1}`}</span><h2>{ATTACKS[mini.attack].name}</h2></div>{mini.seconds!==null&&<strong className={`countdown ${mini.frozen?'buffering-aura':mini.seconds<2?'urgent':''}`}>{mini.seconds.toFixed(1)}<small>초</small></strong>}</div>
    {mini.seconds!==null&&<div className="time-track"><div style={{width:`${Math.min(100,Math.max(0,mini.seconds/mini.duration*100))}%`}}/></div>}
    {mini.frozen&&<p className="buffering-active">✦ 버퍼링 · {mini.freezeSeconds.toFixed(1)}초 동안 시간 정지</p>}
    <p className="mini-instruction">{ATTACKS[mini.attack].description}</p>
    {mini.attack==='spoof'&&<><p className="mini-help">대결 화면에서 기억한 상대 숫자 코드를 선택하세요.</p><div className="mini-options">{mini.options.map(code=><button key={code} onClick={()=>submit(code)} className="ip-option">{code}</button>)}</div></>}
    {mini.attack==='ransom'&&<><p className="mini-help">다음 알파벳: <strong>{mini.sequence[displayedProgress] || '완료'}</strong> · {displayedProgress} / {mini.sequence.length}</p><div className="letter-board">{mini.options.map(letter=>{const done=mini.sequence.indexOf(letter)<displayedProgress;return <button key={letter} className={`file-button ${done?'completed':''}`} disabled={done} onClick={()=>submit(letter)}><span>▤</span>{letter}<small>{done?'완료':'클릭'}</small></button>;})}</div></>}
    {mini.attack==='intercept'&&<div className="mini-options routes">{mini.options.map(n=><button key={n} onClick={()=>submit(n)}>선택 {n+1}</button>)}</div>}
    {mini.attack==='phishing'&&<><Popup value={mini.reference} original/><div className="popup-grid">{mini.options.map((v,i)=><Popup key={i} value={v} index={i} onClick={()=>submit(i)}/>)}</div></>}
    {mini.attack==='replay'&&<><div className="maze-board" style={{gridTemplateColumns:`repeat(${mini.maze.size},1fr)`}}>{mini.maze.cells.map((walls,i)=><div key={i} style={{borderTopColor:walls&1?'#dfc27d':'transparent',borderRightColor:walls&2?'#dfc27d':'transparent',borderBottomColor:walls&4?'#dfc27d':'transparent',borderLeftColor:walls&8?'#dfc27d':'transparent'}}>{i===position?'●':i===mini.maze.exit?'✦':''}</div>)}</div><div className="arrow-controls">{ARROWS.map(k=><button key={k} aria-label={k} onClick={()=>submit(k)}>{ARROW_SYMBOL[k]}</button>)}</div></>}
    {mini.attack==='memory' && <>
      <p className="mini-help" aria-live="polite">
        {mini.preparing ? '잠시 후 불빛이 켜집니다…' : mini.showing ? '불빛을 기억하세요…'
          : mini.countdown ? '숫자가 사라지면 시작하세요' : `기억한 순서대로 누르세요 · ${displayedProgress} / ${mini.sequenceLength}`}
      </p>
      <div className="memory-board" style={{gridTemplateColumns:`repeat(${mini.size},1fr)`}}>
        {Array.from({length:mini.size**2},(_,i)=>
          <button key={i} disabled={mini.showing || !!mini.countdown} aria-label={`${i+1}번 칸`}
            className={mini.flash===i?'lit':''} onClick={()=>submit(i)}>{i+1}</button>)}
        {!!mini.countdown && <strong className="memory-count" role="status" key={mini.countdown}>{mini.countdown}</strong>}
      </div>
    </>}
  </section>;
}
