import e1Raw from '../rosesSeason2/contract.json' with {type:'json'};
import e2Raw from '../rosesSeason2E2/contract.json' with {type:'json'};
import {STORY,SEASON,EPISODE,transitionRosesS2,type RosesS2Progress,type Ending} from '../rosesSeason2/contract.ts';
import {initializeE2,transitionE2,type E2Progress} from '../rosesSeason2E2/contract.ts';
import {PREVIOUS_GRAPH_SHA,type FrozenE2} from './contract.ts';
// Synthetic test paths through the unchanged actual E1/E2 server reducers.
export function priorTerminals():FrozenE2[]{
 const out:FrozenE2[]=[];
 const e1=new Map(e1Raw.premiere.scenes.map(s=>[s.id,s])),e2=new Map(e2Raw.episode.scenes.map(s=>[s.id,s]));
 for(const r of ['adrian','lucian','self','house'] as Ending[]){
  const origin:RosesS2Progress={storyId:STORY,seasonId:SEASON,episodeId:EPISODE,sceneId:e1Raw.premiere.startSceneId,junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{br2e1_s1_final:r}};
  function walk1(p:RosesS2Progress,rev:number){
   const s=e1.get(p.sceneId)!;
   if(s.kind==='terminal'){
    const preview={origin,current:p,revision:rev};const from=initializeE2(p)!;
    function walk2(q:E2Progress,revision:number){
     const n=e2.get(q.sceneId)!;if(n.kind==='terminal'){out.push({preview,origin:from,current:q,revision,graphSha:PREVIOUS_GRAPH_SHA});return;}
     for(const a of n.choices?.length?n.choices.map(c=>({kind:'choose' as const,choiceId:c.id})):[{kind:'advance' as const}]){const next=transitionE2(p,q,a);if(next)walk2(next,revision+1);}
    }
    walk2(from,0);return;
   }
   for(const a of s.choices?.length?s.choices.map(c=>({kind:'choose' as const,choiceId:c.id})):[{kind:'advance' as const}]){const n=transitionRosesS2(p,a);if(n)walk1(n,rev+1);}
  }walk1(origin,0);
 }
 return out;
}
