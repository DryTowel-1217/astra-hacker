import TrackPlayer from './TrackPlayer.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { eventTime, serverNow } from './server-clock.js';
import { startMetronome, unlockAudio } from './metronome.js';
import { matchNote, rhythmElapsed, RHYTHM_WINDOWS, SYNC_LIMIT, SYNC_STEP } from '../shared/rhythm.js';

const signed = ms => (ms>0?'+':'') + ms + ' ms';
function syncDirection(e) {
  if (['Equal','NumpadAdd'].includes(e.code) || e.key === '+') return 1;
  if (['Minus','NumpadSubtract'].includes(e.code) || e.key === '-') return -1;
  return 0;
}
function shortcut(e) {
  return e.ctrlKey || e.metaKey || e.altKey || e.target.isContentEditable ||
    /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) ||
    ['Shift','Control','Alt','Meta','Tab','Escape','CapsLock','NumLock','ScrollLock'].includes(e.key) ||
    /^F\d+$/.test(e.key);
}

export function RhythmSync({offset, change}) {
  const adjust = useRef();
  adjust.current = direction => change(Math.min(SYNC_LIMIT, Math.max(-SYNC_LIMIT, offset + direction*SYNC_STEP)));
  useEffect(()=>{
    function keydown(e) {
      const dir=syncDirection(e);
      if (!dir || shortcut(e)) return;
      e.preventDefault();
      if (!e.repeat) adjust.current(dir);
    }
    window.addEventListener('keydown',keydown);
    return ()=>window.removeEventListener('keydown',keydown);
  },[]);
  return <section className="sync-panel" aria-label="판정 싱크 설정">
    <div><strong>판정 싱크</strong><span>FAST가 많으면 −　·　SLOW가 많으면 +</span></div>
    <div className="sync-controls">
      <button aria-label="싱크 5ms 줄이기" disabled={offset<=-SYNC_LIMIT} onClick={()=>adjust.current(-1)}>−</button>
      <output>{signed(offset)}</output>
      <button aria-label="싱크 5ms 늘리기" disabled={offset>=SYNC_LIMIT} onClick={()=>adjust.current(1)}>+</button>
      <button onClick={()=>change(0)} disabled={offset===0}>초기화</button>
    </div>
    <small>± 키로 5ms씩 조절 · 아이디에 자동 저장</small>
  </section>;
}

