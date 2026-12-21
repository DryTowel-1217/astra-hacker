import React, { useEffect, useState } from 'react';
import { TRACKS } from '../shared/tracks.js';
import { rhythmElapsed } from '../shared/rhythm.js';
import { serverNow } from './server-clock.js';
import { unlockAudio } from './metronome.js';

function playFile(context, buffer, latest, cueMs) {
  let source;
  const stop = () => { source?.stop(); source?.disconnect(); source = null; };
  function sync() {
    const mini = latest.current;
    const seconds = (rhythmElapsed(mini,serverNow()) - mini.notes[0].at + cueMs)/1000;
    const frozen = mini.frozen;
    if (frozen) return stop();
    if (source || seconds >= buffer.duration) return;
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start(context.currentTime + Math.max(0,-seconds), Math.max(0,seconds));
  }
  sync();
  const timer = setInterval(sync,30);
  return () => { clearInterval(timer); stop(); };
}

export default function TrackPlayer({ latest, trackId, setBacking }) {
  const song = TRACKS.find(t => t.id === trackId);
  const [mode,setMode] = useState('loading');
  useEffect(()=>{
    const controller = new AbortController();
    const {signal} = controller;
    let stop;
    async function start(){
      const context = unlockAudio();
      if(!context) return setMode('silent');
      const response = await fetch('/api/rhythm/audio/'+song.id,{signal});
      if(response.status===204) return setMode('guide');
      if(!response.ok) throw Error('Audio unavailable');
      const buffer=await context.decodeAudioData(await response.arrayBuffer());
      if(signal.aborted) return;
      const cue=Number(response.headers.get('X-Cue-Ms'));
      if(buffer.duration*1000<=cue) throw Error('Invalid cue');
      stop=playFile(context,buffer,latest,cue);
      setMode('file');
      setBacking(true);
    }
    start().catch(()=>{ if(!signal.aborted) setMode('guide'); });
    return ()=>{ controller.abort(); stop?.(); };
  },[latest,song,setBacking]);

  const status={loading:'준비 중',file:'음원 재생',guide:'연습 반주',silent:'소리 꺼짐'};
  return <aside className="track-player">
    <span>track {song.id} · Lv. {song.minLevel}~{song.minLevel+2}</span>
    <strong>{song.bpm} BPM</strong>
    <small>{status[mode]}</small>
    <div className="note-guide">
      <span><i className="lane-F"/>짧게 누르기</span>
      <span><i className="lane-J sustained"/>끝까지 누르기</span>
    </div>
  </aside>;
}
