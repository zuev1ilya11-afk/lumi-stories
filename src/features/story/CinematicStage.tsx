import {tr} from '../../i18n/language';
import { useEffect, useState } from 'react';
import type { Beat, Scene, ScenePresentation } from '../../story/schema';
import { sceneAsset } from './presentation';
import { stageDepth } from './stageDepth';
import { stageAtmosphere } from './stageAtmosphere';

function CrossfadeImage({ src, previous, className }: { src: string; previous?: string; className: string }) {
  const [last, setLast] = useState(previous ?? src);
  const [loaded, setLoaded] = useState('');
  useEffect(() => {
    if (loaded !== src) return;
    const timer = setTimeout(() => { setLast(src); }, 400);
    return () => clearTimeout(timer);
  }, [src, loaded]);
  return <>
    {last !== src ? <img className={`${className} lumi-art-previous`} src={last} alt="" aria-hidden="true" /> : null}
    <img key={src} className={`${className} ${loaded === src ? 'is-loaded' : ''}`} src={src} alt="" aria-hidden="true" onLoad={() => setLoaded(src)} onError={() => setLoaded(src)} />
  </>;
}

export function CinematicStage({ scene, beat, presentation: p, previous, beatIndex = 0 }: { scene: Scene; beat: Beat; presentation: ScenePresentation; previous?: string; beatIndex?: number }) {
  const background = sceneAsset(p.cg ?? beat.background ?? scene.background);
  const mirror = scene.id === 'gothic_ep2_mirror' || scene.id === 'gothic_ep2_end';
  const warning = scene.id === 'gothic_ep2_end';
  const fog = mirror && (warning || beatIndex > 0);
  const characters = p.cg ? [] : p.characters ?? (scene.character ? [{ id: scene.character.split('-')[0], src: sceneAsset(scene.character, 'characters')!, emotion: 'neutral' }] : []);
  const depth=stageDepth(background,characters.length,Boolean(p.cg));
  const atmosphere=stageAtmosphere(background,p.ambient,p.camera,scene.id);
  const actors=characters.map(c => <div key={c.id} className="lumi-actor" data-testid="stage-character" data-position={c.position ?? 'center'} data-depth={c.depth ?? 'foreground'} data-framing={c.framing ?? 'full-body'} data-emotion={c.emotion} data-pose={c.pose}>
    <div className="lumi-actor-motion"><CrossfadeImage src={sceneAsset(c.src)!} className="lumi-story__character" /></div>
  </div>);
  return <div className="lumi-stage-layers" data-cg={Boolean(p.cg)} data-depth-stage={Boolean(depth)} data-actor-count={depth?.count} data-scene-light={depth?.light} data-campus-ground={depth?.campus} data-foreground-object={Boolean(depth?.foreground)} data-three-person-frame={scene.id.startsWith('ep5_') && characters.length === 3} aria-hidden="true">
    <div className="lumi-framing" data-camera={p.camera}><div className="lumi-camera" data-motion={p.motion} data-position={p.position ?? 'center'}>
      {background ? <CrossfadeImage src={background} previous={previous} className="lumi-story__backdrop" /> : null}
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
