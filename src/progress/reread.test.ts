import {describe,expect,it} from 'vitest';
import {getAvailableChoices,getScene} from '../story/engine';
import {getStoryRuntime,type StoryRuntime} from '../story/stories';
import {parseEpisode,type Episode} from '../story/schema';
import {createProgressMachine,progressFromDto,type ProgressState} from './model';
import {completedEpisodes,createRereadSession} from './reread';
import premiereRaw from '../content/last-online/season-2/episode-1.json';
import firstEndings from '../test/fixtures/s1-ending-fixtures.json';

type Overrides=Record<string,string>;
async function record(story:StoryRuntime,complete:number,overrides:Overrides={},partial=false,initial=progressFromDto(null,story.firstEpisode)){
 const chosen:Record<string,string>={};
 const machine=createProgressMachine({episode:story.firstEpisode,episodes:story.episodes,storyId:story.id,seasonId:story.seasonId,initial,save:async p=>p});
 for(let n=0;n<complete;n++){
  const ep=story.episodes[n];
  for(let i=0;i<500;i++){
   const at=machine.current(),s=getScene(ep,at.sceneId);
   if(s.kind==='terminal')break;
   if(s.choices?.length){const list=getAvailableChoices(s,at.storyState);const c=overrides[s.id]?list.find(c=>c.id===overrides[s.id]):list.at(-1);if(!c)throw Error('Missing fixture choice '+s.id);chosen[`${ep.id}:${s.id}`]=c.id;await machine.choose(c.id);}else await machine.advance();
  }
  expect(getScene(ep,machine.current().sceneId).kind).toBe('terminal');
  if(n<complete-1||partial)await machine.nextEpisode();
 }
 if(partial){
  const ep=story.episodes[complete];for(let i=0;i<500;i++){
   const at=machine.current(),s=getScene(ep,at.sceneId);if(s.kind==='terminal')throw Error('Expected incomplete episode');
   if(s.choices?.length){const c=getAvailableChoices(s,at.storyState).at(-1)!;await machine.choose(c.id);break;}else await machine.advance();
  }
 }
 return {saved:machine.current(),chosen};
}
async function verifyReplay(story:StoryRuntime,saved:ProgressState,chosen:Record<string,string>,initial?:ProgressState){
 const before=structuredClone(saved),replay=createRereadSession(story,saved,initial),ids:string[]=[];
 for(let i=0;i<1000;i++){
  const p=replay.machine.current(),ep=replay.episodes.find(e=>e.id===p.episodeId)!;const s=getScene(ep,p.sceneId);
  ids.push(s.id);
  if(s.kind==='terminal'){
   const next=await replay.machine.nextEpisode();if(next===p)break;continue;
  }
  const available=getAvailableChoices(s,p.storyState);
  if(available.length){
   const expected=chosen[`${ep.id}:${s.id}`];expect(replay.chosenChoiceId(p)).toBe(expected);
   for(const c of available.filter(c=>c.id!==expected))await expect(replay.machine.choose(c.id)).rejects.toThrow();
   await expect(replay.machine.advance()).rejects.toThrow();
   await replay.machine.choose(expected);
  }else await replay.machine.advance();
 }
 expect(saved).toEqual(before);
 const at=replay.machine.current();expect(getScene(replay.episodes.at(-1)!,at.sceneId).kind).toBe('terminal');
 return {ids,at};
}

