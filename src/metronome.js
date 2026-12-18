import { rhythmElapsed } from '../shared/rhythm.js';
import { serverNow } from './server-clock.js';

let context;
export function unlockAudio() {
  if (!window.AudioContext) return;
  try {
    context ??= new AudioContext({latencyHint:'interactive'});
    if (context.state === 'suspended') context.resume().catch(()=>{});
  } catch { /* The visual beat remains available without an audio device. */ }
}

// Schedule clicks on the audio clock. Frames and network updates can arrive
// irregularly, so neither is responsible for the sound's actual start time.
export function startMetronome(latest) {
  const scheduled = new Set();
  let lastBeat = -9;
  function schedule() {
    if (context?.state !== 'running') return;
    const mini = latest.current;
    const period = 60000 / mini.rhythm.bpm;
    const time = rhythmElapsed(mini, serverNow()) - mini.beats[0];
    const latency = 1000 * ((context.baseLatency || 0) + (context.outputLatency || 0));
    const first = Math.max(-8, lastBeat + 1, Math.ceil((time - 10) / period));
    for (let i=first; i*period <= time + latency + 130; i++) {
      const at = context.currentTime + Math.max(0, i*period - time - latency) / 1000;
      const tone = context.createOscillator(), volume = context.createGain();
      tone.frequency.value = i % 4 === 0 ? 1320 : 880;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(i % 4 === 0 ? 0.17 : 0.095, at+0.002);
      volume.gain.exponentialRampToValueAtTime(0.0001, at+0.046);
      tone.connect(volume).connect(context.destination);
      scheduled.add(tone);
      tone.onended=()=>{ scheduled.delete(tone); tone.disconnect(); volume.disconnect(); };
      tone.start(at); tone.stop(at+0.05);
      lastBeat=i;
    }
  }
  schedule();
  const timer=setInterval(schedule,35);
  return ()=>{ clearInterval(timer); for(const tone of scheduled)tone.stop(); };
}
