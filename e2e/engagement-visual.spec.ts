import {test,expect} from '@playwright/test';
import path from 'node:path';
import raw1 from '../src/content/last-online/season-1/episode-1.json' with {type:'json'};
import raw2 from '../src/content/last-online/season-1/episode-2.json' with {type:'json'};
import raw3 from '../src/content/last-online/season-1/episode-3.json' with {type:'json'};
import raw4 from '../src/content/last-online/season-1/episode-4.json' with {type:'json'};
import raw5 from '../src/content/last-online/season-1/episode-5.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
const episodes=[raw1,raw2,raw3,raw4,raw5].map(parseEpisode);
import {enterStory,seed,marker,step,zeroState} from './fixtures/story';
const out=path.resolve(process.cwd(),'../evidence/engagement-shots');
for(const [width,height] of [[320,568],[390,844]]){
 test('cinematic key scenes at '+width+'px',async({browser})=>{
  test.setTimeout(120000);
  const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  const cases:[number,string][]=[[0,'ep1_arrival'],[1,'ep2_last_call'],[2,'ep3_public_speak'],[2,'ep3_public_taeyun'],[3,'ep4_records_proof'],[4,'ep5_device_handover'],[4,'ep5_end_junho'],[4,'ep5_end_taeyun'],[4,'ep5_end_self']];
  for(const [idx,id] of cases){
   const page=await ctx.newPage();const ep=episodes[idx];
   await enterStory(page,seed(id,ep,zeroState));
   if(id==='ep2_last_call') for(let i=0;i<3;i++)await step(page,[],ep);
   if(id.startsWith('ep5_end')) while(await marker(page)!=='offer')await step(page,[],ep);
   await expect.poll(()=>page.locator('img').evaluateAll(imgs=>imgs.every(x=>(x as HTMLImageElement).complete&&(x as HTMLImageElement).naturalWidth>0))).toBe(true);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
   for(const button of await page.locator('button:not(.lumi-stage-tap)').all()){
    if(!await button.isVisible())continue;
    const box=(await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(height+1);
   }
   await page.screenshot({path:path.join(out,id+'-'+width+'.png'),animations:'disabled'});await page.close();
  }
  await ctx.close();
 });
}
