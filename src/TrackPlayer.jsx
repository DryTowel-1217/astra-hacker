import React from 'react';
import { TRACKS } from '../shared/tracks.js';

export default function TrackPlayer({ trackId }) {
  const track = TRACKS.find(t => t.id === trackId);
  if (!track) return null;
  return <aside className="track-player">
    <span>track {track.id} · Lv. {track.minLevel}~{track.minLevel + 2}</span>
    <strong>{track.bpm} BPM</strong>
    <small>◆가 금빛 선에 닿을 때 키를 누르세요.</small>
  </aside>;
}
