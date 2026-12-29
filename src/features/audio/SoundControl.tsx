import {useState} from 'react';
import {tr,useLanguage} from '../../i18n/language';
import {updateAudioPrefs,useAudioPrefs} from './audioPrefs';
import type {AudioMixer} from './AudioMixer';
export function SoundControl({mixer}:{mixer?:AudioMixer}){
 const prefs=useAudioPrefs(),[open,setOpen]=useState(false);useLanguage();
 return <div className="lumi-sound-control">
  <button type="button" className="lumi-sound-button" aria-label={tr('Настройки звука')} aria-expanded={open} onClick={()=>setOpen(!open)} title={tr('Настройки звука')}>
   <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9Z"/>{prefs.enabled?<><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></>:<path d="m16 9 5 6m0-6-5 6"/>}</svg>
  </button>
  {open&&<section className="lumi-sound-panel" aria-label={tr('Настройки звука')}>
   <SoundSettings mixer={mixer}/>
   <button type="button" onClick={()=>setOpen(false)}>{tr('Готово')}</button>
  </section>}
 </div>;
}

export function SoundSettings({mixer}:{mixer?:AudioMixer}){
 const prefs=useAudioPrefs();useLanguage();
 return <div className="lumi-sound-settings">
   <button className="lumi-sound-toggle" type="button" aria-pressed={prefs.enabled} onClick={()=>{const enabled=!prefs.enabled;updateAudioPrefs({enabled});mixer?.setPreferences({...prefs,enabled});if(enabled)void mixer?.unlock();}}>{tr('Звук')} <strong>{prefs.enabled?tr('Вкл'):tr('Выкл')}</strong></button>
   <label>{tr('Музыка')} <input type="range" min="0" max="100" value={Math.round(prefs.music*100)} onChange={e=>updateAudioPrefs({music:Number(e.target.value)/100})}/></label>
   <label>{tr('Звуки сцен')} <input type="range" min="0" max="100" value={Math.round(prefs.effects*100)} onChange={e=>updateAudioPrefs({effects:Number(e.target.value)/100})}/></label>
 </div>;
}
