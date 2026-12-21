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
export function startMetronome(latest, click, guideNotes) {
  const scheduled = new Set();
  let lastBeat = -9, lastNote = -1;
  function pulse(at, frequency, gain, drum = false, length = 0.046) {
    const tone = context.createOscillator(), volume = context.createGain();
    tone.frequency.setValueAtTime(frequency,at);
    if (drum) tone.frequency.exponentialRampToValueAtTime(70,at+0.045);
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(gain, at+0.002);
    volume.gain.exponentialRampToValueAtTime(0.0001, at+length);
    tone.connect(volume).connect(context.destination);
    scheduled.add(tone);
    tone.onended=()=>{ scheduled.delete(tone); tone.disconnect(); volume.disconnect(); };
    tone.start(at); tone.stop(at+length+0.005);
  }
  function schedule() {
    if (context?.state !== 'running') return;
    const mini = latest.current;
    const period = 60000 / mini.rhythm.bpm;
    const time = rhythmElapsed(mini, serverNow()) - mini.notes[0].at;
    const latency = 1000 * ((context.baseLatency || 0) + (context.outputLatency || 0));
    const {trackId}=mini.rhythm;
    const root=110 * 2 ** ([0,2,5,7,4,-2,3,9,0,5][trackId-1]/12);
    const bass=beat=>root * 2 ** ([0,-5,-3,-7,0,-3,2,-5][Math.floor(beat/4)%8]/12);
    const first = Math.max(-8, lastBeat + 1, Math.ceil((time - 10) / period));
    for (let i=first; i*period <= time + latency + 130; i++) {
      const at = context.currentTime + Math.max(0, i*period - time - latency) / 1000;
      if(click) pulse(at, i % 4 === 0 ? 1320 : 880, i % 4 === 0 ? 0.17 : 0.095);
      if(guideNotes && i>=0) {
        pulse(at,bass(i),0.13,false,period*0.0015);
        if(i%2===0) pulse(at,170,0.18,true);
      }
      lastBeat=i;
    }
    // Original practice accompaniment: lane-specific pitches follow the
    // chart and sustained tones mirror the duration of held bars.
    if (guideNotes) {
      for (let i=lastNote+1;i<mini.notes.length;i++) {
        const delay=mini.notes[i].at-mini.notes[0].at-time-latency;
        if (delay>130) break;
        if (delay>=-10) {
          const note=mini.notes[i];
          const beat=Math.round((note.at-mini.notes[0].at)/period*2)/2;
          const pitch=bass(beat)*(note.lane==='F'?3:4);
          const at=context.currentTime+Math.max(delay,0)/1000;
          pulse(at,pitch,0.11,false,note.duration?note.duration/1000+0.15:0.18);
          pulse(at,pitch*2,0.035,false,0.1);
        }
        lastNote=i;
      }
    }
  }
  schedule();
  const timer=setInterval(schedule,35);
  return ()=>{ clearInterval(timer); for(const tone of scheduled)tone.stop(); };
}
