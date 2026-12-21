import TrackPlayer from './TrackPlayer.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { DEFAULT_SPEED, MIN_SPEED, MAX_SPEED, stepSpeed, speedDirection, scrollDuration } from './note-speed.js';
import { eventTime, serverNow } from './server-clock.js';
import { startMetronome, unlockAudio } from './metronome.js';
import { LANES, applyRhythmInput, rhythmElapsed, RHYTHM_WINDOWS, SYNC_LIMIT, SYNC_STEP } from '../shared/rhythm.js';

const signed = ms => (ms>0?'+':'') + ms + ' ms';
function shortcut(e) {
  return e.ctrlKey || e.metaKey || e.altKey || e.target.isContentEditable ||
    /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) ||
    ['Shift','Control','Alt','Meta','Tab','Escape','CapsLock','NumLock','ScrollLock'].includes(e.key) ||
    /^F\d+$/.test(e.key);
}

export function RhythmSpeed({tenths,setTenths}) {
  useEffect(()=>{
    function keydown(e) {
      const dir=speedDirection(e);
      if (!dir || shortcut(e)) return;
      e.preventDefault();
      if (!e.repeat) setTenths(value=>stepSpeed(value,dir));
    }
    window.addEventListener('keydown',keydown);
    return ()=>window.removeEventListener('keydown',keydown);
  },[setTenths]);
  return <section className="speed-panel" aria-label="노트 배속 설정">
    <div className="speed-heading"><strong>노트 배속</strong><small>+ / − 키로 0.1씩</small></div>
    <div className="sync-controls">
      <button aria-label="배속 0.1 줄이기" disabled={tenths<=MIN_SPEED} onClick={()=>setTenths(value=>stepSpeed(value,-1))}>−</button>
      <output aria-label="노트 배속">{(tenths/10).toFixed(1)}×</output>
      <button aria-label="배속 0.1 늘리기" disabled={tenths>=MAX_SPEED} onClick={()=>setTenths(value=>stepSpeed(value,1))}>+</button>
      <button aria-label="배속 초기화" onClick={()=>setTenths(DEFAULT_SPEED)} disabled={tenths===DEFAULT_SPEED}>초기화</button>
    </div>
  </section>;
}

export function RhythmSync({offset, change}) {
  const adjust = direction => change(Math.min(SYNC_LIMIT, Math.max(-SYNC_LIMIT, offset + direction*SYNC_STEP)));
  return <section className="sync-panel" aria-label="판정 싱크 설정">
    <div><strong>판정 싱크</strong><span>FAST가 많으면 −　·　SLOW가 많으면 +</span></div>
    <div className="sync-controls">
      <button aria-label="싱크 5ms 줄이기" disabled={offset<=-SYNC_LIMIT} onClick={()=>adjust(-1)}>−</button>
      <output>{signed(offset)}</output>
      <button aria-label="싱크 5ms 늘리기" disabled={offset>=SYNC_LIMIT} onClick={()=>adjust(1)}>+</button>
      <button onClick={()=>change(0)} disabled={offset===0}>초기화</button>
    </div>
    <small>화면 버튼으로 5ms씩 조절 · 아이디에 자동 저장</small>
  </section>;
}

function previewInputs(mini,inputs,offset) {
  if(!inputs.length) return mini;
  const lanes={F:{...mini.lanes.F}, J:{...mini.lanes.J}};
  const copy={...mini,lanes,offsetMs:offset};
  for(const event of inputs){
    if(event.at > (mini.lastInputAt ?? -Infinity)) applyRhythmInput(copy,event,event.at);
  }
  return copy;
}

