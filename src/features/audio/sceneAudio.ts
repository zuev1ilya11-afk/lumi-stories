import type {Scene,ScenePresentation} from '../../story/schema';
export type AudioPrefs={enabled:boolean;music:number;effects:number};
export type MusicCue='home'|'last-online'|'black-roses'|'memory'|'midnight';
export type AmbientCue='rain'|'city'|'club'|'lab'|'hall'|'wind';
export type EffectCue='door'|'typing';
export type SceneAudioCue={music:MusicCue;ambient?:AmbientCue;effect?:EffectCue};
const music:Record<string,MusicCue>={'last-online':'last-online','house-of-black-roses':'black-roses','memory-for-two':'memory','midnight-pulse':'midnight'};
export const DEFAULT_AUDIO_PREFS:AudioPrefs={enabled:false,music:0.22,effects:0.30};
const levels=(x:unknown,fallback:number)=>typeof x==='number'&&Number.isFinite(x)?Math.max(0,Math.min(1,x)):fallback;
export function sanitizeAudioPrefs(value:unknown):AudioPrefs{
 const raw=(typeof value==='object'&&value!==null?value:{}) as Partial<AudioPrefs>;
 return {enabled:raw.enabled===true,music:levels(raw.music,DEFAULT_AUDIO_PREFS.music),effects:levels(raw.effects,DEFAULT_AUDIO_PREFS.effects)};
}
export function cueForScene(storyId:string,scene:Scene,p:ScenePresentation):SceneAudioCue{
 const result:SceneAudioCue={music:music[storyId]??'last-online'};
 const location=p.location?.toLowerCase()??'';
 if(p.ambient==='rain') result.ambient='rain';
 else if(/nocturne.*(танцпол|диджейск|сцена|бар)/u.test(location)) result.ambient='club';
 else if(/лаборатор|закрытый контур/u.test(location)) result.ambient='lab';
 else if(/город|улица|хансу|кампус|станция|автомобил|подъезд/u.test(location)) result.ambient='city';
 else if(/крыш|сад|ворота|крыльцо|дорога/u.test(location)) result.ambient='wind';
 else if(storyId==='house-of-black-roses'&&/холл|лестниц|галере|часовн|коридор|бал|крыло/u.test(location)) result.ambient='hall';
 if(p.sound==='door'||p.sound==='typing') result.effect=p.sound;
 // A door cue is attached to a canonical scene id, not a translated dialogue.
 else if(/(?:^|_)door_(?:open|opens|close|closes)(?:_|$)/u.test(scene.id)) result.effect='door';
 return result;
}
