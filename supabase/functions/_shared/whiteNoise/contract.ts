import raw from './contract.json' with {type:'json'};
import type {Progress,SaveProgressInput} from '../repository.ts';
type Flag=string|number|boolean;
type Condition={kind:'scoreAtLeast';score:'junhoScore'|'taeyunScore'|'truthScore'|'riskScore';value:number}|{kind:'flagEquals';flag:string;value:Flag};
type Choice={id:string;nextSceneId:string;conditions?:Condition[];effects?:{kind:'setFlag';flag:string;value:Flag}[]};
type Scene={id:string;kind:string;nextSceneId?:string;choices?:Choice[];transitions?:{nextSceneId:string;conditions?:Condition[]}[]};
type Episode={id:string;startSceneId:string;scenes:Scene[]};
const [e1,e2,e3,e4,e5,e6,e7]=raw.episodes as Episode[];
export const WN_E1=e1.id,WN_E2=e2.id,WN_E3=e3.id,WN_E4=e4.id,WN_E5=e5.id,WN_E6=e6.id,WN_E7=e7.id,WN_START=e2.startSceneId;
const byEpisode=new Map([e1,e2,e3,e4,e5,e6,e7].map(ep=>[ep.id,new Map(ep.scenes.map(s=>[s.id,s]))]));
const zero={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0};
const valid=(p:SaveProgressInput)=>p.storyId==='white-noise'&&p.seasonId==='season-1'&&Object.keys(zero).every(key=>p[key as keyof typeof zero]===0)&&p.flags!==null&&typeof p.flags==='object'&&!Array.isArray(p.flags)&&Object.values(p.flags).every(v=>typeof v==='string');
const flagsEqual=(a:Record<string,unknown>,b:Record<string,unknown>)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);
const equal=(a:SaveProgressInput,b:SaveProgressInput)=>valid(a)&&valid(b)&&a.episodeId===b.episodeId&&a.sceneId===b.sceneId&&flagsEqual(a.flags,b.flags);
function condition(c:Condition,p:SaveProgressInput):boolean{return c.kind==='flagEquals'?p.flags[c.flag]===c.value:p[c.score]>=c.value;}
function available(s:Scene,p:SaveProgressInput):SaveProgressInput[]{
 if(s.kind==='terminal')return [];
 if(s.choices?.length)return s.choices.filter(c=>(c.conditions??[]).every(x=>condition(x,p))).map(c=>{
  const flags={...p.flags};
  for(const x of c.effects??[]){if(x.kind!=='setFlag')throw Error('UNSUPPORTED_WN_EFFECT');flags[x.flag]=x.value;}
  return {...p,sceneId:c.nextSceneId,flags};
 });
 const next=s.transitions?.find(t=>(t.conditions??[]).every(c=>condition(c,p)))?.nextSceneId??s.nextSceneId;
 return next?[{...p,sceneId:next}]:[];
}
function origin(ep:Episode,flags:Record<string,unknown>={}):SaveProgressInput{return {storyId:'white-noise',seasonId:'season-1',episodeId:ep.id,sceneId:ep.startSceneId,flags,...zero};}
function reachable(target:SaveProgressInput,start:SaveProgressInput):boolean{
 if(!valid(target)||target.episodeId!==start.episodeId)return false;
 const map=byEpisode.get(start.episodeId);if(!map)return false;
 const visit=(p:SaveProgressInput,seen:Set<string>):boolean=>{
  if(equal(p,target))return true;
  if(seen.has(p.sceneId)||Object.keys(p.flags).some(k=>!Object.hasOwn(target.flags,k)||target.flags[k]!==p.flags[k]))return false;
  const scene=map.get(p.sceneId);if(!scene)return false;
  const nextSeen=new Set(seen).add(p.sceneId);
  return available(scene,p).some(n=>visit(n,nextSeen));
 };return visit(start,new Set());
}
export function verifiedWnE1Terminal(p:Progress|SaveProgressInput|null):boolean{return Boolean(p&&p.episodeId===WN_E1&&p.sceneId==='wn_end'&&reachable(p,origin(e1)));}
export function canPurchaseWhiteNoise(p:Progress|null):boolean{return verifiedWnE1Terminal(p)||Boolean(p?.episodeId===WN_E2&&validWnE2(p))||Boolean(p?.episodeId===WN_E3&&validWnE3(p))||Boolean(p?.episodeId===WN_E4&&validWnE4(p))||Boolean(p?.episodeId===WN_E5&&validWnE5(p))||Boolean(p?.episodeId===WN_E6&&validWnE6(p))||Boolean(p?.episodeId===WN_E7&&validWnE7(p));}
function inherited(p:SaveProgressInput){return Object.fromEntries(Object.entries(p.flags).filter(([k])=>/^wn_c[1-5]$/.test(k)));}
export function validWnE2(p:SaveProgressInput):boolean{
 const from=inherited(p);
 return p.episodeId===WN_E2&&verifiedWnE1Terminal({...origin(e1,from),sceneId:'wn_end'})&&reachable(p,origin(e2,from));
}
export function whiteNoiseE2Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||input.episodeId!==WN_E2||!valid(input))return null;
 if(verifiedWnE1Terminal(previous)&&equal(input,origin(e2,previous.flags)))return 'next';
 if(!validWnE2(previous))return null;
 if(equal(previous,input))return 'same';
 const scene=byEpisode.get(WN_E2)?.get(previous.sceneId);
 return scene&&available(scene,previous).some(p=>equal(p,input))&&validWnE2(input)?'next':null;
}

