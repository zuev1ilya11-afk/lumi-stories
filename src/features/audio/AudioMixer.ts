import {publicAsset} from '../../publicAsset';
import type {AudioPrefs,SceneAudioCue} from './sceneAudio';
type Channel='music'|'ambient'|'typing'|'effect';
type Voice={name:string;source:AudioBufferSourceNode;gain:GainNode};
const paths={music:'music',ambient:'ambience',typing:'effects',effect:'effects'};
export class AudioMixer {
 private context?:AudioContext;
 private voices=new Map<Channel,Voice>();
 private requests=new Map<Channel,string>();
 private buffers=new Map<string,Promise<AudioBuffer>>();
 private cue?:SceneAudioCue;
 private effectsId?:string;
 private prefs:AudioPrefs={enabled:false,music:0.22,effects:0.3};
 private typing=false;
 private visible=true;
 private active=false;
 private disposed=false;
 private generation=0;
 constructor(private factory:()=>AudioContext=()=>new AudioContext(),private load:(url:string)=>Promise<ArrayBuffer>=async(url)=>{const response=await fetch(url);if(!response.ok)throw new Error('Audio unavailable');return response.arrayBuffer();}){}
 setPreferences(prefs:AudioPrefs){this.prefs=prefs;if(!prefs.enabled){this.halt();return;}this.refresh();}
 setCue(cue:SceneAudioCue|undefined,sceneKey?:string){this.cue=cue;if(!cue){this.halt();return;}this.refresh();if(cue.effect&&sceneKey&&this.effectsId!==sceneKey&&this.ready()){this.effectsId=sceneKey;void this.play('effect',cue.effect,false);}}
 setTyping(value:boolean){this.typing=value;this.refresh();}
 setVisible(visible:boolean){this.visible=visible;if(!visible){this.halt();return;}this.refresh();}
 async unlock(){if(this.disposed||!this.prefs.enabled||!this.visible)return;try{this.context??=this.factory();await this.context.resume();if(this.disposed||!this.prefs.enabled||!this.visible)return;this.active=this.context.state==='running';this.refresh();}catch{/* Sound is optional; unsupported clients keep reading. */}}
 private ready(){return this.active&&this.visible&&this.prefs.enabled&&!!this.cue&&!!this.context&&!this.disposed;}
 private target(channel:Channel){return channel==='music'?this.prefs.music*(this.cue?.music==='home'?.45:.8):channel==='ambient'?this.prefs.effects*.75:this.prefs.effects*.65;}
 private gain(voice:Voice,level:number,time=.20){const now=this.context!.currentTime;try{voice.gain.gain.cancelScheduledValues(now);voice.gain.gain.setTargetAtTime(level,now,time);}catch{/* closed context */}}
 private fadeStop(voice:Voice){if(!this.context)return;this.gain(voice,0,.045);try{voice.source.stop(this.context.currentTime+.2);}catch{/* source already ended */}}
 private stop(channel:Channel){this.requests.delete(channel);const voice=this.voices.get(channel);if(voice){this.voices.delete(channel);this.fadeStop(voice);}}
 private halt(){this.generation++;for(const channel of ['music','ambient','typing','effect'] as const)this.stop(channel);}
 private refresh(){
  if(!this.ready())return;
  if(this.prefs.music>0&&this.cue)void this.play('music',this.cue.music,true);else this.stop('music');
  if(this.prefs.effects>0&&this.cue?.ambient)void this.play('ambient',this.cue.ambient,true);else this.stop('ambient');
  if(this.prefs.effects>0&&this.typing)void this.play('typing','typing',true);else this.stop('typing');
  if(this.prefs.effects===0)this.stop('effect');
  for(const [ch,voice] of this.voices)this.gain(voice,this.target(ch));
 }
 private async play(channel:Channel,name:string,loop:boolean){
  if(!this.ready()||this.target(channel)<=0)return;
  if(this.requests.get(channel)===name)return;
  const context=this.context!;const generation=this.generation;
  this.requests.set(channel,name);
  const path=publicAsset(`assets/audio/${paths[channel]}/${name}.m4a`);
  try{
   let buffer=this.buffers.get(path);if(!buffer){buffer=this.load(path).then(data=>context.decodeAudioData(data));this.buffers.set(path,buffer);}
   const decoded=await buffer;
   if(!this.ready()||generation!==this.generation||this.requests.get(channel)!==name)return;
   const previous=this.voices.get(channel);const source=context.createBufferSource(), gain=context.createGain();
   source.buffer=decoded;source.loop=loop;gain.gain.value=0;source.connect(gain);gain.connect(context.destination);
   const voice={name,source,gain};this.voices.set(channel,voice);this.gain(voice,this.target(channel),.07);source.start();
   if(previous)this.fadeStop(previous);
   source.onended=()=>{source.disconnect();gain.disconnect();if(this.voices.get(channel)===voice){this.voices.delete(channel);this.requests.delete(channel);}};
  }catch{this.buffers.delete(path);if(this.requests.get(channel)===name)this.requests.delete(channel);}
 }
 activate(){this.disposed=false;}
 dispose(){this.disposed=true;this.halt();this.active=false;const context=this.context;this.context=undefined;if(context)void context.close().catch(()=>undefined);this.buffers.clear();}
}
