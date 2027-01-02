import {describe,it,expect,vi} from 'vitest';
import {AudioMixer} from './AudioMixer';
import {DEFAULT_AUDIO_PREFS} from './sceneAudio';
const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve();};
function fixture(){
 const gains:Array<{gain:{value:number;cancelScheduledValues:ReturnType<typeof vi.fn>;setTargetAtTime:ReturnType<typeof vi.fn>}}> = [];
 const sources:Array<{start:ReturnType<typeof vi.fn>;stop:ReturnType<typeof vi.fn>;loop:boolean}> = [];
 const context={state:'running',currentTime:0,destination:{},resume:vi.fn(async()=>{}),close:vi.fn(async()=>{}),decodeAudioData:vi.fn(async()=>({})),createGain:()=>{const node={gain:{value:0,cancelScheduledValues:vi.fn(),setTargetAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};gains.push(node);return node;},createBufferSource:()=>{const src={start:vi.fn(),stop:vi.fn(),loop:false,connect:vi.fn(),disconnect:vi.fn()};sources.push(src);return src;}};
 const load=vi.fn(async()=>new ArrayBuffer(16));const mixer=new AudioMixer(()=>context as unknown as AudioContext,load);
 return{mixer,context,load,sources,gains};
}
describe('reader audio mixer',()=>{
 it('never loads audio before opt-in and a gesture',async()=>{const {mixer,load,sources}=fixture();mixer.setCue({music:'midnight',ambient:'rain'});await mixer.unlock();expect(load).not.toHaveBeenCalled();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});await flush();expect(load).not.toHaveBeenCalled();await mixer.unlock();await flush();expect(load).toHaveBeenCalledTimes(2);expect(sources.every(s=>s.start.mock.calls.length===1)).toBe(true);});
 it('does not restart unchanged music and replaces ambience across scenes',async()=>{const {mixer,load,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});mixer.setCue({music:'midnight',ambient:'rain'});await mixer.unlock();await flush();mixer.setCue({music:'midnight',ambient:'club'});await flush();expect(load).toHaveBeenCalledTimes(3);expect(sources[0].stop).not.toHaveBeenCalled();expect(sources[1].stop).toHaveBeenCalledTimes(1);mixer.setCue({music:'midnight',ambient:'club'});await flush();expect(load).toHaveBeenCalledTimes(3);});
 it('typing starts and stops independently; disabling or hiding stops all loops',async()=>{const {mixer,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});mixer.setCue({music:'last-online'});await mixer.unlock();await flush();mixer.setTyping(true);await flush();expect(sources).toHaveLength(2);mixer.setTyping(false);expect(sources[1].stop).toHaveBeenCalledTimes(1);mixer.setVisible(false);expect(sources[0].stop).toHaveBeenCalledTimes(1);mixer.setVisible(true);await flush();expect(sources).toHaveLength(3);mixer.setPreferences(DEFAULT_AUDIO_PREFS);expect(sources[2].stop).toHaveBeenCalledTimes(1);});
 it('home theme is quiet, opt-in and stops immediately when leaving menu',async()=>{const {mixer,load,sources}=fixture();mixer.setCue({music:'home'});await mixer.unlock();expect(load).not.toHaveBeenCalled();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});await mixer.unlock();await flush();expect(load).toHaveBeenCalledWith(expect.stringContaining('/music/home.m4a'));expect(sources[0].loop).toBe(true);mixer.setCue(undefined);expect(sources[0].stop).toHaveBeenCalledTimes(1);mixer.setCue({music:'home'});await flush();expect(load).toHaveBeenCalledTimes(1);expect(sources).toHaveLength(2);mixer.dispose();expect(sources[1].stop).toHaveBeenCalledTimes(1);});
 it('a stale decode cannot create sound after exit',async()=>{const {mixer,context,sources}=fixture();let release!:()=>void;context.decodeAudioData.mockImplementation(()=>new Promise(resolve=>{release=()=>resolve({});}));mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});mixer.setCue({music:'memory'});await mixer.unlock();await flush();mixer.dispose();release();await flush();expect(sources).toHaveLength(0);expect(context.close).toHaveBeenCalledTimes(1);});
});

