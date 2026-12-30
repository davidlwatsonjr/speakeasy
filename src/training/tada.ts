/** Original synthesized fanfare: a short pickup chord, then a held one. No audio files, so it works offline. */
export interface Note {frequency:number;startMs:number;durationMs:number}
const PICKUP=[392,493.88,587.33];
const HELD=[523.25,659.25,783.99,1046.5];
const SPARKLE=[1318.51,1567.98,2093];
export function planTada(unlocked=false):Note[]{
  return [
    ...PICKUP.map(frequency=>({frequency,startMs:0,durationMs:130})),
    ...HELD.map(frequency=>({frequency,startMs:170,durationMs:950})),
    ...(unlocked?SPARKLE.map((frequency,i)=>({frequency,startMs:520+i*130,durationMs:420})):[])
  ];
}
let context:AudioContext|undefined;
/** Call from a click or key press: browsers only let audio start from a user gesture. */
export function primeTada():void{
  try{
    if(!window.AudioContext)return;
    context??=new window.AudioContext();
    if(context.state==='suspended')void context.resume().catch(()=>{});
  }catch{/* the sound is a bonus; results still appear */}
}
export function playTada(volume:number,unlocked=false):void{
  primeTada();
  const level=Math.max(0,Math.min(100,volume))/100*.05;
  if(!context||!level)return;
  const tone=context.createBiquadFilter();
  tone.type='lowpass';tone.frequency.value=3200;tone.connect(context.destination);
  const start=context.currentTime+.04;
  for(const note of planTada(unlocked)){
    const oscillator=context.createOscillator(),envelope=context.createGain();
    const begin=start+note.startMs/1000,end=begin+note.durationMs/1000;
    oscillator.type='sawtooth';oscillator.frequency.value=note.frequency;
    envelope.gain.setValueAtTime(0,begin);
    envelope.gain.linearRampToValueAtTime(level,begin+.015);
    envelope.gain.linearRampToValueAtTime(level*.6,begin+(end-begin)*.5);
    envelope.gain.linearRampToValueAtTime(0,end);
    oscillator.connect(envelope);envelope.connect(tone);
    oscillator.onended=()=>{oscillator.disconnect();envelope.disconnect();};
    oscillator.start(begin);oscillator.stop(end+.02);
  }
}
