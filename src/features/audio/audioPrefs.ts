import {useSyncExternalStore} from 'react';
import {sanitizeAudioPrefs,type AudioPrefs} from './sceneAudio';
const KEY='lumi:audio:v1';
function read():AudioPrefs{try{return sanitizeAudioPrefs(JSON.parse(localStorage.getItem(KEY)??'null'));}catch{return sanitizeAudioPrefs(null);}}
let value=read();
const listeners=new Set<()=>void>();
export const getAudioPrefs=()=>value;
export function updateAudioPrefs(patch:Partial<AudioPrefs>){
 value=sanitizeAudioPrefs({...value,...patch});
 try{localStorage.setItem(KEY,JSON.stringify(value));}catch{/* memory fallback */}
 listeners.forEach(fn=>fn());
}
export function useAudioPrefs(){return useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn);},getAudioPrefs,getAudioPrefs);}
