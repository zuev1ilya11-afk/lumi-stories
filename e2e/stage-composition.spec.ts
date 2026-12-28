import {test,expect} from '@playwright/test';
import {enterStory,seed,episodeOne,episodeTwo,inheritedState} from './fixtures/story';
import {parseEpisode} from '../src/story/schema';
import e3 from '../src/content/last-online/season-1/episode-3.json' with {type:'json'};
import e4 from '../src/content/last-online/season-1/episode-4.json' with {type:'json'};
import e5 from '../src/content/last-online/season-1/episode-5.json' with {type:'json'};
const episodeThree=parseEpisode(e3),episodeFour=parseEpisode(e4),episodeFive=parseEpisode(e5);
const cases=[
 {id:'ep1_move_in',ep:episodeOne},
 {id:'ep1_campus_cafe',ep:episodeOne},
 {id:'ep1_scandal_aftertaste',ep:episodeOne},
 {id:'ep1_building',ep:episodeOne},
 {id:'ep2_mina',ep:episodeTwo},
 {id:'ep2_archive_permission',ep:episodeTwo},
 {id:'ep5_archive_arrival',ep:episodeFive},
 {id:'ep5_morning',ep:episodeFive},
 {id:'ep1_university_gate',ep:episodeOne},
 {id:'ep2_morning',ep:episodeTwo},
 {id:'ep2_event',ep:episodeTwo},
 {id:'ep2_call',ep:episodeTwo},
 {id:'ep2_last_call',ep:episodeTwo},
 {id:'ep2_rooftop',ep:episodeTwo},
 {id:'ep2_lift_checkpoint',ep:episodeTwo},
 {id:'ep3_contact_taeyun',ep:episodeThree},
 {id:'ep4_morning',ep:episodeFour},
 {id:'ep5_device_handover',ep:episodeFive},
 {id:'ep5_junho_epilogue',ep:episodeFive},
];
for(const {id,ep} of cases)test('composition '+id,async({page})=>{
 await enterStory(page,seed(id,ep,ep===episodeOne?undefined:inheritedState('trust')));
 await expect(page.locator('[data-testid="story-stage"]')).toHaveAttribute('data-scene-id',id);
 await page.locator('.lumi-story__backdrop.is-loaded').last().waitFor();
 for(let i=0;i<5 && await page.locator('.lumi-actor').count()===0;i++) await page.locator('.lumi-dialogue__advance').click();
 await page.locator('.lumi-actor img.is-loaded').last().waitFor({timeout:5000});
 await expect(page.locator('.lumi-stage-layers')).toHaveAttribute('data-depth-stage','true');
 await expect(page.locator('.lumi-camera .lumi-actor').first()).toBeVisible();
 const positioned=await page.locator('.lumi-actor').evaluateAll(nodes=>nodes.every(node=>node.closest('.lumi-camera')!==null));
 expect(positioned).toBe(true);
 expect(await page.locator('.lumi-actor-motion').first().evaluate(n=>getComputedStyle(n).animationName)).toBe('none');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 if(['ep1_move_in','ep1_campus_cafe','ep1_scandal_aftertaste','ep2_mina','ep5_morning'].includes(id)){
   await expect(page.locator('.lumi-foreground')).toHaveCount(1);
   const mask=await page.locator('.lumi-foreground').evaluate(n=>({clip:getComputedStyle(n).clipPath,z:getComputedStyle(n).zIndex,src:(n as HTMLImageElement).src,ready:(n as HTMLImageElement).complete}));
   expect(mask.clip).toContain('polygon');expect(mask.z).toBe('3');expect(mask.ready).toBe(true);
   expect(mask.src).toEqual(await page.locator('.lumi-story__backdrop.is-loaded').last().evaluate(n=>(n as HTMLImageElement).src));
 }
 await page.screenshot({path:(process.env.LUMI_STAGE_SHOTS??'/tmp/lumi-stage-before')+'/'+id+'.png'});
});

test('normal motion shares camera and honours reduced motion',async({page})=>{
 await enterStory(page,seed('ep1_campus_cafe'),false);
 await expect(page.locator('.lumi-foreground')).toHaveCount(1);
 const particles=page.locator('.lumi-scene-particles');
 await expect(particles).toHaveAttribute('data-atmosphere','daylight');
 await expect(particles.locator('i')).toHaveCount(10);
 expect(await particles.locator('i').first().evaluate(n=>getComputedStyle(n).animationName)).toBe('lumi-particle-drift');
 const air=page.locator('.lumi-ambient');
 expect(await air.evaluate(n=>getComputedStyle(n,'::after').animationName)).toBe('lumi-scene-air');
 const camera=page.locator('.lumi-camera'),actor=page.locator('.lumi-actor-motion').first();
 await expect.poll(()=>actor.evaluate(n=>getComputedStyle(n).animationName)).toBe('lumi-actor-breath');
 expect(await camera.evaluate(n=>getComputedStyle(n).animationName)).not.toBe('none');
 if(process.env.LUMI_MOTION_FRAMES){
   await page.locator('.lumi-story__backdrop.is-loaded').last().waitFor();
   await page.locator('.lumi-actor img.is-loaded').last().waitFor();
   for(let i=0;i<36;i++){
      await page.screenshot({path:process.env.LUMI_MOTION_FRAMES+'/'+String(i).padStart(3,'0')+'.png'});
      await page.waitForTimeout(100);
   }
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect.poll(()=>actor.evaluate(n=>getComputedStyle(n).animationName)).toBe('none');
 await expect.poll(()=>camera.evaluate(n=>getComputedStyle(n).animationName)).toBe('none');
 await expect.poll(()=>air.evaluate(n=>getComputedStyle(n,'::after').animationName)).toBe('none');
 await expect(particles).toBeHidden();
});
test('narrow mobile retains foreground and no overflow',async({page})=>{
 await page.setViewportSize({width:320,height:640});
 await enterStory(page,seed('ep2_mina',episodeTwo,inheritedState('trust')));
 await expect(page.locator('.lumi-foreground')).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 if(process.env.LUMI_STAGE_SHOTS)await page.screenshot({path:process.env.LUMI_STAGE_SHOTS+'/ep2_mina-320.png'});
});
