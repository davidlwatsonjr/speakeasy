
import { planMorse, type MorseTiming } from './timing';
let audioContext:AudioContext|undefined;
let generation=0;
const active=new Set<OscillatorNode>();
export function stopTrainingAudio():void{
  generation++;
  for(const oscillator of active){try{oscillator.stop()}catch{/* already completed */}}
  active.clear();
}
/** Schedule with AudioContext clock, not setInterval. Returns a cancellable,
 * deterministic duration. Promise resolves after scheduling (not after playback). */
export async function scheduleTrainingAudio(message:string,settings:MorseTiming):Promise<number>{
  stopTrainingAudio();
  const ownGeneration=generation;
  const plan=planMorse(message,settings.characterWpm,settings.effectiveWpm);
  if(!plan.events.length)return 0;
  const AudioContextCtor=window.AudioContext;
  if(!AudioContextCtor)throw new Error('This browser does not support Web Audio');
  audioContext??=new AudioContextCtor();
  if(audioContext.state==='suspended')await audioContext.resume();
  if(ownGeneration!==generation)return 0;
  const start=audioContext.currentTime+0.04;
  const volume=Math.max(0,Math.min(100,settings.volume))*0.0014;
  const pitch=Math.max(300,Math.min(1000,settings.frequency));
  for(const event of plan.events){
    const oscillator=audioContext.createOscillator();
    const envelope=audioContext.createGain();
    const begin=start+event.startMs/1000;
    const end=begin+event.durationMs/1000;
    const attack=Math.min(0.005,event.durationMs/1000/5);
    oscillator.type='sine';
    oscillator.frequency.setValueAtTime(pitch,begin);
    envelope.gain.setValueAtTime(0,begin);
    envelope.gain.linearRampToValueAtTime(volume,begin+attack);
    envelope.gain.setValueAtTime(volume,Math.max(begin+attack,end-attack));
    envelope.gain.linearRampToValueAtTime(0,end);
    oscillator.connect(envelope);
    envelope.connect(audioContext.destination);
    oscillator.onended=()=>{
      active.delete(oscillator);oscillator.disconnect();envelope.disconnect();
    };
    active.add(oscillator);
    oscillator.start(begin);
    oscillator.stop(end+0.01);
  }
  return plan.durationMs+40;
}
