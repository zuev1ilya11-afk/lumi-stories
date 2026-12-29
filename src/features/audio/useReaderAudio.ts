import{useEffect,useRef}from'react';
import{AudioMixer}from'./AudioMixer';
import{useAudioPrefs,getAudioPrefs}from'./audioPrefs';
export function useReaderAudio(){
 const prefs=useAudioPrefs();const ref=useRef<AudioMixer|null>(null);if(!ref.current)ref.current=new AudioMixer();
 const mixer=ref.current;
 useEffect(()=>{mixer.setPreferences(prefs);},[mixer,prefs]);
 useEffect(()=>{
  mixer.activate();
  const gesture=()=>{mixer.setPreferences(getAudioPrefs());void mixer.unlock();};
  const visibility=()=>mixer.setVisible(document.visibilityState!=='hidden');
  document.addEventListener('pointerdown',gesture,{passive:true});document.addEventListener('touchend',gesture,{passive:true});document.addEventListener('keydown',gesture);
  document.addEventListener('visibilitychange',visibility);visibility();
  return()=>{document.removeEventListener('pointerdown',gesture);document.removeEventListener('touchend',gesture);document.removeEventListener('keydown',gesture);document.removeEventListener('visibilitychange',visibility);mixer.dispose();};
 },[mixer]);
 return mixer;
}
