import {createContext, useContext, useEffect, useRef} from 'react';
import {getEpisodeNumber} from '../../story/episodes';
import type {ProgressDto} from '../../api/types';

export type LibraryState = {
  account?: string;
  filter?: string;
  query?: string;
  bookmarksOnly?: boolean;
  offset?: number;
  genreOffset?: number;
  focus?: string;
  marks?: string[];
  last?: {id:string; season:number; episode:number; at:number};
};
export const LibraryContext=createContext<LibraryState | null>(null);
export function useLibrary(){
  const local=useRef<LibraryState>({});
  return useContext(LibraryContext)??local.current;
}
export function readLibrary(account?:string):LibraryState {
  const state:LibraryState={account};
  if(account)try{
    const {marks,last,filter}=JSON.parse(localStorage.getItem('lumi:library:v1:'+account)??'{}');
    if(typeof filter==="string")state.filter=filter;
    if(Array.isArray(marks))state.marks=marks.filter(x=>typeof x==='string');
    if(last && typeof last.id==='string' && [1,2].includes(last.season) && Number.isInteger(last.episode) && Number.isFinite(last.at))state.last=last;
  }catch{ /* The current session still works without persistent storage. */ }
  return state;
}
export function persistLibrary({account,marks,last,filter}:LibraryState){
  if(account)try{localStorage.setItem('lumi:library:v1:'+account,JSON.stringify({marks,last,filter}));}catch{}
}
// This hint only orders titles. It contains no scene, choices, tokens or access rights.
export function useLastRead(id:string|undefined,season:string|undefined,episode:string,scene:string,replay?:boolean){
  const library=useLibrary();
  useEffect(()=>{
    if(!id||replay)return;
    library.last={id,season:season==='season-2'?2:1,episode:getEpisodeNumber(episode),at:Date.now()};
    persistLibrary(library);
  },[library,id,season,episode,scene,replay]);
}
type Snapshot={status:string;completed?:boolean;current?:ProgressDto};
export function useResumeAfterVerification(episode:number|undefined, snapshots:(Snapshot|null|undefined)[],resume:(n:number)=>void,failed=false){
  const pending=useRef(episode);
  useEffect(()=>{
    if(!pending.current)return;
    const target=pending.current;
    const snapshot=snapshots[target-1];
    if(failed||snapshots.slice(0,target-1).some(s=>s && (s.status!=='ready'||!s.completed))){
      pending.current=undefined;
      return;
    }
    if(!snapshot)return;
    pending.current=undefined;
    // Never start, buy, replay a finished episode or write on the basis of a local hint.
    if(snapshot.status==='ready'&&snapshot.completed===false&&snapshot.current&&getEpisodeNumber(snapshot.current.episodeId)===target) resume(target);
  });
}
