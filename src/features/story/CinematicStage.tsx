import {tr,getLanguage} from '../../i18n/language';
import { useEffect, useRef, useState } from 'react';
import type { Beat, Scene, ScenePresentation } from '../../story/schema';
import { sceneAsset } from './presentation';
import { stageDepth } from './stageDepth';
import { stageAtmosphere } from './stageAtmosphere';
import { cutawayUrl, videoCutaway } from './videoCutaways';
import { CutawayVideo } from './CutawayVideo';

function CrossfadeImage({ src, previous, className, onReady }: { src: string; previous?: string; className: string; onReady?(src:string):void }) {
  const [last, setLast] = useState(previous ?? src);
  const [loaded, setLoaded] = useState('');
  useEffect(() => {
    if (loaded !== src) return;
    const timer = setTimeout(() => { setLast(src); }, 400);
    return () => clearTimeout(timer);
  }, [src, loaded]);
  return <>
    {last !== src ? <img className={`${className} lumi-art-previous`} src={last} alt="" aria-hidden="true" /> : null}
    <img key={src} className={`${className} ${loaded === src ? 'is-loaded' : ''}`} src={src} alt="" aria-hidden="true" onLoad={() => {setLoaded(src);onReady?.(src);}} onError={() => setLoaded(src)} />
  </>;
}

export function CinematicStage({ scene, beat, presentation: p, previous, beatIndex = 0, holdMotion = false, episodeId, calm = false }: { scene: Scene; beat: Beat; presentation: ScenePresentation; previous?: string; beatIndex?: number; holdMotion?:boolean; episodeId?:string; calm?:boolean }) {
  const background = sceneAsset(p.cg ?? beat.background ?? scene.background);
  const camera = useRef<HTMLDivElement>(null);
  const [decodedBackground,setDecodedBackground]=useState<string|undefined>();
  const clip = videoCutaway(episodeId, scene.id, beatIndex, p.cg);
  const cutaway = !calm && !holdMotion ? clip : undefined;
  // Keep the approved video crop and the individually aligned Roses E3/E4, Last Online E3 and White Noise E4 compositions.
  const fullFrame = Boolean(p.cg && !clip && episodeId !== 'last-online-s2-e3' && episodeId !== 'last-online-s2-e4' && episodeId !== 'white-noise-s1-e4' && episodeId !== 'white-noise-s1-e5' && episodeId !== 'midnight-pulse-s1-e4' && !/^br2e[34]_/.test(scene.id));
  const loadedShot=useRef<{src:string;motion:ScenePresentation['motion']}|null>(null);
  function restartOnNewArt(src:string){
    setDecodedBackground(src);
    const previous=loadedShot.current;
    loadedShot.current={src,motion:p.motion};
    // A changed CSS motion name starts by itself. A new decoded illustration
    // using the same motion needs its own camera move; a new text line on the
    // same image must not jump/reset. Do not remount actor or crossfade layers.
    if(!previous||previous.src===src||previous.motion!==p.motion||holdMotion||beat.presentation?.motion==='none')return;
    for(const animation of camera.current?.getAnimations?.()??[]){
      try { animation.currentTime=0;animation.play(); } catch { /* No running CSS animation in calm/unsupported browsers. */ }
    }
  }

  const mirror = scene.id === 'gothic_ep2_mirror' || scene.id === 'gothic_ep2_end';
  const warning = scene.id === 'gothic_ep2_end';
  const fog = mirror && (warning || beatIndex > 0);
  const characters = p.cg ? [] : p.characters ?? (scene.character ? [{ id: scene.character.split('-')[0], src: sceneAsset(scene.character, 'characters')!, emotion: 'neutral' }] : []);
  const depth=stageDepth(background,characters.length,Boolean(p.cg));
  const atmosphere=stageAtmosphere(background,p.ambient,p.camera,scene.id,scene.beats?.[beatIndex]?.presentation?.location??scene.presentation?.location);
  const actors=characters.map(c => <div key={c.id} className="lumi-actor" data-testid="stage-character" data-position={c.position ?? 'center'} data-depth={c.depth ?? 'foreground'} data-framing={c.framing ?? 'full-body'} data-emotion={c.emotion} data-pose={c.pose}>
    <div className="lumi-actor-motion"><CrossfadeImage src={sceneAsset(c.src)!} className="lumi-story__character" /></div>
  </div>);
  return <div className="lumi-stage-layers" data-cg={Boolean(p.cg)} data-full-frame={fullFrame} data-depth-stage={Boolean(depth)} data-actor-count={depth?.count} data-scene-light={depth?.light} data-campus-ground={depth?.campus} data-foreground-object={Boolean(depth?.foreground)} data-three-person-frame={scene.id.startsWith('ep5_') && characters.length === 3} aria-hidden="true">
    {p.cg && background && <div className="lumi-art-fill" style={{ backgroundImage: 'url(' + JSON.stringify(decodedBackground ?? background) + ')' }} />}
    <div className="lumi-framing" data-camera={p.camera}><div ref={camera} className="lumi-camera" data-motion={p.motion} data-authored-hold={beat.presentation?.motion==='none'} data-choice-hold={holdMotion} data-position={p.position ?? 'center'}>
      {background ? <CrossfadeImage src={background} previous={previous} className="lumi-story__backdrop" onReady={restartOnNewArt} /> : null}
      {episodeId==='last-online-s2-e3'&&scene.id==='s2e3_10'&&beatIndex===4&&p.cg==='assets/last-online/season-2/ep3/cg/b05-campus-poster.webp'&&background&&decodedBackground===background ? <svg className="lumi-lo-campus-poster-name" viewBox="0 0 1086 1448" preserveAspectRatio="xMidYMin meet" aria-hidden="true"><text data-testid="lo-campus-poster-name" x="905" y="324" transform="rotate(-10 905 324)" textAnchor="middle" dominantBaseline="middle" fontSize="48" fontWeight="600" fontFamily="Arial, sans-serif" fill="#424247">{{ru:'Лера',en:'Lera',de:'Lera',ko:'레라'}[getLanguage()]}</text></svg> : null}
      {cutaway&&background&&decodedBackground===background ? <CutawayVideo key={`${episodeId}:${scene.id}:${beatIndex}:${cutaway.video}`} src={cutawayUrl(cutaway)} poster={background} /> : null}
      <div className="lumi-ambient" data-ambient={p.ambient ?? 'none'} />
      {atmosphere!=='none' ? <div className="lumi-scene-particles" data-atmosphere={atmosphere} aria-hidden="true">
        {Array.from({length:10},(_,i)=><i key={i}/>)}
      </div> : null}
      {fog ? <div className="lumi-rose-mirror-fog" /> : null}
      {warning && beatIndex > 0 ? <div className="lumi-rose-mirror-warning" data-revealed="true">{tr("НЕ ВЕРЬ ЕМУ.")}</div> : null}
      {depth ? <>
        {actors}
        {depth.foreground && background ? <img key={background} className="lumi-foreground" src={background} style={{clipPath: depth.foreground}} alt="" aria-hidden="true" /> : null}
      </> : null}
    </div></div>
    {!depth ? actors : null}
    <div className="lumi-story__shade" />
    <div key={`${scene.id}-${beat.text}`} className="lumi-cinematic-effect" data-effect={p.effect ?? 'none'} />
  </div>;
}