export function verifiedWnE2Terminal(p:Progress|SaveProgressInput|null):boolean{return Boolean(p&&['wn2_pool_final','wn2_home_final'].includes(p.sceneId)&&validWnE2(p));}
function inheritedE2(p:SaveProgressInput){return Object.fromEntries(Object.entries(p.flags).filter(([k])=>/^wn_c[1-9]$/.test(k)));}
export function validWnE3(p:SaveProgressInput):boolean{
 const from=inheritedE2(p);
 const terminal=from.wn_c8==='A'?'wn2_pool_final':from.wn_c8==='B'?'wn2_home_final':'';
 return p.episodeId===WN_E3&&verifiedWnE2Terminal({...origin(e2,from),sceneId:terminal})&&reachable(p,origin(e3,from));
}
export function whiteNoiseE3Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||input.episodeId!==WN_E3||!valid(input))return null;
 if(verifiedWnE2Terminal(previous)&&equal(input,origin(e3,previous.flags)))return 'next';
 if(!validWnE3(previous))return null;
 if(equal(previous,input))return 'same';
 const scene=byEpisode.get(WN_E3)?.get(previous.sceneId);
 return scene&&available(scene,previous).some(p=>equal(p,input))&&validWnE3(input)?'next':null;
}

export function verifiedWnE3Terminal(p:Progress|SaveProgressInput|null):boolean{return Boolean(p&&p.sceneId==='wn3_end'&&validWnE3(p));}
function inheritedE3(p:SaveProgressInput){return Object.fromEntries(Object.entries(p.flags).filter(([k])=>/^wn_c(?:[1-9]|10|11)$/.test(k)));}
export function validWnE4(p:SaveProgressInput):boolean{
 const from=inheritedE3(p);
 return p.episodeId===WN_E4&&verifiedWnE3Terminal({...origin(e3,from),sceneId:'wn3_end'})&&reachable(p,origin(e4,from));
}
export function whiteNoiseE4Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||input.episodeId!==WN_E4||!valid(input))return null;
 if(verifiedWnE3Terminal(previous)&&equal(input,origin(e4,previous.flags)))return 'next';
 if(!validWnE4(previous))return null;
 if(equal(previous,input))return 'same';
 const scene=byEpisode.get(WN_E4)?.get(previous.sceneId);
 return scene&&available(scene,previous).some(p=>equal(p,input))&&validWnE4(input)?'next':null;
}

export function verifiedWnE4Terminal(p:Progress|SaveProgressInput|null):boolean{return Boolean(p&&p.sceneId==='wn4_end'&&validWnE4(p));}
function inheritedE4(p:SaveProgressInput){return Object.fromEntries(Object.entries(p.flags).filter(([k])=>/^wn_c(?:[1-9]|1[0-4])$/.test(k)));}
export function validWnE5(p:SaveProgressInput):boolean{
 const from=inheritedE4(p);
 return p.episodeId===WN_E5&&verifiedWnE4Terminal({...origin(e4,from),sceneId:'wn4_end'})&&reachable(p,origin(e5,from));
}
export function whiteNoiseE5Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||input.episodeId!==WN_E5||!valid(input))return null;
 if(verifiedWnE4Terminal(previous)&&equal(input,origin(e5,previous.flags)))return 'next';
 if(!validWnE5(previous))return null;
 if(equal(previous,input))return 'same';
 const scene=byEpisode.get(WN_E5)?.get(previous.sceneId);
 return scene&&available(scene,previous).some(p=>equal(p,input))&&validWnE5(input)?'next':null;
}

export function verifiedWnE5Terminal(p:Progress|SaveProgressInput|null):boolean{return Boolean(p&&p.sceneId==='wn5_end'&&validWnE5(p));}
function inheritedE5(p:SaveProgressInput){return Object.fromEntries(Object.entries(p.flags).filter(([k])=>/^wn_c(?:[1-9]|1[0-7])$/.test(k)));}
export function validWnE6(p:SaveProgressInput):boolean{
 const from=inheritedE5(p);
 return p.episodeId===WN_E6&&verifiedWnE5Terminal({...origin(e5,from),sceneId:'wn5_end'})&&reachable(p,origin(e6,from));
}
export function whiteNoiseE6Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||input.episodeId!==WN_E6||!valid(input))return null;
 if(verifiedWnE5Terminal(previous)&&equal(input,origin(e6,previous.flags)))return 'next';
 if(!validWnE6(previous))return null;
 if(equal(previous,input))return 'same';
 const scene=byEpisode.get(WN_E6)?.get(previous.sceneId);
 return scene&&available(scene,previous).some(p=>equal(p,input))&&validWnE6(input)?'next':null;
}

export function verifiedWnE6Terminal(p:Progress|SaveProgressInput|null):boolean{return Boolean(p&&p.sceneId==='wn6_end'&&validWnE6(p));}
function inheritedE6(p:SaveProgressInput){return Object.fromEntries(Object.entries(p.flags).filter(([k])=>/^wn_c(?:[1-9]|1[0-9]|20)$/.test(k)));}
export function validWnE7(p:SaveProgressInput):boolean{
 const from=inheritedE6(p);
 return p.episodeId===WN_E7&&verifiedWnE6Terminal({...origin(e6,from),sceneId:'wn6_end'})&&reachable(p,origin(e7,from));
}
export function whiteNoiseE7Guard(previous:Progress|null,input:SaveProgressInput):'next'|'same'|null{
 if(!previous||input.episodeId!==WN_E7||!valid(input))return null;
 if(verifiedWnE6Terminal(previous)&&equal(input,origin(e7,previous.flags)))return 'next';
 if(!validWnE7(previous))return null;
 if(equal(previous,input))return 'same';
 const scene=byEpisode.get(WN_E7)?.get(previous.sceneId);
 return scene&&available(scene,previous).some(p=>equal(p,input))&&validWnE7(input)?'next':null;
}
