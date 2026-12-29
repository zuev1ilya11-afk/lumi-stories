import {fireEvent,render} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import {CinematicStage} from './CinematicStage';
import type {Scene,Beat,ScenePresentation} from '../../story/schema';

const scene:Scene={id:'presentation-test',kind:'dialogue',text:'Текст',speaker:'Лера'};
const beat:Beat={text:'Текст'};
const p:ScenePresentation={cg:'assets/last-online/v2/cg/arrival.webp',camera:'wide',motion:'push-in'};

it('restarts the authored camera when new art is loaded under the same motion, not on unchanged shots',()=>{
 const {container,rerender}=render(<CinematicStage scene={scene} beat={beat} presentation={p}/>);
 const camera=container.querySelector('.lumi-camera')!;
 const animation={currentTime:3200,play:vi.fn()};
 Object.defineProperty(camera,'getAnimations',{value:()=>[animation],configurable:true});
 const img=()=>container.querySelector('.lumi-story__backdrop:not(.lumi-art-previous)')!;
 fireEvent.load(img());
 expect(animation.currentTime).toBe(3200);
 rerender(<CinematicStage scene={scene} beat={{text:'Следующая реплика'}} presentation={p}/>);
 fireEvent.load(img());
 expect(animation.currentTime).toBe(3200);
 rerender(<CinematicStage scene={scene} beat={{text:'Новый кадр'}} presentation={{...p,cg:'assets/last-online/v2/cg/first-meet.webp'}}/>);
 fireEvent.load(img());
 expect(animation.currentTime).toBe(0);
 expect(animation.play).toHaveBeenCalledOnce();
});

it('respects intentional still shots and a choice hold',()=>{
 const {container,rerender}=render(<CinematicStage scene={scene} beat={{...beat,presentation:{motion:'none'}}} presentation={{...p,motion:'none'}} holdMotion/>);
 const camera=container.querySelector('.lumi-camera')!;
 const animation={currentTime:2200,play:vi.fn()};
 Object.defineProperty(camera,'getAnimations',{value:()=>[animation],configurable:true});
 fireEvent.load(container.querySelector('.lumi-story__backdrop:not(.lumi-art-previous)')!);
 expect(camera).toHaveAttribute('data-authored-hold','true');
 expect(camera).toHaveAttribute('data-choice-hold','true');
 rerender(<CinematicStage scene={scene} beat={{...beat,presentation:{motion:'none'}}} presentation={{...p,motion:'none',cg:'assets/last-online/v2/cg/first-meet.webp'}} holdMotion/>);
 fireEvent.load(container.querySelector('.lumi-story__backdrop:not(.lumi-art-previous)')!);
 expect(animation.currentTime).toBe(2200);
 expect(animation.play).not.toHaveBeenCalled();
});