export default function RhythmGame({mini, send, offset, practice}) {
  const latest=useRef(mini), track=useRef(null), hit=useRef(null);
  const progress=useRef(0);
  const [sound,setSound]=useState(true);
  const [beat,setBeat]=useState(-9);
  const [preview,setPreview]=useState(null);
  latest.current=mini;
  progress.current=Math.max(progress.current,mini.progress);
  const {bpm,target,maxErrors,travelMs}=mini.rhythm;
  const period=60000/bpm;
  const count=beat>=-6 && beat<0 ? Math.ceil(-beat/2) : 0;

  useEffect(()=>{
    if(sound && !mini.frozen) return startMetronome(latest,true);
  },[sound,mini.frozen]);

  useEffect(()=>{
    let frame, previous=-9;
    const draw=()=>{
      const m=latest.current, now=rhythmElapsed(m,serverNow());
      const current=Math.floor((now-m.beats[0])/period);
      if(current!==previous) {previous=current;setBeat(current);}
      const width=track.current.clientWidth;
      for(const note of track.current.querySelectorAll('.rhythm-packet')) {
        const distance=(m.beats[note.dataset.index]-now)/travelMs;
        note.style.visibility=distance>1.05 || distance<-.3 ? 'hidden' : 'visible';
        note.style.transform='translate(-50%, -50%) translateX('+(distance*width*.8)+'px)';
      }
      frame=requestAnimationFrame(draw);
    };
    draw();
    return ()=>cancelAnimationFrame(frame);
  },[period,travelMs]);

  hit.current=e=>{
    const at=eventTime(e);
    const elapsed=rhythmElapsed(mini,at)-offset;
    if(mini.frozen || elapsed<mini.beats[0]-RHYTHM_WINDOWS.BAD || progress.current>=mini.beats.length)return;
    const match=matchNote(mini.beats,progress.current,elapsed);
    progress.current=match.next;
    const timing=match.grade==='OUT'||Math.abs(match.delta)<1?'':match.delta<0?'FAST':'SLOW';
    setPreview({at, grade:match.grade, timing, progress:match.next});
    send({type:'defend',id:mini.id,value:'hit',at}).then(ok=>{
      if(!ok) {
        progress.current=latest.current.progress;
        setPreview(prev=>prev?.at===at ? null : prev);
      }
    });
  };
  useEffect(()=>{
    function keydown(e) {
      if(shortcut(e) || (practice && syncDirection(e)))return;
      e.preventDefault();
      if(!e.repeat)hit.current(e);
    }
    window.addEventListener('keydown',keydown);
    return ()=>window.removeEventListener('keydown',keydown);
  },[practice]);

  // Echo the input before the round trip. Only the server can update scores.
  const pending=preview && preview.at>(mini.lastInputAt??-Infinity);
  const feedback=pending?preview:mini.judgement;
  const visibleFrom=pending?Math.max(mini.progress,preview.progress):mini.progress;
  const key=pending?preview.at:mini.judgement?.grade==='OUT'?mini.judgement.serial:mini.lastInputAt;
  const burst=feedback && ['PERFECT','GOOD','SOSO'].includes(feedback.grade);
  return <>
    <div className="rhythm-layout">
    <div className="rhythm-play">
    <div className="rhythm-meta">
      <strong>{bpm} BPM</strong>
      <div className="beat-lights" aria-hidden="true">{[0,1,2,3].map(i=><i key={i} className={beat>=-8 && (beat+8)%4===i?'lit':''}/>)}</div>
      <button className="metro-switch" aria-pressed={sound} onClick={()=>{unlockAudio();setSound(!sound);}}>♫ 메트로놈 {sound?'켜짐':'꺼짐'}</button>
    </div>
    <div className="rhythm-gauges">
      <label>성공 목표 <b>{mini.hits} / {target}</b><div><i style={{width:mini.hits/target*100+'%'}}/></div></label>
      <label className="errors">{mini.errors===maxErrors ? '다음 실수 시 실패' : '실수 / 허용 횟수'} <b>{mini.errors} / {maxErrors}</b><div><i style={{width:mini.errors/maxErrors*100+'%'}}/></div></label>
    </div>
    <div ref={track} className={'rhythm-track'+(mini.frozen?' buffering-aura':'')}>
      <div className="catch-window"/><div className="catch-line"/>
      {mini.beats.map((_,i)=>i>=visibleFrom && <span key={i} data-index={i} className="rhythm-packet">◆</span>)}
      {burst && <div key={key} className={'note-burst'+(feedback.grade==='PERFECT'?' perfect':'')} aria-hidden="true">
        {Array.from({length:12},(_,i)=><i key={i} style={{'--angle':i*30+'deg','--reach':i%2?'42px':'60px'}}/>)}
      </div>}
    </div>
    <div className="rhythm-feedback" aria-live="polite">
      {feedback && serverNow()-feedback.at<900 ?
        <div key={key} className={'rhythm-judgement grade-'+feedback.grade.toLowerCase()}><strong>{feedback.grade}</strong><small>{feedback.timing}</small></div> :
        beat<0 && <strong key={count} className="rhythm-count">{count || '준비'}</strong>}
    </div>
    <button className="gold-button catch-button" disabled={mini.frozen}
      onPointerDown={e=>{if(e.button===0)hit.current(e);}}
      onClick={e=>{if(e.detail===0)hit.current(e);}}>캐치 · 아무 키</button>
    <p className="mini-help">{Object.entries(RHYTHM_WINDOWS).map(([grade,ms])=>grade+' ±'+ms+'ms').join(' · ')} · OUT 그 외
      {!practice && offset!==0 && <span>　싱크 {signed(offset)}</span>}</p>
    </div>
    <TrackPlayer trackId={mini.rhythm.trackId}/>
    </div>
  </>;
}
