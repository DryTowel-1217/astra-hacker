import React, { useEffect, useRef, useState } from 'react';
import { ATTACKS, ARROWS, ARROW_SYMBOL } from '../shared/rules.js';
import { Popup } from './Popup.jsx';

export default function MiniGame({mini,send,levelLabel}) {
  const [slots,setSlots]=useState(()=>Array(mini.options?.length || 0).fill(null));
  const [selected,setSelected]=useState(null), [position,setPosition]=useState(mini.maze?.position || 0);
  const [progress,setProgress]=useState(mini.progress), [clock,setClock]=useState(0);
  const progressRef=useRef(mini.progress), positionRef=useRef(mini.maze?.position || 0), submitRef=useRef(null);
  const rhythmOrigin=useRef(performance.now()-(mini.beatElapsed || 0));
  const active=useRef(true), sent=useRef(false);
  const digitBuffer=useRef(''), digitTimer=useRef(null);
  useEffect(()=>()=>clearTimeout(digitTimer.current),[]);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useEffect(()=>{
    if(mini.attack!=='rhythm') return;
    let frame;
    const draw=()=>{setClock(performance.now()-rhythmOrigin.current);frame=requestAnimationFrame(draw);};
    frame=requestAnimationFrame(draw); return()=>cancelAnimationFrame(frame);
  },[mini.attack]);
  function submit(value) {
    if(!active.current) return;
    if(mini.attack==='memory') {
      if(mini.showing) return;
      progressRef.current++;setProgress(progressRef.current);
    } else if(mini.attack==='rhythm') {
      if(performance.now()-rhythmOrigin.current < 500 || progressRef.current>=mini.beats.length) return;
      progressRef.current++;setProgress(progressRef.current);
    } else if(mini.attack==='replay') {
      const board=mini.maze, moves={ArrowUp:[-board.size,1],ArrowRight:[1,2],ArrowDown:[board.size,4],ArrowLeft:[-1,8]}, move=moves[value];
      if(!move || (board.cells[positionRef.current]&move[1])) return;
      positionRef.current+=move[0];setPosition(positionRef.current);
    } else { if(sent.current)return;sent.current=true; }
    return send({type:'defend',id:mini.id,value});
  }
  function place(letter,index) {
    if(!letter)return;
    setSlots(previous=>{const next=previous.map(v=>v===letter?null:v);next[index]=letter;return next;});setSelected(null);
  }
  submitRef.current=submit;
  useEffect(()=>{
    const keydown=e=>{
      if(e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName))return;
      const key=({w:'ArrowUp',a:'ArrowLeft',s:'ArrowDown',d:'ArrowRight'})[e.key.toLowerCase()] || e.key;
      if(mini.attack==='replay'&&ARROWS.includes(key)){e.preventDefault();submitRef.current(key);}
      if(mini.attack==='rhythm'&&e.code==='Space'){e.preventDefault();submitRef.current('hit');}
      if(mini.attack==='ransom'&&selected&&/^\d$/.test(e.key)){
        e.preventDefault();clearTimeout(digitTimer.current);
        digitBuffer.current+=e.key;
        const n=Number(digitBuffer.current);
        const commit=()=>{if(n>=1&&n<=slots.length)place(selected,n-1);digitBuffer.current='';};
        if(n===1&&slots.length>=10)digitTimer.current=setTimeout(commit,300);else commit();
      }
    };
    window.addEventListener('keydown',keydown);return()=>window.removeEventListener('keydown',keydown);
  },[mini.id,mini.attack,selected,slots.length]);
  const displayedProgress=Math.max(progress,mini.progress);
  return <section className="mini-game" aria-label={`${ATTACKS[mini.attack].name} 미니게임`}>
    <div className="mini-heading"><div><span className="eyebrow">PLAY / {levelLabel || `Lv. ${mini.level+1}`}</span><h2>{ATTACKS[mini.attack].name}</h2></div>{mini.seconds!==null&&<strong className={`countdown ${mini.seconds<2?'urgent':''}`}>{mini.seconds.toFixed(1)}<small>초</small></strong>}</div>
    {mini.seconds!==null&&<div className="time-track"><div style={{width:`${Math.min(100,Math.max(0,mini.seconds/mini.duration*100))}%`}}/></div>}
    <p className="mini-instruction">{ATTACKS[mini.attack].description}</p>
    {mini.attack==='spoof'&&<><p className="mini-help">대결 화면에서 기억한 상대 숫자 코드를 선택하세요.</p><div className="mini-options">{mini.options.map(code=><button key={code} onClick={()=>submit(code)} className="ip-option">{code}</button>)}</div></>}
    {mini.attack==='ransom'&&<><p className="mini-help">카드를 드래그하거나, 카드 선택 후 숫자키(1~{slots.length})로 배치하세요. 배치한 카드도 다시 선택해 옮길 수 있어요.</p><div className="sorting-source">{mini.options.map(letter=><button draggable key={letter} className={`sort-card ${selected===letter?'selected':''}`} aria-pressed={selected===letter} disabled={slots.includes(letter)} onDragStart={e=>{e.dataTransfer.setData('text/plain',letter);setSelected(letter);}} onClick={()=>setSelected(letter)}>{letter}</button>)}</div><div className="sorting-slots">{slots.map((letter,i)=><button key={i} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const v=e.dataTransfer.getData('text/plain');if(mini.options.includes(v))place(v,i);}} onClick={()=>selected?place(selected,i):setSelected(letter)} className={letter?'filled':''}><small>{i+1}</small>{letter || '＋'}</button>)}</div><button className="gold-button sort-submit" disabled={slots.some(v=>!v)} onClick={()=>submit(slots)}>정렬 완료</button></>}
    {mini.attack==='intercept'&&<div className="mini-options routes">{mini.options.map(n=><button key={n} onClick={()=>submit(n)}>선택 {n+1}</button>)}</div>}
    {mini.attack==='phishing'&&<><Popup value={mini.reference} original/><div className="popup-grid">{mini.options.map((v,i)=><Popup key={i} value={v} index={i} onClick={()=>submit(i)}/>)}</div></>}
    {mini.attack==='replay'&&<><div className="maze-board" style={{gridTemplateColumns:`repeat(${mini.maze.size},1fr)`}}>{mini.maze.cells.map((walls,i)=><div key={i} style={{borderTopColor:walls&1?'#dfc27d':'transparent',borderRightColor:walls&2?'#dfc27d':'transparent',borderBottomColor:walls&4?'#dfc27d':'transparent',borderLeftColor:walls&8?'#dfc27d':'transparent'}}>{i===position?'●':i===mini.maze.exit?'✦':''}</div>)}</div><div className="arrow-controls">{ARROWS.map(k=><button key={k} aria-label={k} onClick={()=>submit(k)}>{ARROW_SYMBOL[k]}</button>)}</div></>}
    {mini.attack==='memory'&&<><p className="mini-help" aria-live="polite">{mini.showing?'불빛을 기억하세요…':`기억한 순서대로 누르세요 · ${displayedProgress} / ${mini.sequenceLength}`}</p><div className="memory-board" style={{gridTemplateColumns:`repeat(${mini.size},1fr)`}}>{Array.from({length:mini.size**2},(_,i)=><button key={i} disabled={mini.showing} aria-label={`${i+1}번 칸`} className={mini.showing&&mini.flash===i?'lit':''} onClick={()=>submit(i)}>{i+1}</button>)}</div></>}
    {mini.attack==='rhythm'&&<><p className="mini-help">Space / 캐치 · {displayedProgress} / {mini.beats.length} · 판정 범위 ±0.3초</p><div className="rhythm-track"><div className="catch-line"/>{mini.beats.map((beat,i)=>i>=displayedProgress&&<span key={i} className="rhythm-packet" style={{left:`${20+(beat-clock)/15}%`}}>◆</span>)}</div><button className="gold-button" onClick={()=>submit('hit')}>캐치 (Space)</button></>}
    {mini.attack==='quiz'&&<><h3 className="quiz-question">{mini.question}</h3><div className="quiz-options">{mini.options.map((v,i)=><button key={i} onClick={()=>submit(i)}><b>{i+1}</b>{v}</button>)}</div></>}
  </section>;
}
