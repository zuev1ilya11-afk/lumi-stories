import type {Scene,ScenePresentation} from '../../story/schema';
import {musicMood,type SceneMood} from './sceneMood';
import lastOnline from './authored/last-online.json';
import roses from './authored/house-of-black-roses.json';
import memory from './authored/memory-for-two.json';
import pulse from './authored/midnight-pulse.json';
import whiteNoise from './authored/white-noise.json';
export type AudioPrefs={enabled:boolean;music:number;effects:number};
export type MusicCue='home'|'last-online'|'black-roses'|'memory'|'midnight'|SceneMood;
export type AmbientCue='rain'|'rain-indoor'|'city'|'club'|'lab'|'hall'|'wind'|'cafe'|'tram'|'cinema'|'room'|'fireplace';
export type EffectCue='door'|'typing'|'phone'|'glass'|'knock'|'knock-once'|'knock-triple'|'glass-knock'|'creak'|'footstep'|'tick'|'doorbell'|'clock-alarm'|'clock-crackle'|'click'|'thud'|'chime'|'chime-double'|'clatter'|'glass-thud'|'door-footsteps';
export type SceneAudioCue={music:MusicCue;ambient?:AmbientCue;effect?:EffectCue;effectBeat?:number;focus?:boolean};
export type AuthoredAudioCorrection={ambient?:AmbientCue|null;ambientBeats?:Readonly<Record<string,AmbientCue|null>>;beats?:Readonly<Record<string,EffectCue|null>>};
type AuthoredStory={storyId:string;scenes:Record<string,AuthoredAudioCorrection>};
const auditedStories=[lastOnline,roses,memory,pulse,whiteNoise] as AuthoredStory[];
const correctedAudio=new Map(auditedStories.map(story=>[story.storyId,story.scenes]));
export function applyAuthoredCorrection(cue:SceneAudioCue,entry:AuthoredAudioCorrection|undefined,index:number):SceneAudioCue{
 if(!entry)return cue;
 const result={...cue};
 const beat=String(index);
 const ambient=entry.ambientBeats&&Object.hasOwn(entry.ambientBeats,beat)?entry.ambientBeats[beat]:entry.ambient;
 if(ambient===null)delete result.ambient;
 else if(ambient!==undefined)result.ambient=ambient;
 if(entry.beats&&Object.hasOwn(entry.beats,beat)){
  const effect=entry.beats[beat];
  if(effect===null){delete result.effect;delete result.effectBeat;}
  else{result.effect=effect;result.effectBeat=index;}
 }
 return result;
}
// Rain behind a window/roof must not sound like standing outdoors. The
// story/scene/beat manifest overrides ambiguous or mixed locations exactly.
function rainAtLocation(location:string):AmbientCue{
 if(/оранжере|стеклянн.{0,6}сад/u.test(location))return 'rain-indoor';
 const exterior=/улиц|балкон|крыш|у ворот|за ворот|крыльцо|дорог|переход над|мост над|под навесом|у оград|снаружи|двор|сад/u.test(location);
 const interior=/квартир|спальн|комнат|архив|магазин|кафе|оранжере|стеклянный сад|лаборато|коридор|холл|лестниц|этаж|кино|вагон|танцпол|зал|редакци|студи|фойе|гардероб/u.test(location);
 return !exterior&&interior?'rain-indoor':'rain';
}
const effectCues=new Set<EffectCue>(['door','typing','phone','glass','knock','knock-once','knock-triple','glass-knock','creak','footstep','tick','doorbell','clock-alarm','clock-crackle','click','thud','chime','chime-double','clatter','glass-thud','door-footsteps']);
/** Do not draw foreground raindrops over a room, a dry scene, or a
 * sheltered window shot. The illustration itself may still depict rain
 * outside; only the full-screen weather overlay is suppressed. */
export function correctVisualWeather(p:ScenePresentation,ambient:AmbientCue|undefined):ScenePresentation{
 return p.ambient==='rain'&&ambient!=='rain'?{...p,ambient:'none'}:p;
}
const music:Record<string,MusicCue>={'last-online':'last-online','house-of-black-roses':'black-roses','memory-for-two':'memory','midnight-pulse':'midnight'};
export const DEFAULT_AUDIO_PREFS:AudioPrefs={enabled:false,music:0.22,effects:0.30};
const levels=(x:unknown,fallback:number)=>typeof x==='number'&&Number.isFinite(x)?Math.max(0,Math.min(1,x)):fallback;
export function sanitizeAudioPrefs(value:unknown):AudioPrefs{
 const raw=(typeof value==='object'&&value!==null?value:{}) as Partial<AudioPrefs>;
 return {enabled:raw.enabled===true,music:levels(raw.music,DEFAULT_AUDIO_PREFS.music),effects:levels(raw.effects,DEFAULT_AUDIO_PREFS.effects)};
}

// A few visually untagged scenes still describe ongoing rain in the canonical
// manuscript. This is authored by scene ID (not text inference or locale).
const rainScenes=new Set(['ep1_return_home','ep3_junho_arrival','ep3_junho_close','ep3_junho_careful','gothic_ep1_landing','gothic_ep5_bond_self','thrift']);
const fireplaceScenes=new Set(['gothic_ep1_room','gothic_ep1_roses','gothic_ep1_waiting','gothic_ep1_ignored_door']);
const focusScenes=new Set(['ep2_last_call','ep2_archive_0226','ep3_viewing','ep5_registry','gothic_ep1_portrait_face','gothic_ep2_mirror','gothic_ep2_end','s2e1_01','s2e1_14','s2e1_15','s2e1_27','s2e1_29','mem_ep1_warning','mem_ep2_26','cold_open','call','e2_mirror_clock','e2_end']);