it('catches an authored one-shot on a first gesture and never restarts it on repeated gestures',async()=>{
 const {mixer,load,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'last-online',effect:'door'},'door-scene:beat1');
 await flush();expect(load).not.toHaveBeenCalled();await mixer.unlock();await flush();
 expect(load).toHaveBeenCalledWith(expect.stringContaining('/effects/door.m4a'));
 expect(sources.filter(x=>!x.loop)).toHaveLength(1);
 await mixer.unlock();mixer.setCue({music:'last-online',effect:'door'},'door-scene:beat1');await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(1);
 mixer.setCue({music:'last-online',effect:'door'},'next-door:beat0');await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(2);
});

it('keeps quiet score but ducks at the authored focus beat while rain remains audible',async()=>{
 const {mixer,gains,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'last-online',ambient:'rain'},'a');await mixer.unlock();await flush();
 const music=gains[0].gain.setTargetAtTime.mock.calls.at(-1)![0] as number;
 const rain=gains[1].gain.setTargetAtTime.mock.calls.at(-1)![0] as number;
 expect(rain).toBeGreaterThan(music);
 mixer.setCue({music:'last-online',ambient:'rain',focus:true},'a');await flush();
 const focus=gains[0].gain.setTargetAtTime.mock.calls.at(-1)![0] as number;
 expect(focus).toBeLessThan(music);
 expect(sources).toHaveLength(2); // Changing intensity does not restart the music or weather.
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true,effects:0});await flush();
 expect(sources[1].stop).toHaveBeenCalledTimes(1);
 expect(gains[0].gain.setTargetAtTime.mock.calls.at(-1)![0]).toBeCloseTo(DEFAULT_AUDIO_PREFS.music*.8*.60);
});
it('does not start a slow one-shot after its authored beat is left',async()=>{
 const {mixer,context,sources}=fixture();let release!:()=>void;
 context.decodeAudioData.mockResolvedValueOnce({}).mockImplementationOnce(()=>new Promise(resolve=>{release=()=>resolve({});}));
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'last-online',effect:'door',effectBeat:0},'scene');await mixer.unlock();await flush();
 mixer.setCue({music:'last-online'},'scene');release();await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(0);
});
it('crossfades a new mood score without restarting it on subsequent beats, and stops tails on mute',async()=>{
 const {mixer,load,sources,gains}=fixture();
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'last-online'},'neutral');await mixer.unlock();await flush();
 mixer.setCue({music:'mood-mystery',focus:true},'reveal');await flush();
 expect(sources).toHaveLength(2);expect(sources[0].stop.mock.calls[0][0]).toBeCloseTo(.85);
 expect(gains[1].gain.setTargetAtTime.mock.calls[0][2]).toBe(.18);
 mixer.setCue({music:'mood-mystery'},'next-reveal');await flush();
 expect(load).toHaveBeenCalledTimes(2);
 expect(sources).toHaveLength(2);
 mixer.setCue({music:'mood-warm'},'support');await flush();
 expect(sources).toHaveLength(3);
 expect(sources[0].stop.mock.calls.at(-1)![0]).toBeCloseTo(.2);
 expect(sources[1].stop.mock.calls[0][0]).toBeCloseTo(.85);
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true,music:0});
 expect(sources[1].stop.mock.calls.at(-1)![0]).toBeCloseTo(.2);
 expect(sources[2].stop.mock.calls.at(-1)![0]).toBeCloseTo(.2);
});
it('does not load new mood music until explicit audio opt-in and gesture',async()=>{
 const {mixer,load,sources}=fixture();mixer.setCue({music:'mood-warm'},'support');
 await mixer.unlock();expect(load).not.toHaveBeenCalled();
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true,music:0});await mixer.unlock();await flush();
 expect(sources).toHaveLength(0);
});

it('retries a loop whose decode completed during an iOS-style context interruption',async()=>{
 const {mixer,context,sources}=fixture();const events=new EventTarget();
 Object.assign(context,{addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)});
 let release!:()=>void;
 context.decodeAudioData.mockImplementation(()=>new Promise(resolve=>{release=()=>resolve({});}));
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});mixer.setCue({music:'home'});
 await mixer.unlock();await flush();
 context.state='interrupted';events.dispatchEvent(new Event('statechange'));
 release();await flush();expect(sources).toHaveLength(0);
 context.state='running';events.dispatchEvent(new Event('statechange'));await flush();
 expect(sources).toHaveLength(1);
 await mixer.unlock();await flush();expect(sources).toHaveLength(1);
});

