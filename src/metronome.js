import { rhythmElapsed } from '../shared/rhythm.js';
import { serverNow } from './server-clock.js';

let context;
export function unlockAudio() {
  if (!window.AudioContext) return;
  try {
    context ??= new AudioContext({latencyHint:'interactive'});
    if (context.state === 'suspended') context.resume().catch(()=>{});
    return context;
  } catch { /* The visual beat remains available without an audio device. */ }
}

// Schedule clicks on the audio clock. Frames and network updates can arrive
// irregularly, so neither is responsible for the sound's actual start time.
export function startMetronome(latest, guideNotes) {
  const scheduled = new Set();
  let lastBeat = -9, lastNote = -1;
  function pulse(at, frequency, gain, drum = false) {
    const tone = context.createOscillator(), volume = context.createGain();
    tone.frequency.setValueAtTime(frequency,at);
    if (drum) tone.frequency.exponentialRampToValueAtTime(70,at+0.045);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(gain, at+0.002);
    volume.gain.exponentialRampToValueAtTime(0.0001, at+0.046);
    tone.connect(volume).connect(context.destination);
    scheduled.add(tone);
    tone.onended=()=>{ scheduled.delete(tone); tone.disconnect(); volume.disconnect(); };
    tone.start(at); tone.stop(at+0.05);
  }
  function schedule() {
    if (context?.state !== 'running') return;
    const mini = latest.current;
    const period = 60000 / mini.rhythm.bpm;
    const time = rhythmElapsed(mini, serverNow()) - mini.beats[0];
    const latency = 1000 * ((context.baseLatency || 0) + (context.outputLatency || 0));
    const first = Math.max(-8, lastBeat + 1, Math.ceil((time - 10) / period));
    for (let i=first; i*period <= time + latency + 130; i++) {
      const at = context.currentTime + Math.max(0, i*period - time - latency) / 1000;
      pulse(at, i % 4 === 0 ? 1320 : 880, i % 4 === 0 ? 0.17 : 0.095);
      lastBeat=i;
    }
    // If the song can't play, mark the actual chart (including offbeats)
    // with a separate low percussion sound.
    if (guideNotes) {
      for (let i=lastNote+1;i<mini.beats.length;i++) {
        const delay=mini.beats[i]-mini.beats[0]-time-latency;
        if (delay>130) break;
        if (delay>=-10) pulse(context.currentTime+Math.max(delay,0)/1000,240,0.28,true);
        lastNote=i;
      }
    }
  }
  schedule();
  const timer=setInterval(schedule,35);
  return ()=>{ clearInterval(timer); for(const tone of scheduled)tone.stop(); };
}