describe('canonical read-only rereading',()=>{
 it.each(['last-online','house-of-black-roses','midnight-pulse','memory-for-two'])('follows exactly chosen non-first branches for %s, stops before unread chapters',async id=>{
  const story=getStoryRuntime(id),{saved,chosen}=await record(story,1,{},true);
  expect(completedEpisodes(story,saved).map(x=>x.id)).toEqual([story.firstEpisode.id]);
  await verifyReplay(story,saved,chosen);
 });
 it.each(['last-online','midnight-pulse','memory-for-two'])('reconstructs exact state at a finished season for %s',async id=>{
  const story=getStoryRuntime(id),{saved,chosen}=await record(story,story.episodes.length);
  const r=await verifyReplay(story,saved,chosen);expect(r.at).toEqual(saved);
 });
 it('fails closed for missing or inconsistent flags, impossible score, or unread story',async()=>{
  const story=getStoryRuntime('last-online'),{saved}=await record(story,1);
  const flags={...saved.storyState.flags};delete flags[Object.keys(flags)[0]];
  for(const candidate of [progressFromDto(null,story.firstEpisode),{...saved,storyState:{...saved.storyState,flags}}, {...saved,storyState:{...saved.storyState,truthScore:9999}}])expect(()=>createRereadSession(story,candidate)).toThrow();
 });
 it('supports proven redundant E2 legacy aliases but blocks conflicting historic choice metadata',async()=>{
  const story=getStoryRuntime('last-online'),{saved,chosen}=await record(story,2);
  expect(saved.storyState.flags.ep2_phone_response).toBe('lie');
  const legacy=structuredClone(saved);legacy.storyState.flags.ep2_legacy_normalized=true;legacy.storyState.flags.lied_taeyun_number=true;
  const replay=await verifyReplay(story,legacy,chosen);expect(replay.at).toEqual(saved);
  legacy.storyState.flags.pressed_taeyun_number=true;expect(()=>createRereadSession(story,legacy)).toThrow('CANONICAL_ROUTE_UNRECOVERABLE');
 });
 it('accepts a legacy E5 terminal ID as redundant ending evidence only when the exact complete history matches',async()=>{
  const story=getStoryRuntime('last-online'),{saved,chosen}=await record(story,5);
  const legacy=structuredClone(saved);delete legacy.storyState.flags.ep5_ending;
  expect((await verifyReplay(story,legacy,chosen)).at).toEqual(saved);
  expect(Object.hasOwn(legacy.storyState.flags,'ep5_ending')).toBe(false);
 });
 it('does not guess two Rose E4/E5 proof orders that collapse to the same snapshot',async()=>{
  const story=getStoryRuntime('house-of-black-roses');
  const a=await record(story,5,{gothic_ep4_evidence_choice:'gothic4_release_proof',gothic_ep5_proof_choice:'gothic5_proof_crow'});
  const b=await record(story,5,{gothic_ep4_evidence_choice:'gothic4_crow_proof',gothic_ep5_proof_choice:'gothic5_proof_release'});
  expect(a.saved).toEqual(b.saved);expect(a.chosen).not.toEqual(b.chosen);
  const r=createRereadSession(story,a.saved);expect(r.limited).toBe(true);expect(r.episodes.map(e=>e.id)).toEqual(story.episodes.slice(0,3).map(e=>e.id));await verifyReplay(story,a.saved,a.chosen);
 });
 it('uses the independent S2 origin and follows its original route to the exact final',async()=>{
  const ep=parseEpisode(premiereRaw);const story:StoryRuntime={id:'last-online',seasonId:'season-2',firstEpisode:ep,episodes:[ep],free:true};
  const initial:ProgressState={episodeId:ep.id,sceneId:ep.startSceneId,storyState:structuredClone(firstEndings.self.state)};
  const {saved,chosen}=await record(story,1,{},false,initial);
  expect(()=>createRereadSession(story,saved)).toThrow();
  expect((await verifyReplay(story,saved,chosen,initial)).at).toEqual(saved);
 });
});

describe('verified S1 chapter entry', () => {
  it.each(['last-online','house-of-black-roses','midnight-pulse','memory-for-two','white-noise'])(
    'starts E2 with exactly the E1 state and preserves the saved choices of %s', async id => {
      const story=getStoryRuntime(id), [,second,third]=story.episodes;
      const first=await record(story,1);
      const {saved,chosen}=await record(story,2);
      const before=structuredClone(saved);
      const replay=createRereadSession(story,saved,undefined,second.id);
      expect(replay.machine.current()).toEqual({episodeId:second.id,sceneId:second.startSceneId,storyState:first.saved.storyState});
      for(let step=0;step<500;step++){
        const p=replay.machine.current(),scene=getScene(second,p.sceneId);
        if(scene.kind==='terminal')break;
        if(!scene.choices?.length){await replay.machine.advance();continue;}
        const actual=chosen[second.id+':'+scene.id];
        expect(replay.chosenChoiceId(p)).toBe(actual);
        for(const alternative of getAvailableChoices(scene,p.storyState).filter(c=>c.id!==actual))
          await expect(replay.machine.choose(alternative.id)).rejects.toThrow('CANONICAL_CHOICE_LOCKED');
        await replay.machine.choose(actual);
      }
      expect(await replay.machine.nextEpisode()).toEqual(before);
      expect(saved).toEqual(before);
      expect(()=>createRereadSession(story,saved,undefined,third.id)).toThrow('CANONICAL_ROUTE_UNRECOVERABLE');
    }
  );
  it('cannot start ambiguous Rose chapters or jump from the verified prefix into them',async()=>{
    const story=getStoryRuntime('house-of-black-roses');
    const overrides={gothic_ep4_evidence_choice:'gothic4_release_proof',gothic_ep5_proof_choice:'gothic5_proof_crow'};
    const {saved}=await record(story,5,overrides);
    const [,second,third,fourth,fifth]=story.episodes;
    const reread=createRereadSession(story,saved,undefined,second.id);
    expect(reread.limited).toBe(true);
    expect(reread.episodes.at(-1)?.id).toBe(third.id);
    for(const ep of [fourth,fifth])expect(()=>createRereadSession(story,saved,undefined,ep.id)).toThrow('CANONICAL_ROUTE_UNRECOVERABLE');
  });
  it('keeps the existing signed-origin S2 path separate',async()=>{
    const ep=parseEpisode(premiereRaw);
    const story:StoryRuntime={id:'last-online',seasonId:'season-2',firstEpisode:ep,episodes:[ep],free:true};
    const origin={episodeId:ep.id,sceneId:ep.startSceneId,storyState:structuredClone(firstEndings.self.state)};
    const {saved}=await record(story,1,{},false,origin);
    expect(()=>createRereadSession(story,saved,origin,ep.id)).toThrow('CANONICAL_ROUTE_UNRECOVERABLE');
    expect(createRereadSession(story,saved,origin).machine.current()).toEqual(origin);
  });
});
