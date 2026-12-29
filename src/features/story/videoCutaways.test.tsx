import {act,cleanup,fireEvent,render} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {existsSync} from 'node:fs';
import {CinematicStage} from './CinematicStage';
import {CUTAWAY_START_BUDGET_MS} from './CutawayVideo';
import {VIDEO_CUTAWAYS,allowCutawayConnection,videoCutaway} from './videoCutaways';
import {getScenePresentation,nearbyAssets} from './presentation';
import {getStoryRuntime} from '../../story/stories';
const episodes=getStoryRuntime('house-of-black-roses').episodes;
const pick=VIDEO_CUTAWAYS[0];
const episode=episodes.find(e=>e.id===pick.episodeId)!;
const scene=episode.scenes.find(s=>s.id===pick.sceneId)!;
const beat=scene.beats![pick.beatIndex];
const p=getScenePresentation(scene,beat);
const props={scene,beat,presentation:p,episodeId:episode.id,beatIndex:0};
function poster(container:HTMLElement){return container.querySelector('.lumi-story__backdrop:not(.lumi-art-previous)')!;}
let network:EventTarget&{saveData:boolean;effectiveType:string};
beforeEach(()=>{
 vi.useFakeTimers();vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'load').mockImplementation(()=>{});
 vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');network=Object.assign(new EventTarget(),{saveData:false,effectiveType:'4g'});
 Object.defineProperty(navigator,'connection',{value:network,configurable:true});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.useRealTimers();Reflect.deleteProperty(navigator,'connection');});
describe('exact authored optional cutaways',()=>{
 it('four clips match their one exact CG/beat and are never image-prefetched',()=>{
  expect(VIDEO_CUTAWAYS).toHaveLength(4);
  for(const item of VIDEO_CUTAWAYS){const ep=episodes.find(e=>e.id===item.episodeId)!;const s=ep.scenes.find(x=>x.id===item.sceneId)!;const shot=getScenePresentation(s,s.beats![item.beatIndex]);expect(shot.cg).toBe(item.poster);expect(existsSync('public/'+item.video)).toBe(true);expect(videoCutaway(item.episodeId,item.sceneId,item.beatIndex,item.poster)).toBe(item);expect(videoCutaway(item.episodeId,item.sceneId,item.beatIndex+1,item.poster)).toBeUndefined();expect(videoCutaway(item.episodeId,item.sceneId,item.beatIndex,'other.webp')).toBeUndefined();expect(videoCutaway('other-story',item.sceneId,item.beatIndex,item.poster)).toBeUndefined();expect(nearbyAssets(ep,s,item.beatIndex).some(x=>x.endsWith('.mp4'))).toBe(false);}
 });
 it('does not request until the approved still loads; native muted clip is decorative and ends back on still',()=>{
  const {container}=render(<CinematicStage {...props}/>);expect(container.querySelector('video')).toBeNull();
  fireEvent.load(poster(container));const v=container.querySelector('video')!;expect(v).toBeTruthy();expect(v.muted).toBe(true);expect(v.defaultMuted).toBe(true);expect(v.playsInline).toBe(true);expect(v.loop).toBe(false);expect(v.controls).toBe(false);expect(v.preload).toBe('none');expect(v.getAttribute('poster')).toContain(p.cg!);expect(v).not.toHaveClass('is-playing');fireEvent.playing(v);expect(v).toHaveClass('is-playing');expect(poster(container)).toBeTruthy();fireEvent.ended(v);expect(container.querySelector('video')).toBeNull();expect(poster(container)).toHaveClass('is-loaded');
 });
 it('slow start and decode/load failure abandon the clip without waiting on text or removing still',()=>{
  const {container,unmount}=render(<CinematicStage {...props}/>);fireEvent.load(poster(container));expect(container.querySelector('video')).toBeTruthy();act(()=>vi.advanceTimersByTime(CUTAWAY_START_BUDGET_MS));expect(container.querySelector('video')).toBeNull();expect(poster(container)).toHaveClass('is-loaded');unmount();
  const next=render(<CinematicStage {...props}/>);fireEvent.load(poster(next.container));fireEvent.error(next.container.querySelector('video')!);expect(next.container.querySelector('video')).toBeNull();expect(poster(next.container)).toHaveClass('is-loaded');
 });
 it('brief rebuffer shows the still and resumes once, persistent stall retires it',()=>{
  const {container}=render(<CinematicStage {...props}/>);fireEvent.load(poster(container));const v=container.querySelector('video')!;fireEvent.playing(v);fireEvent.waiting(v);expect(v).not.toHaveClass('is-playing');expect(poster(container)).toHaveClass('is-loaded');act(()=>vi.advanceTimersByTime(600));fireEvent.playing(v);expect(v).toHaveClass('is-playing');fireEvent.stalled(v);act(()=>vi.advanceTimersByTime(1200));expect(container.querySelector('video')).toBeNull();
 });
 it('advancing a beat or disabling motion removes the current clip immediately; repeating CG does not replay',()=>{
  const {container,rerender}=render(<CinematicStage {...props}/>);fireEvent.load(poster(container));const v=container.querySelector('video')!;fireEvent.playing(v);rerender(<CinematicStage {...props} beatIndex={1} beat={scene.beats![1]} presentation={getScenePresentation(scene,scene.beats![1])}/>);expect(container.querySelector('video')).toBeNull();expect(v.getAttribute('src')).toBeNull();
  rerender(<CinematicStage {...props} calm/>);expect(container.querySelector('video')).toBeNull();rerender(<CinematicStage {...props} holdMotion/>);expect(container.querySelector('video')).toBeNull();
 });
 it('data saver and 2g start no request; connection downgrade stops current playback',()=>{
  expect(allowCutawayConnection({saveData:true})).toBe(false);expect(allowCutawayConnection({effectiveType:'2g'})).toBe(false);expect(allowCutawayConnection()).toBe(true);
  network.saveData=true;const a=render(<CinematicStage {...props}/>);fireEvent.load(poster(a.container));expect(a.container.querySelector('video')).toBeNull();expect(poster(a.container)).toHaveClass('is-loaded');a.unmount();
  network.saveData=false;const b=render(<CinematicStage {...props}/>);fireEvent.load(poster(b.container));const v=b.container.querySelector('video')!;fireEvent.playing(v);network.saveData=true;act(()=>network.dispatchEvent(new Event('change')));expect(b.container.querySelector('video')).toBeNull();
 });
});
