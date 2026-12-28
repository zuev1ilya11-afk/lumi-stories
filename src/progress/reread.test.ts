import {describe,expect,it} from 'vitest';
import {getAvailableChoices} from '../story/engine';
import {getStoryRuntime} from '../story/stories';
import {progressFromDto} from './model';
import {completedEpisodes,createRereadSession} from './reread';

describe('isolated rereading',()=>{
  const story=getStoryRuntime('house-of-black-roses');
  const first=story.episodes[0], second=story.episodes[1];
  const base=progressFromDto(null,first);
  const completedFirst={...base,episodeId:second.id,sceneId:second.startSceneId,storyState:{junhoScore:9,taeyunScore:4,truthScore:2,riskScore:1,flags:{original:true}}};
  it('only exposes completed chapters, never an unfinished or future chapter',()=>{
    expect(completedEpisodes(story,base)).toEqual([]);
    expect(completedEpisodes(story,completedFirst).map(e=>e.id)).toEqual([first.id]);
    const terminal=second.scenes.find(s=>s.kind==='terminal')!;
    expect(completedEpisodes(story,{...completedFirst,sceneId:terminal.id}).map(e=>e.id)).toEqual([first.id,second.id]);
    expect(()=>createRereadSession(story,base)).toThrow();
  });
  it('starts fresh, keeps canonical state unchanged and cannot enter unread chapters',async()=>{
    const original=structuredClone(completedFirst);
    const replay=createRereadSession(story,completedFirst);
    expect(replay.machine.current()).toEqual(base);
    expect(replay.episodes).toEqual([first]);
    let steps=0;
    while(steps++<500){
      const p=replay.machine.current(), scene=first.scenes.find(s=>s.id===p.sceneId)!;
      if(scene.kind==='terminal')break;
      const available=getAvailableChoices(scene,p.storyState)[0];
      // The first complete default path is covered by the browser fixture; here ensure all local writes remain isolated.
      if(available){await replay.machine.choose(available.id);}else if(scene.choices?.length){break;}else await replay.machine.advance();
    }
    expect(completedFirst).toEqual(original);
    const p=replay.machine.current();
    expect(first.scenes.find(s=>s.id===p.sceneId)!.kind).toBe('terminal');
    expect(await replay.machine.nextEpisode()).toEqual(p);
    expect(replay.machine.current().episodeId).toBe(first.id);
  });
  it('uses the linked story only, including the completed pilot with four unavailable chapters',()=>{
    const pilot=getStoryRuntime('memory-for-two'), initial=progressFromDto(null,pilot.firstEpisode);
    const progress={...initial,sceneId:pilot.firstEpisode.scenes.find(s=>s.kind==='terminal')!.id};
    expect(completedEpisodes(pilot,progress).length).toBe(1);
    expect(createRereadSession(pilot,progress).episodes.length).toBe(1);
  });
});
