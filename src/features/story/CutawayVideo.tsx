import { useEffect, useRef, useState } from 'react';
import { allowCutawayConnection, cutawayConnection } from './videoCutaways';

// The approved still remains mounted below this layer. Nothing about reading
// waits for this optional, silent clip. Late/failed playback is abandoned.
export const CUTAWAY_START_BUDGET_MS=3000;
const REBUFFER_BUDGET_MS=1200;
const MAX_PLAYBACK_WINDOW_MS=8000;
export function CutawayVideo({ src, poster }: {src:string;poster:string}) {
 const [retired,setRetired]=useState(()=>!allowCutawayConnection(cutawayConnection()) || (typeof document!=='undefined'&&document.visibilityState==='hidden'));
 const [playing,setPlaying]=useState(false);
 const videoRef=useRef<HTMLVideoElement>(null);
 const stopped=useRef(false);
 const startTimer=useRef<number|undefined>(undefined);
 const wasPlaying=useRef(false);
 const playbackTimer=useRef<number|undefined>(undefined);
 const finish=()=>{if(stopped.current)return;stopped.current=true;setPlaying(false);setRetired(true);};
 const buffer=()=>{if(stopped.current||!wasPlaying.current)return;setPlaying(false);window.clearTimeout(startTimer.current);startTimer.current=window.setTimeout(finish,REBUFFER_BUDGET_MS);};
 useEffect(()=>{
  const el=videoRef.current;
  if(retired||!el)return;
  // React StrictMode intentionally mounts effects twice in development.
  let cancelled=false;stopped.current=false;wasPlaying.current=false;
  const connection=cutawayConnection();
  const networkChange=()=>{if(!allowCutawayConnection(connection))finish();};
  const visibility=()=>{if(document.visibilityState==='hidden')finish();};
  connection?.addEventListener('change',networkChange);
  document.addEventListener('visibilitychange',visibility);
  // Set muted before src/play for iOS. Never add, loop or request audio.
  el.muted=true;el.defaultMuted=true;el.src=src;
  startTimer.current=window.setTimeout(finish,CUTAWAY_START_BUDGET_MS);
  try {const attempt=el.play();attempt?.catch(()=>{if(!cancelled&&!stopped.current)finish();});} catch {finish();}
  return ()=>{
   cancelled=true;stopped.current=true;window.clearTimeout(startTimer.current);window.clearTimeout(playbackTimer.current);
   connection?.removeEventListener('change',networkChange);document.removeEventListener('visibilitychange',visibility);
   // Abort current media loading on advance/back/settings or fallback.
   try {el.pause();el.removeAttribute('src');el.load();} catch {/* media unavailable */}
  };
 },[src,retired]);
 if(retired)return null;
 return <video ref={videoRef} className={'lumi-cutaway'+(playing?' is-playing':'')} data-testid="scene-video-cutaway" muted playsInline preload="none" poster={poster} disablePictureInPicture aria-hidden="true"
  onPlaying={()=>{if(stopped.current)return;window.clearTimeout(startTimer.current);if(!wasPlaying.current)playbackTimer.current=window.setTimeout(finish,MAX_PLAYBACK_WINDOW_MS);wasPlaying.current=true;setPlaying(true);}}
  onEnded={finish} onError={finish} onPause={()=>{if(wasPlaying.current&&!stopped.current)finish();}} onStalled={buffer} onWaiting={buffer} />;
}
