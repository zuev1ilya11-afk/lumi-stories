import {it,expect} from 'vitest';
import raw from '../../content/house-of-black-roses/season-2/episode-5.json';
import {parseEpisode} from '../../story/schema';
import {getSceneBeats,getScenePresentation} from '../story/presentation';
import {cueForScene} from './sceneAudio';
it('E5 exact three authored clock chimes, no repeats, wrong effects or looped ambience across 113 beats',()=>{const ep=parseEpisode(raw);let total=0;const actual=[];for(const s of ep.scenes)for(const [i,b]of getSceneBeats(s).entries()){const cue=cueForScene('house-of-black-roses',s,getScenePresentation(s,b),i);expect(cue.ambient).toBeUndefined();expect(cue.music).toBeTruthy();if(cue.effect){expect(cue.effectBeat).toBe(i);actual.push([s.id,i,cue.effect]);}total++;}expect(total).toBe(113);expect(actual).toEqual([['br2e5_enter',2,'chime'],['br2e5_second',0,'chime'],['br2e5_end',0,'chime']]);});
