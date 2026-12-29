import {publicAsset} from '../../publicAsset';
import type {AudioPrefs,SceneAudioCue,AmbientCue} from './sceneAudio';
type Channel='music'|'ambient'|'typing'|'effect';
type Voice={name:string;source:AudioBufferSourceNode;gain:GainNode;request:PlaybackRequest};
type PlaybackRequest={name:string};
const paths={music:'music',ambient:'ambience',typing:'effects',effect:'effects'};
// Original ambience recordings are peak-normalized but quieter on average
// than the melodic tracks; this mix compensates while retaining user volume.
const ambientLevels:Record<AmbientCue,number>={rain:1.35,'rain-indoor':.85,city:1.1,club:1.25,lab:.86,hall:1.2,wind:1.2,cafe:1.12,tram:1.1,cinema:1.04,room:.7,fireplace:1.17};
export class AudioMixer {
 private context?:AudioContext;
 private output?:DynamicsCompressorNode;
 private voices=new Map<Channel,Voice>();
 private retiringMusic=new Set<Voice>();
 private requests=new Map<Channel,PlaybackRequest>();
 private buffers=new Map<string,Promise<AudioBuffer>>();
 private cue?:SceneAudioCue;
 private sceneKey?:string;
 private effectsId?:string;
 private prefs:AudioPrefs={enabled:false,music:0.22,effects:0.3};
 private typing=false;
 private visible=true;
 private active=false;
 private disposed=false;
 private generation=0;
 constructor(private factory:()=>AudioContext=()=>new AudioContext(),private load:(url:string)=>Promise<ArrayBuffer>=async(url)=>{const response=await fetch(url);if(!response.ok)throw new Error('Audio unavailable');return response.arrayBuffer();}){}
 setPreferences(prefs:AudioPrefs){this.prefs=prefs;if(!prefs.enabled){this.halt();return;}this.refresh();}
 setCue(cue:SceneAudioCue|undefined,sceneKey?:string){
  const previousKey=this.sceneKey,previousEffect=this.effectKey();
  this.cue=cue;this.sceneKey=sceneKey;
  if(!cue){this.halt();return;}
  // The event belongs to the exact authored beat. Stop the old voice AND
  // invalidate pending decode on any event/scene boundary, even when the
  // next beat is in the same scene. Music and real ambience are independent.
  if(previousKey!==sceneKey||previousEffect!==this.effectKey())this.stop('effect');
  this.refresh();
 }
 setTyping(value:boolean){this.typing=value;this.refresh();}
 setVisible(visible:boolean){this.visible=visible;if(!visible){this.halt();return;}this.refresh();}
 async unlock(){
  if(this.disposed||!this.prefs.enabled||!this.visible)return;
  try{
   if(!this.context){
    this.context=this.factory();
    const context=this.context;
    // WebKit can interrupt a running audio context when Telegram backgrounds.
    // Recovery must retry pending loop requests, without requesting autoplay.
    context.addEventListener?.('statechange',()=>{
     if(this.context!==context||this.disposed)return;
     this.active=context.state==='running';
     this.refresh();
    });
    // Bound the combined output from multiple layers, including at 100%.
    if(typeof this.context.createDynamicsCompressor==='function'){
     this.output=this.context.createDynamicsCompressor();
     this.output.threshold.value=-8;this.output.knee.value=8;this.output.ratio.value=8;this.output.attack.value=.004;this.output.release.value=.25;
     this.output.connect(this.context.destination);
    }
   }
   if(this.context.state!=='running')await this.context.resume();
   if(this.disposed||!this.prefs.enabled||!this.visible)return;
   this.active=this.context.state==='running';this.refresh();
  }catch{/* Sound is optional; unsupported clients keep reading. */}
 }
 private ready(){return this.active&&this.visible&&this.prefs.enabled&&!!this.cue&&this.context?.state==='running'&&!this.disposed;}
 private effectKey(){return this.cue?.effect&&this.sceneKey?`${this.sceneKey}:${this.cue.effect}:${this.cue.effectBeat??'scene'}`:undefined;}
 private target(channel:Channel){
  if(channel==='music'){
   if(this.cue?.music==='home')return this.prefs.music*.45;
   const underlay=this.prefs.effects>0&&(this.cue?.ambient||this.cue?.effect||this.typing) ? .78 : 1;
   const moodLevel=this.cue?.music.startsWith('mood-') ? .90 : 1;
   return this.prefs.music*.8*underlay*(this.cue?.focus ? .60 : 1)*moodLevel;
  }
  if(channel==='ambient')return Math.min(1,this.prefs.effects*(this.cue?.ambient?ambientLevels[this.cue.ambient]:1));
  return Math.min(1,this.prefs.effects*(channel==='typing'?1.45:1.12));
 }
 private gain(voice:Voice,level:number,time=.20){const now=this.context!.currentTime;try{voice.gain.gain.cancelScheduledValues(now);voice.gain.gain.setTargetAtTime(level,now,time);}catch{/* closed context */}}
 private fadeStop(voice:Voice,gentle=false){if(!this.context)return;this.gain(voice,0,gentle ? .18 : .045);try{voice.source.stop(this.context.currentTime+(gentle ? .85 : .2));}catch{/* source already ended */}}
 private stopRetiringMusic(){for(const old of this.retiringMusic)this.fadeStop(old);this.retiringMusic.clear();}
 private stop(channel:Channel){if(channel==='music')this.stopRetiringMusic();this.requests.delete(channel);const voice=this.voices.get(channel);if(voice){this.voices.delete(channel);if(channel==='effect'||channel==='typing'){this.gain(voice,0,.01);try{voice.source.stop(this.context!.currentTime+.04);}catch{/* already ended */}}else this.fadeStop(voice);}}
 private halt(){this.generation++;for(const channel of ['music','ambient','typing','effect'] as const)this.stop(channel);}
 private refresh(){
  if(!this.ready())return;
  if(this.prefs.music>0&&this.cue)void this.play('music',this.cue.music,true);else this.stop('music');
  if(this.prefs.effects>0&&this.cue?.ambient)void this.play('ambient',this.cue.ambient,true);else this.stop('ambient');
  if(this.prefs.effects>0&&this.typing)void this.play('typing','typing',true);else this.stop('typing');
  if(this.prefs.effects===0)this.stop('effect');
  else {
   const key=this.effectKey();
   if(key&&this.cue?.effect&&this.effectsId!==key){
    this.effectsId=key;
    void this.play('effect',this.cue.effect,false,true);
   }
  }
  for(const [ch,voice] of this.voices)this.gain(voice,this.target(ch));
 }
 private async play(channel:Channel,name:string,loop:boolean,force=false){
  if(!this.ready()||this.target(channel)<=0)return;
  if(!force&&this.requests.get(channel)?.name===name)return;
  const context=this.context!;const generation=this.generation;
  const request:PlaybackRequest={name};this.requests.set(channel,request);
  // Fingerprinted rain asset avoids serving the old cached foley after update.
  const assetName=channel==='ambient'&&name==='rain'?'rain-v2':name;
  const path=publicAsset(`assets/audio/${paths[channel]}/${assetName}.m4a`);
  try{
   let buffer=this.buffers.get(path);if(!buffer){buffer=this.load(path).then(data=>context.decodeAudioData(data));this.buffers.set(path,buffer);}
   const decoded=await buffer;
   if(generation!==this.generation||this.requests.get(channel)!==request)return;
   if(!this.ready()){this.requests.delete(channel);return;}
   const previous=this.voices.get(channel);const source=context.createBufferSource(), gain=context.createGain();
   source.buffer=decoded;source.loop=loop;gain.gain.value=0;source.connect(gain);gain.connect(this.output??context.destination);
   const voice={name,source,gain,request};this.voices.set(channel,voice);this.gain(voice,this.target(channel),channel==='music'&&previous ? .18 : .07);source.start();
   if(previous){
    if(channel==='music'){this.stopRetiringMusic();this.retiringMusic.add(previous);this.fadeStop(previous,true);}
    else this.fadeStop(previous);
   }
   source.onended=()=>{this.retiringMusic.delete(voice);source.disconnect();gain.disconnect();if(this.voices.get(channel)===voice){this.voices.delete(channel);if(this.requests.get(channel)===request)this.requests.delete(channel);}};
  }catch{this.buffers.delete(path);if(this.requests.get(channel)===request)this.requests.delete(channel);}
 }
 // Screen changes silence all previous cues; keep the unlocked context
 // for the next screen. One-shots and typing never carry across routes.
 clearScreen(){this.cue=undefined;this.sceneKey=undefined;this.effectsId=undefined;this.typing=false;this.halt();}
 activate(){this.disposed=false;}
 dispose(){this.disposed=true;this.halt();this.active=false;const context=this.context;this.context=undefined;this.output?.disconnect();this.output=undefined;if(context)void context.close().catch(()=>undefined);this.buffers.clear();}
}
