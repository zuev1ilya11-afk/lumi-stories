import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import {VIDEO_CUTAWAYS,type Cutaway} from '../src/features/story/videoCutaways';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {zeroState,marker} from './fixtures/story';
import {fixtureRuntime,savedRoute,replayStep} from './fixtures/reread';
const storyId='house-of-black-roses',seasonId='season-1';
const store=(progress:ProgressDto)=>({progress:structuredClone(progress),saves:[] as ProgressDto[],invoices:0,requests:[] as string[]});
const seed=(shot:Cutaway):ProgressDto=>({storyId,seasonId,episodeId:shot.episodeId,sceneId:shot.sceneId,...zeroState});
async function setup(page:Page,s:ReturnType<typeof store>,width:number,opts:{reduced?:boolean;saveData?:boolean;slow?:boolean;error?:boolean}={}){
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:opts.reduced?'reduce':'no-preference'});
 await page.addInitScript(()=>{const events:unknown[]=[];(window as any).__cutawayEvents=events;for(const name of ['playing','timeupdate','ended','waiting','error'])document.addEventListener(name,e=>{if(e.target instanceof HTMLVideoElement){const v=e.target;if(v.currentSrc.includes('/cutaways/'))events.push({name,muted:v.muted,inline:v.playsInline,loop:v.loop,controls:v.controls,ready:v.readyState,src:v.currentSrc,time:v.currentTime,paused:v.paused})}},true);});
 if(opts.saveData)await page.addInitScript(()=>Object.defineProperty(navigator,'connection',{configurable:true,value:Object.assign(new EventTarget(),{saveData:true,effectiveType:'4g'})}));
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_house-of-black-roses'));
 page.on('request',r=>{if(r.url().includes('/cutaways/'))s.requests.push(r.url())});
 if(opts.slow||opts.error)await page.route('**/cutaways/*.mp4',async r=>{if(opts.slow)await new Promise(resolve=>setTimeout(resolve,4500));await r.abort('failed').catch(()=>undefined)});
 await page.route('http://lumi.test/**',async route=>{
  const req=route.request(),u=new URL(req.url()),h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:h,body:''});
  let data:unknown;
  if(u.pathname.endsWith('/bootstrap'))data={playerId:'p1',telegramUserId:555111,season1Owned:true,season1PriceStars:249,progress:null,storyProgress:[s.progress]};
  else if(u.pathname.endsWith('/payments/status'))data={season1Owned:true,priceStars:249,seasonSaleAvailable:true,episodeRewindPriceStars:49,storyId,seasonId};
  else if(u.pathname.endsWith('/progress')){if(req.method()==='PUT'){const v=req.postDataJSON() as ProgressDto;s.progress=structuredClone(v);s.saves.push(v)}data={progress:u.searchParams.get('storyId')===storyId?s.progress:null};}
  else if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers:h,body:''});
  else if(u.pathname.endsWith('/chapter-subscription'))data={subscribed:false};
  else if(u.pathname.includes('/payments/invoice')||u.pathname.includes('/payments/rewind/invoice')){s.invoices++;return route.fulfill({status:400,headers:h,body:'{}'});}
  else return route.fulfill({status:404,headers:h,body:'{}'});
  return route.fulfill({status:200,headers:h,json:data});
 });
}
async function open(page:Page,s:ReturnType<typeof store>){
 await page.goto('/',{waitUntil:'domcontentloaded'});await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId,{timeout:20000});
 expect(s.requests).toEqual([]);await page.locator('.lumi-season__play').click();await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id',s.progress.sceneId,{timeout:20000});
}
async function toBeat(page:Page,beat:number){const stage=page.locator('[data-testid=story-stage]');for(let i=0;i<beat*3+2;i++){if(await stage.getAttribute('data-beat-index')===String(beat))return;await page.locator('.lumi-dialogue__advance').click();}throw Error('missing target beat '+beat)}
const still=(page:Page)=>page.locator('.lumi-story__backdrop.is-loaded:not(.lumi-art-previous)').last();
const video=(page:Page)=>page.getByTestId('scene-video-cutaway');
async function assertStill(page:Page,shot:Cutaway){await expect(still(page)).toBeVisible({timeout:20000});expect(await still(page).getAttribute('src')).toContain(shot.poster);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);}
for(const width of [320,390])for(const shot of VIDEO_CUTAWAYS)test('native muted cutaway '+shot.sceneId+' '+width,async({page},info)=>{
 test.setTimeout(80000);const s=store(seed(shot));await setup(page,s,width);await open(page,s);await toBeat(page,shot.beatIndex);await assertStill(page,shot);
 // The media source is the one exact mapped clip; no other clip prefetched.
 await expect.poll(()=>s.requests.some(x=>x.endsWith(shot.video)),{timeout:10000}).toBe(true);
 expect(s.requests.every(x=>x.endsWith(shot.video))).toBe(true);
 await expect.poll(()=>page.evaluate(()=>((window as any).__cutawayEvents as any[]).some(e=>e.name==='playing'&&e.ready>=2)),{timeout:8000}).toBe(true);
 const native=await page.evaluate(()=>((window as any).__cutawayEvents as any[]).find(e=>e.name==='playing'));
 expect(native.muted).toBe(true);expect(native.inline).toBe(true);expect(native.loop).toBe(false);expect(native.controls).toBe(false);expect(native.src).toContain(shot.video);
 await expect.poll(()=>page.evaluate(()=>((window as any).__cutawayEvents as any[]).some(e=>e.name==='timeupdate'&&e.time>0.1)),{timeout:8000}).toBe(true);
 if(await video(page).count()){await expect(video(page)).toHaveCSS('object-position',await still(page).evaluate(el=>getComputedStyle(el).objectPosition));await page.screenshot({path:info.outputPath('playing.png'),animations:'allow'});}
 if(shot===VIDEO_CUTAWAYS[0]){ // Tap while clip is playing to reveal/advance; no save before scene transition.
  const before=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(before);await page.locator('.lumi-dialogue__advance').click();await expect(video(page)).toHaveCount(0);expect(s.saves).toHaveLength(0);
 }else{await expect(video(page)).toHaveCount(0,{timeout:9000});await assertStill(page,shot);}
 expect(s.invoices).toBe(0);expect(s.saves).toHaveLength(0);
});
for(const width of [320,390])for(const mode of ['slow','error','reduced','saveData'] as const)test('optional cutaway fallback '+mode+' '+width,async({page},info)=>{
 test.setTimeout(60000);const shot=VIDEO_CUTAWAYS[1],s=store(seed(shot));await setup(page,s,width,{[mode]:true});await open(page,s);await assertStill(page,shot);
 if(mode==='slow'||mode==='error')await expect.poll(()=>s.requests.length,{timeout:15000}).toBeGreaterThan(0);
 await expect(video(page)).toHaveCount(0,{timeout:4500});await assertStill(page,shot);
 if(mode==='reduced'||mode==='saveData')expect(s.requests).toHaveLength(0);
 await page.screenshot({path:info.outputPath('poster-fallback.png'),animations:'disabled'});
 const before=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(before);expect(s.invoices).toBe(0);expect(s.saves).toHaveLength(0);
});
test('canonical reread keeps original choices and no writes even with video enabled',async({page})=>{
 test.setTimeout(120000);const runtime=fixtureRuntime(storyId);const {saved,chosen}=await savedRoute(runtime,1,{partial:true});const s=store(saved);await setup(page,s,390);await page.goto('/');
 await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId,{timeout:20000});await page.getByRole('button',{name:'Перечитать с начала'}).click();await expect(page.locator('[data-replay="true"][data-scene-id]')).toBeVisible();
 for(let i=0;i<150;i++){const stage=page.locator('[data-testid=story-stage]');if(await stage.getAttribute('data-scene-id')==='gothic_ep1_rules_choice')break;await replayStep(page,runtime.firstEpisode,chosen);}
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id','gothic_ep1_rules_choice');await expect.poll(()=>s.requests.some(x=>x.includes('adrian-warning.mp4'))).toBe(true);
 for(let i=0;i<15&&!(await page.locator('.lumi-choice').count());i++)await page.locator('.lumi-dialogue__advance').click();
 expect(await page.locator('.lumi-choice').count()).toBe(3);expect(await page.locator('.lumi-choice:disabled').count()).toBe(2);expect(s.saves).toHaveLength(0);expect(s.invoices).toBe(0);expect(s.progress).toEqual(saved);
});
