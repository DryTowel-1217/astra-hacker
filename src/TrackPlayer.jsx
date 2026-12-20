import React from 'react';
import { TRACKS } from '../shared/tracks.js';

export default function TrackPlayer({trackId}) {
  const song = TRACKS.find(track => track.id === trackId);
  if (!song) return null;
  return <aside className="track-player">
    <span>TRACK {String(song.id).padStart(2,'0')}　/　{song.bpm} BPM</span>
    <strong>{song.title}</strong>
    <small>{song.artist}</small>
    <small>메트로놈에 맞춰 ◆가 금빛 선에 닿을 때 눌러 주세요.</small>
  </aside>;
}