it('crosses indoor/outdoor rain without overlapping permanent loops and plays distinct authored foley once',async()=>{
 const {mixer,load,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'black-roses',ambient:'rain-indoor'},'rain-transition');
 await mixer.unlock();await flush();
 expect(load).toHaveBeenCalledWith(expect.stringContaining('/ambience/rain-indoor.m4a'));
 mixer.setCue({music:'black-roses',ambient:'rain',effect:'knock',effectBeat:2},'rain-transition');await flush();
 expect(load).toHaveBeenCalledWith(expect.stringContaining('/ambience/rain-v2.m4a'));
 expect(load).toHaveBeenCalledWith(expect.stringContaining('/effects/knock.m4a'));
 expect(sources[0].stop).not.toHaveBeenCalled();expect(sources[1].stop).toHaveBeenCalledTimes(1);
 const count=sources.filter(x=>!x.loop).length;
 mixer.setCue({music:'black-roses',ambient:'rain',effect:'knock',effectBeat:2},'rain-transition');await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(count);
 mixer.setCue({music:'black-roses',ambient:'rain',effect:'creak',effectBeat:3},'rain-transition');await flush();
 expect(load).toHaveBeenCalledWith(expect.stringContaining('/effects/creak.m4a'));
 expect(sources.filter(x=>!x.loop)).toHaveLength(count+1);
});

it('stops audible one-shot when leaving its beat within a scene, without restarting music',async()=>{
 const {mixer,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'memory',effect:'knock',effectBeat:0},'scene');await mixer.unlock();await flush();
 expect(sources).toHaveLength(2);expect(sources[1].loop).toBe(false);
 mixer.setCue({music:'memory'},'scene');await flush();
 expect(sources[1].stop).toHaveBeenCalledTimes(1);expect(sources[1].stop.mock.calls[0][0]).toBeCloseTo(.04);
 expect(sources[0].stop).not.toHaveBeenCalled();expect(sources).toHaveLength(2);
 await mixer.unlock();mixer.setCue({music:'memory'},'another-scene');await flush();
 expect(sources).toHaveLength(2);expect(sources[0].stop).not.toHaveBeenCalled();
});
it('same effect on two genuinely authored adjacent beats plays once per event and never carries over',async()=>{
 const {mixer,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'memory',effect:'chime',effectBeat:1},'scene');await mixer.unlock();await flush();
 mixer.setCue({music:'memory',effect:'chime',effectBeat:1},'scene');await flush();expect(sources).toHaveLength(2);
 mixer.setCue({music:'memory',effect:'chime',effectBeat:2},'scene');await flush();
 expect(sources[1].stop).toHaveBeenCalledTimes(1);expect(sources.filter(x=>!x.loop)).toHaveLength(2);
 mixer.setCue({music:'memory'},'scene');await flush();expect(sources[2].stop).toHaveBeenCalledTimes(1);
 expect(sources[0].stop).not.toHaveBeenCalled();
});
it('rapid navigation cancels prior decode even when adjacent event names match',async()=>{
 const {mixer,context,sources}=fixture();let release!:()=>void;
 context.decodeAudioData.mockResolvedValueOnce({}).mockImplementationOnce(()=>new Promise(resolve=>{release=()=>resolve({});}));
 mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 mixer.setCue({music:'memory',effect:'knock',effectBeat:1},'scene');await mixer.unlock();await flush();
 mixer.setCue({music:'memory',effect:'knock',effectBeat:2},'scene');
 mixer.setCue({music:'memory'},'scene');release();await flush();
 expect(sources).toHaveLength(1);expect(sources[0].loop).toBe(true);expect(sources[0].stop).not.toHaveBeenCalled();
});
it('page interruption or mute cannot retrigger a consumed event on return; canonical screen reread gets a new event once',async()=>{
 const {mixer,sources}=fixture();mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});
 const cue={music:'memory',effect:'phone',effectBeat:0} as const;
 mixer.setCue(cue,'e:scene');await mixer.unlock();await flush();
 mixer.setVisible(false);mixer.setVisible(true);await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(1);
 mixer.setPreferences(DEFAULT_AUDIO_PREFS);mixer.setPreferences({...DEFAULT_AUDIO_PREFS,enabled:true});await mixer.unlock();await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(1);
 mixer.clearScreen();mixer.setCue(cue,'e:scene');await mixer.unlock();await flush();
 expect(sources.filter(x=>!x.loop)).toHaveLength(2);
 mixer.setCue(cue,'e:scene');await flush();expect(sources.filter(x=>!x.loop)).toHaveLength(2);
});
