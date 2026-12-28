import {useSyncExternalStore} from 'react';
import raw from './interface.tsv?raw';
export const LANGUAGES = [{code:'ru',label:'Русский'},{code:'en',label:'English'},{code:'ko',label:'한국어'},{code:'de',label:'Deutsch'}] as const;
export type Language = typeof LANGUAGES[number]['code'];
const key='lumi:language';
const dictionary=new Map(raw.trim().split('\n').map(line=>{const [ru,en,ko,de]=line.split('\t');return [ru,{en,ko,de}] as const;}));
export function normalizeLanguage(value?: string|null): Language|undefined {
 const first=value?.toLowerCase().split(/[-_]/)[0];
 return LANGUAGES.some(lang=>lang.code===first)?first as Language:undefined;
}
export function resolveLanguage(saved?:string|null,telegram?:string|null):Language{
 return normalizeLanguage(saved)??normalizeLanguage(telegram)??'ru';
}
let fallback: Language|undefined;
const listeners=new Set<()=>void>();
export function getLanguage():Language{
 let saved:string|null=null;
 try {saved=localStorage.getItem(key);}catch{}
 return fallback??resolveLanguage(saved,typeof window==='undefined'?undefined:window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code);
}
export function setLanguage(language:Language){
 if(!normalizeLanguage(language))return;
 fallback=language;
 try{localStorage.setItem(key,language);fallback=undefined;}catch{}
 if(typeof document!=='undefined')document.documentElement.lang=language;
 listeners.forEach(listener=>listener());
}
export function useLanguage():Language{
 return useSyncExternalStore(listener=>{listeners.add(listener);return()=>listeners.delete(listener);},getLanguage,()=> 'ru');
}
export function translateText(source:string,language:Language,parameters:readonly (string|number)[]=[]):string{
 const translated=(language==='ru'?source:dictionary.get(source)?.[language])??source;
 return translated.replace(/\{(\d+)\}/g,(match,index)=>parameters[Number(index)]?.toString()??match);
}
export function tr(source:string,...parameters:(string|number)[]):string{return translateText(source,getLanguage(),parameters);}
