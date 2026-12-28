import {expect,it} from 'vitest';
import {episodes} from './episodes';
import {resolveNextScene,getAvailableChoices} from './engine';
import {enumeratePaths} from './validator';
import type {Episode, StoryState} from './schema';
const zero:StoryState={junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}};
function beforeFirstDecision(episode:Episode,state:StoryState){let id=episode.startSceneId,n=0;const seen=new Set<string>();while(id){if(seen.has(id))throw Error('cycle');seen.add(id);const s=episode.scenes.find(x=>x.id===id)!;n+=s.kind==='message'?1:s.beats?.length??1;if(getAvailableChoices(s,state).length)return n;id=resolveNextScene(s,state)??'';}throw Error('no choice');}
it('first chapter reaches the first meaningful decision within twelve reading fragments',()=>expect(beforeFirstDecision(episodes[0],zero)).toBeLessThanOrEqual(12));
it('second chapter reaches its first real choice in at most 32 reading fragments for every valid E1 ending',()=>{let max=0;for(const p of enumeratePaths(episodes[0],zero))max=Math.max(max,beforeFirstDecision(episodes[1],p.state));expect(max).toBeLessThanOrEqual(32);});
it('keeps the first narrative hook and the three alternate second-chapter mornings',()=>{expect(episodes[0].scenes[0].beats?.[0].text).toContain('адрес');for(const id of ['ep2_morning_called','ep2_morning_saved','ep2_morning_replied'])expect(episodes[1].scenes.some(s=>s.id===id)).toBe(true)});
it('condenses repeated investigative exposition without removing complete scenes from chapters 3 and 4',()=>{expect(episodes[2].scenes).toHaveLength(49);expect(episodes[3].scenes).toHaveLength(51);expect(episodes[2].scenes.reduce((n,s)=>n+s.beats!.length,0)).toBeLessThanOrEqual(212);expect(episodes[3].scenes.reduce((n,s)=>n+s.beats!.length,0)).toBeLessThanOrEqual(189);});