// Audio at the beat where the event occurs; no dialogue changes, invented
// dialogue/voices, or sounds triggered by a mere mention of the event.
const eventBeats:Record<string,Record<number,EffectCue>>={
 gothic_ep1_foyer:{1:'door'},gothic_ep1_opened_door:{0:'door'},gothic_ep1_ignored_door:{3:'glass',6:'door'},
 gothic_ep2_west_alone:{0:'door'},gothic_ep4_power:{2:'door'},gothic_ep5_chamber:{0:'door'},
 ep1_return_home:{3:'door'},ep1_after_soa_choice:{2:'door'},ep1_photo_save:{0:'phone'},
 ep2_soa_hidden:{0:'phone'},ep2_rooftop_believe:{4:'phone'},ep2_junho_close:{2:'door'},
 ep5_device_handover:{3:'phone'},s2e1_27:{0:'phone'},mem_ep2_26:{3:'phone'},cold_open:{1:'phone'},call:{0:'phone'},
 e2_tram_part2:{2:'door'},e2_platform_part1_branch0:{0:'door'},
};

export function cueForScene(storyId:string,scene:Scene,p:ScenePresentation,beatIndex=0):SceneAudioCue{
 const result:SceneAudioCue={music:musicMood(storyId,scene.id)??music[storyId]??'last-online'};
 const location=p.location?.toLowerCase()??'';
 if(p.ambient==='rain'||rainScenes.has(scene.id)||storyId==='midnight-pulse'&&/комната леи · 21:36|секонд-хенд «луна»/u.test(location)) result.ambient=rainAtLocation(location);
 else if(fireplaceScenes.has(scene.id)) result.ambient='fireplace';
 else if(/nocturne.*(?:танц|диджейск|сцена|бар|балкон|внутренний круг|верхняя площадка)/u.test(location)) result.ambient='club';
 else if(/кафе/u.test(location)) result.ambient='cafe';
 else if(/трамва|вагон|платформ|метро|станци/u.test(location)) result.ambient='tram';
 else if(/(?:кинозал|кинотеатр|т[её]мный зал|ряд [a-z]$|экран|титры|сессия вопросов|^фойе$|гардероб|перед залом)/u.test(location)) result.ambient='cinema';
 else if(/лаборатор|закрытый контур|отдел сертификации|мастерская|аппаратная|терминал/u.test(location)) result.ambient='lab';
 else if(/квартир|спальня|комната|дом ·|редакци|юридическ|архив|магазин|секонд-хенд|студи|исходная папка|письмо студии|консультаци/u.test(location)) result.ambient='room';
 else if(/крыш|ворота|крыльцо|дорога|сервисный мост|^стеклянный сад/u.test(location)||storyId==='house-of-black-roses'&&/сад|у часовни/u.test(location)) result.ambient='wind';
 else if(/город|улица|хансу|кампус|университет|автомобил|подъезд|астера|северная линия|переход над|мост над|боковой выход|навес/u.test(location)) result.ambient='city';
 else if(/холл|лестниц|галере|часовн|коридор|бал|крыло|этаж|лифт|порог|вход|выход|за сценой|репетицион|зал ярлыков|фойе|стойка|^nocturne|^рейвенхолл/u.test(location)) result.ambient='hall';
 // Flashbacks, closeups of private notes and choice screens can intentionally
 // remain quiet. Explicitly intense presentation gets more space, not louder music.
 if(focusScenes.has(scene.id)||p.motion==='tension'||p.motion==='reveal'||p.effect==='flash'||p.effect==='dark-pulse')result.focus=true;
 // Scene presentation is merged into every beat for graphics. Audio events
 // are not inherited: a scene-level sound is an entry cue only; a beat-level
 // cue is consumed at its authored index. Never infer one-shots from ID/text.
 const authoredSound=scene.beats?.[beatIndex]?.presentation?.sound??(beatIndex===0?(scene.presentation?.sound??(!scene.beats?p.sound:undefined)):undefined);
 if(effectCues.has(authoredSound as EffectCue)){result.effect=authoredSound as EffectCue;result.effectBeat=beatIndex;}
 else if(eventBeats[scene.id]?.[beatIndex]){
  result.effect=eventBeats[scene.id][beatIndex];result.effectBeat=beatIndex;
 }
 const entry=correctedAudio.get(storyId)?.[scene.id];
 const corrected=applyAuthoredCorrection(result,entry,beatIndex);
 // Room/hall/lab beds were synthesized as constant loops, not events. A
 // quiet location by itself is not a reason to run another audio layer.
 if(corrected.ambient==='room'||corrected.ambient==='hall'||corrected.ambient==='lab'||corrected.ambient==='city'||corrected.ambient==='wind')delete corrected.ambient;
 // The rail asset has mechanical knocks every ~0.4–0.5 s. A station,
 // platform, waiting scene or dialogue in a wagon must never imply wheels
 // in motion. Only an explicit editorial beat override may enable it.
 if(corrected.ambient==='tram'&&entry?.ambientBeats?.[String(beatIndex)]!=='tram')delete corrected.ambient;
 // A projector in the auditorium is appropriate, not in the lobby,
 // cloakroom or street. Leave the score running in these quieter places.
 if(corrected.ambient==='cinema'&&/фойе|стойка|гардероб|боковой выход|за афишей|перед залом/u.test(location))delete corrected.ambient;
 if(corrected.effect)corrected.focus=true;
 return corrected;
}
