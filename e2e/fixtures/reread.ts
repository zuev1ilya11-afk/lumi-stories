import {expect,type Page} from '@playwright/test';
import {getScene,getAvailableChoices} from '../../src/story/engine';
import {createProgressMachine,progressFromDto,progressToDto,type ProgressState} from '../../src/progress/model';
import type {StoryRuntime} from '../../src/story/stories';
import {parseEpisode,type Episode} from '../../src/story/schema';
import {marker,step} from './story';
import last1 from '../../src/content/last-online/season-1/episode-1.json' with {type:'json'};
import last2 from '../../src/content/last-online/season-1/episode-2.json' with {type:'json'};
import last3 from '../../src/content/last-online/season-1/episode-3.json' with {type:'json'};
import last4 from '../../src/content/last-online/season-1/episode-4.json' with {type:'json'};
import last5 from '../../src/content/last-online/season-1/episode-5.json' with {type:'json'};
import rose1 from '../../src/content/house-of-black-roses/season-1/episode-1.json' with {type:'json'};
import rose2 from '../../src/content/house-of-black-roses/season-1/episode-2.json' with {type:'json'};
import rose3 from '../../src/content/house-of-black-roses/season-1/episode-3.json' with {type:'json'};
import rose4 from '../../src/content/house-of-black-roses/season-1/episode-4.json' with {type:'json'};
import rose5 from '../../src/content/house-of-black-roses/season-1/episode-5.json' with {type:'json'};
import pulse1 from '../../src/content/midnight-pulse/season-1/episode-1.json' with {type:'json'};
import pulse2 from '../../src/content/midnight-pulse/season-1/episode-2.json' with {type:'json'};
import memory1 from '../../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
import memory2 from '../../src/content/memory-for-two/season-1/episode-2.json' with {type:'json'};
const published={
  'last-online':[last1,last2,last3,last4,last5],
  'house-of-black-roses':[rose1,rose2,rose3,rose4,rose5],
  'midnight-pulse':[pulse1,pulse2],
  'memory-for-two':[memory1,memory2],
};
export function fixtureRuntime(id:string):StoryRuntime{const episodes=published[id as keyof typeof published].map(parseEpisode);return {id,seasonId:'season-1',episodes,firstEpisode:episodes[0],free:false};}


export async function savedRoute(story:StoryRuntime,completed:number,{partial=false,initial=progressFromDto(null,story.firstEpisode),overrides={}}:{partial?:boolean;initial?:ProgressState;overrides?:Record<string,string>}={}){
 const chosen:Record<string,string>={},scenePath:string[]=[];
 const machine=createProgressMachine({episode:story.firstEpisode,episodes:story.episodes,storyId:story.id,seasonId:story.seasonId,initial,save:async p=>p});
 for(let n=0;n<completed;n++){
  const ep=story.episodes[n];for(let i=0;i<500;i++){
   const at=machine.current(),s=getScene(ep,at.sceneId);scenePath.push(s.id);
   if(s.kind==='terminal')break;
   if(s.choices?.length){const list=getAvailableChoices(s,at.storyState),c=overrides[s.id]?list.find(c=>c.id===overrides[s.id]):list.at(-1);if(!c)throw Error('Missing fixture choice '+s.id);chosen[s.id]=c.id;await machine.choose(c.id);}else await machine.advance();
  }
  if(n<completed-1||partial)await machine.nextEpisode();
 }
 const p=machine.current();return {saved:progressToDto(p,story.episodes.find(e=>e.id===p.episodeId)!,{storyId:story.id,seasonId:story.seasonId}),chosen,scenePath};
}
export async function replayStep(page:Page,episode:Episode,chosen:Record<string,string>){
 const before=await marker(page),id=await page.locator('[data-scene-id]').getAttribute('data-scene-id');
 const scene=episode.scenes.find(s=>s.id===id)!;
 const original=page.locator('button[data-replay-choice="original"]'),locked=page.locator('button[data-replay-choice="locked"]');
 if(await original.count()){
  expect(chosen[id!]).toBeDefined();const choice=scene.choices!.find(c=>c.id===chosen[id!])!;
  await expect(original).toHaveCount(1);await expect(original).toBeEnabled();await expect(original).toContainText(choice.text);
  for(const other of await locked.all())await expect(other).toBeDisabled();
  if(await locked.count()){
   await locked.first().evaluate((el:HTMLButtonElement)=>el.click());expect(await marker(page)).toBe(before);
  }
  await original.click();await expect.poll(()=>marker(page)).not.toBe(before);
 }else await step(page,[],episode);
}