export default function RhythmGame({mini, send, offset, practice, levelLabel, noteSpeed}) {
  const latest=useRef(mini), track=useRef(null), press=useRef(null);
  const held=useRef(new Map()), lastStamp=useRef(0);
  const [inputs,setInputs]=useState([]);
  const [sound,setSound]=useState(true);
  const [backing,setBacking]=useState(false);
  const [beat,setBeat]=useState(-20);
  latest.current=mini;
  const {bpm,target,maxErrors,travelMs}=mini.rhythm;
  const period=60000/bpm;
  const scrollMs=scrollDuration(travelMs,noteSpeed.tenths);
  const count=beat>=-6 && beat<0 ? Math.ceil(-beat/2) : 0;
  const preview=previewInputs(mini,inputs,offset);
  const feedback=preview.judgement;
  const burst=feedback && !['BAD','OUT'].includes(feedback.grade);

  useEffect(()=>{
    if(!mini.frozen) return startMetronome(latest,sound,!backing);
  },[sound,mini.frozen,backing]);

  useEffect(()=>{
    const surface=track.current;
    if(surface.getBoundingClientRect().bottom>window.innerHeight) surface.scrollIntoView({block:'nearest'});
  },[]);

  useEffect(()=>{
    const surface=track.current;
    let frame, previous;
    function draw(){
      const m=latest.current, now=rhythmElapsed(m,serverNow());
      const phase=(now-m.notes[0].at)/period;
      const current=Math.floor(phase);
      if(current!==previous) {previous=current;setBeat(current);}
      const height=surface.clientHeight;
      const speed=height/scrollMs;
      surface.style.setProperty('--grid-offset', ((phase%1+1)%1)*period*speed+'px');
      for(const bar of surface.querySelectorAll('[data-note]')) {
        const note=m.notes[bar.dataset.note];
        const head=(now-note.at)*speed;
        const tail=head-note.duration*speed;
        const holding=bar.classList.contains('holding');
        // The leading edge sticks to the judgement line while the tail falls.
        const y=holding ? Math.min(0,head) : head;
        const visible=head>=-height-12 && (holding ? tail<=0 : head<40);
        bar.style.visibility=visible?'visible':'hidden';
        if(!visible) continue;
        bar.style.height=(y-tail+12)+'px';
        bar.style.transform='translate3d(0,'+y+'px,0)';
      }
      frame=requestAnimationFrame(draw);
    }
    draw();
    return ()=>cancelAnimationFrame(frame);
  },[period,scrollMs]);

  press.current=(lane,source,down,e)=>{
    const keys=held.current;
    if(down ? keys.has(lane) : keys.get(lane)!==source)return;
    const at=Math.max(lastStamp.current+0.001,eventTime(e));
    if(down && (mini.frozen || rhythmElapsed(mini,at)-offset<mini.notes[0].at-RHYTHM_WINDOWS.BAD))return;
    lastStamp.current=at;
    if(down) keys.set(lane,source);
    else keys.delete(lane);
    const input={type:'defend',id:mini.id,value:down?'hit':'release',lane,at};
    setInputs(list=>[...list,input]);
    send(input).then(()=>setInputs(list=>list.filter(item=>item!==input)));
  };
  useEffect(()=>{
    function keyboard(e){
      const lane=e.code==='KeyF'?'F':e.code==='KeyJ'?'J':null;
      if(!lane || (e.type==='keydown' && shortcut(e)))return;
      e.preventDefault();
      if(!e.repeat) press.current(lane,'key',e.type==='keydown',e);
    }
    function releaseAll(e){
      for(const [lane,source] of held.current) press.current(lane,source,false,e);
    }
    window.addEventListener('keydown',keyboard);
    window.addEventListener('keyup',keyboard);
    window.addEventListener('blur',releaseAll);
    return ()=>{
      window.removeEventListener('keydown',keyboard);
      window.removeEventListener('keyup',keyboard);
      window.removeEventListener('blur',releaseAll);
    };
  },[]);

  return <div className="rhythm-layout">
    <div className="rhythm-info">
      <div className="mini-heading"><div><span className="eyebrow">PLAY / {levelLabel || 'Lv. '+(mini.level+1)}</span><h2>리듬 캐치</h2></div></div>
      <p className="rhythm-guide">금빛 선에 맞춰 <b>F</b> 또는 <b>J</b>를 누르세요.<br/>긴 막대는 끝까지 꾹 누르세요.</p>
      <div className="rhythm-gauges">
        <label>성공 목표 <b>{mini.hits} / {target}</b><div><i style={{width:mini.hits/target*100+'%'}}/></div></label>
        <label className="errors">{mini.errors===maxErrors ? '다음 실수 시 실패' : '실수 / 허용 횟수'} <b>{mini.errors} / {maxErrors}</b><div><i style={{width:mini.errors/maxErrors*100+'%'}}/></div></label>
      </div>
      <div className="rhythm-feedback" aria-live="polite">
        {mini.frozen ? <strong className="buffering-active">버퍼링 · {mini.freezeSeconds.toFixed(1)}초</strong> :
          feedback && serverNow()-feedback.at<900 ?
            <div key={feedback.serial} className={'rhythm-judgement grade-'+feedback.grade.toLowerCase()}><strong>{feedback.grade}</strong><small>{feedback.timing}</small></div> :
            <span className="beat-lights" aria-hidden="true">{[0,1,2,3].map(i=><i key={i} className={(beat+20)%4===i?'lit':''}/>)}</span>}
      </div>
      <button className="metro-switch" aria-pressed={sound} onClick={()=>{unlockAudio();setSound(!sound);}}>♫ 메트로놈 {sound?'켜짐':'꺼짐'}</button>
      {!practice && offset!==0 && <small>　싱크 {signed(offset)}</small>}
    </div>
    <div className={'rhythm-stage'+(mini.frozen?' buffering-aura':'')}>
      <div ref={track} className="rhythm-track" style={{'--grid-size':100*period/scrollMs+'%'}}>
        {LANES.map(lane=>{
          const {next,hold,down}=preview.lanes[lane];
          return <div key={lane} className={'note-lane lane-'+lane+(down?' pressed':'')} data-lane={lane}>
            {mini.notes.map((note,i)=>note.lane===lane && (i>=next || hold?.index===i) &&
              <span key={i} data-note={i} className={'rhythm-bar'+(note.duration?' long':'')+(hold?.index===i?' holding':'')}/>)}
            {burst && feedback.lane===lane && <div key={feedback.serial} className={'note-burst'+(feedback.grade==='PERFECT'?' perfect':'')} aria-hidden="true">
              {Array.from({length:12},(_,i)=><i key={i} style={{'--angle':i*30+'deg','--reach':i%2?'34px':'48px'}}/>)}
            </div>}
          </div>;
        })}
        {beat<0 && <strong key={count} className="rhythm-count">{count || '준비'}</strong>}
      </div>
      <div className="catch-line"/>
      <div className="lane-keys">
        {LANES.map(lane=><button key={lane} className={'lane-'+lane} aria-label={lane+' 레인'} aria-pressed={preview.lanes[lane].down}
          onPointerDown={e=>{
            if(e.button!==0)return;
            e.currentTarget.setPointerCapture(e.pointerId);
            press.current(lane,e.pointerId,true,e);
          }}
          onPointerUp={e=>press.current(lane,e.pointerId,false,e)}
          onLostPointerCapture={e=>press.current(lane,e.pointerId,false,e)}
          onContextMenu={e=>e.preventDefault()}>{lane}</button>)}
      </div>
    </div>
    <div className="rhythm-details">
      <RhythmSpeed {...noteSpeed}/>
      <TrackPlayer latest={latest} trackId={mini.rhythm.trackId} setBacking={setBacking}/>
      <div className="grade-guide">
        {Object.entries(RHYTHM_WINDOWS).map(([grade,ms])=><div key={grade} className={'grade-'+grade.toLowerCase()}><b>{grade}</b><span>±{ms} ms</span></div>)}
        <div className="grade-out"><b>OUT</b><span>범위 밖</span></div>
      </div>
    </div>
  </div>;
}
