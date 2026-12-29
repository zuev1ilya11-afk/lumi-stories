import{createContext,createElement,useContext,useEffect,useRef,type ReactNode}from'react';
import{AudioMixer}from'./AudioMixer';
import{useAudioPrefs,getAudioPrefs}from'./audioPrefs';

const AudioSessionContext=createContext<AudioMixer|null>(null);

function useAudioLifecycle(mixer:AudioMixer|null){
 const prefs=useAudioPrefs();
 useEffect(()=>{mixer?.setPreferences(prefs);},[mixer,prefs]);
 useEffect(()=>{
  if(!mixer)return;
  mixer.activate();
  const gesture=(event:Event)=>{
   if(!event.isTrusted)return;
   mixer.setPreferences(getAudioPrefs());void mixer.unlock();
  };
  const visibility=()=>mixer.setVisible(document.visibilityState!=='hidden');
  const hide=()=>mixer.setVisible(false);
  document.addEventListener('pointerdown',gesture,{passive:true});document.addEventListener('touchend',gesture,{passive:true});document.addEventListener('click',gesture,{passive:true});document.addEventListener('keydown',gesture);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',hide);window.addEventListener('pageshow',visibility);visibility();
  return()=>{
   document.removeEventListener('pointerdown',gesture);document.removeEventListener('touchend',gesture);document.removeEventListener('click',gesture);document.removeEventListener('keydown',gesture);
   document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',visibility);mixer.dispose();
  };
 },[mixer]);
}

/** One gesture-unlocked audio context per application session, not per route. */
export function AudioSession({children}:{children:ReactNode}){
 const ref=useRef<AudioMixer|null>(null);if(!ref.current)ref.current=new AudioMixer();
 useAudioLifecycle(ref.current);
 return createElement(AudioSessionContext.Provider,{value:ref.current},children);
}

export function useReaderAudio(){
 const session=useContext(AudioSessionContext);
 const ref=useRef<AudioMixer|null>(null);if(!session&&!ref.current)ref.current=new AudioMixer();
 const mixer=session??ref.current!;
 useAudioLifecycle(session?null:mixer);
 useEffect(()=>()=>mixer.clearScreen(),[mixer]);
 return mixer;
}
