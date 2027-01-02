import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import e1raw from '../src/content/midnight-pulse/season-1/episode-1.json' with {type:'json'};
import prevRaw from '../src/content/midnight-pulse/season-1/episode-2.json' with {type:'json'};
import e2raw from '../src/content/midnight-pulse/season-1/episode-3.json' with {type:'json'};
import en from '../src/i18n/approved/midnight-pulse-s1-e3.en.json' with {type:'json'};
import de from '../src/i18n/approved/midnight-pulse-s1-e3.de.json' with {type:'json'};
import ko from '../src/i18n/approved/midnight-pulse-s1-e3.ko.json' with {type:'json'};
import {applyEpisodeTranslation} from '../src/i18n/content';
import {parseEpisode,type StoryState,type Scene} from '../src/story/schema';
import {applyChoice,getScene} from '../src/story/engine';
import {enumeratePaths} from '../src/story/validator';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {zeroState} from './fixtures/story';
const e1=parseEpisode(e1raw),prev=parseEpisode(prevRaw),e2=parseEpisode(e2raw),storyId='midnight-pulse',seasonId='season-1';
const firstFlags={};
const initial:ProgressDto={storyId,seasonId,episodeId:e2.id,sceneId:e2.startSceneId,...zeroState,flags:firstFlags};
const fixtures=new Map<string,StoryState>();
outer: for(const old of [ {state:zeroState}, ...enumeratePaths(e1,zeroState).flatMap(a=>enumeratePaths(prev,a.state)) ]){
 for(const path of enumeratePaths(e2,old.state)){
  let state=structuredClone(old.state);
  for(let i=0;i<path.sceneIds.length;i++){
   const scene=getScene(e2,path.sceneIds[i]);if(!fixtures.has(scene.id))fixtures.set(scene.id,structuredClone(state));
   const choice=scene.choices?.find(c=>c.nextSceneId===path.sceneIds[i+1]);
   if(choice)state=applyChoice(state,choice);
  }
  if(fixtures.size===e2.scenes.length)break;
 }
 if(fixtures.size===e2.scenes.length)break outer;
}
// The same signed Telegram fixture drives actual StoryScreen on both viewport widths.
async function setup(page:Page,width:number,language='ru',owned=true,price=149){
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),language);
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_midnight-pulse'));
 const s={progress:{...initial},saves:[] as ProgressDto[],invoices:0,owned,price,continuationAvailable:true as boolean|undefined,rewindPending:false};
 await page.route('http://lumi.test/**',async route=>{
  const req=route.request(),url=new URL(req.url()),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
  let data:unknown;
  if(url.pathname.endsWith('/bootstrap'))data={playerId:'p1',telegramUserId:555111,season1Owned:s.owned,season1PriceStars:s.price,progress:null,storyProgress:[s.progress]};
  else if(url.pathname.endsWith('/payments/status'))data={season1Owned:s.owned,priceStars:s.price,seasonSaleAvailable:s.price>0,continuationAvailable:s.continuationAvailable,episodeRewindPriceStars:49,storyId,seasonId};
  else if(url.pathname.endsWith('/progress')){
   if(req.method()==='PUT'){const dto=req.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);s.saves.push(dto);s.progress=structuredClone(dto);}
   data={progress:url.searchParams.get('storyId')==='last-online'?null:s.progress};
  }else if(url.pathname.endsWith('/chapter-subscription'))data={subscribed:false};
  else if(url.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers,body:''});
  else if(url.pathname.includes('/payments/invoice')){s.invoices++;return route.fulfill({status:400,headers,body:'{}'});}
  else return route.fulfill({status:404,headers,body:'{}'});
  return route.fulfill({status:200,headers,json:data});
 });
 return s;
}
type Store=Awaited<ReturnType<typeof setup>>;
async function open(page:Page,s:Store,sceneId:string,episodeId=e2.id,state?:StoryState){
 s.progress={...initial,episodeId,sceneId,...(state??fixtures.get(sceneId)??{...zeroState,flags:firstFlags})};
 await page.goto('/',{waitUntil:'domcontentloaded'});await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId,{timeout:20000});
 await page.locator('.lumi-season__play').click();
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id',sceneId,{timeout:20000});
}
async function shot(page:Page,scene:Scene,beat:number,lang='ru'){
 const stage=page.locator('[data-testid=story-stage]');
 await expect(stage).toHaveAttribute('data-beat-index',String(beat));
 await expect(stage).toHaveAttribute('data-translation',lang==='ru'?'original':'reviewed');
 const image=page.locator('.lumi-story__backdrop:not(.lumi-art-previous)').last();
 await expect(image).toHaveClass(/is-loaded/);
 await image.evaluate((img:HTMLImageElement)=>img.decode());
 await expect(page.locator('.lumi-story__backdrop.lumi-art-previous')).toHaveCount(0);
 const src=scene.beats?.[beat]?.presentation?.cg??scene.presentation?.cg;
 expect(await image.getAttribute('src')).toContain(src!);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
 const copy=page.locator('.lumi-dialogue__copy');
 // Small screens use the existing scrollable dialogue panel for long text.
 // Prove the whole beat fits or can be scrolled to its last line, not clipped.
 expect(await copy.evaluate(el=>{
  const scrollHeight=el.scrollHeight, clientHeight=el.clientHeight;
  if(scrollHeight<=clientHeight+1)return true;
  if(!['auto','scroll'].includes(getComputedStyle(el).overflowY))return false;
  el.scrollTop=scrollHeight;const reachedBottom=el.scrollTop+clientHeight>=scrollHeight-2;
  el.scrollTop=0;return reachedBottom && clientHeight>=40;
 })).toBe(true);
}
for(const width of [320,390])for(let offset=0;offset<e2.scenes.length;offset+=4)test('Midnight Pulse chapter three scenes '+(offset+1)+'–'+Math.min(offset+4,e2.scenes.length)+' and all beats '+width,async({page},info)=>{
 test.setTimeout(240000);const s=await setup(page,width);
 expect(fixtures.size).toBe(e2.scenes.length);
 for(const scene of e2.scenes.slice(offset,offset+4)){
  await open(page,s,scene.id);
  for(let i=0;i<Math.max(1,scene.beats?.length??0);i++){
   if(i){await page.locator('.lumi-dialogue__advance').click();}
   await shot(page,scene,i);
   if(width===390 || i===0) await page.screenshot({path:info.outputPath(scene.id+'-'+i+'.png'),animations:'disabled'});
  }
  if(scene.choices?.length)await expect(page.locator('.lumi-choice')).toHaveCount(scene.choices.length);
 }
 expect(s.invoices).toBe(0);
});
for(const [lang,pack] of [['en',en],['de',de],['ko',ko]] as const)test('chapter three locale '+lang+' longest lines and choices on 320px',async({page},info)=>{
 test.setTimeout(120000);const s=await setup(page,320,lang),localized=applyEpisodeTranslation(e2,pack);
 const samples=[...localized.scenes.filter(v=>v.choices?.length).map(v=>({scene:v,index:0})),...localized.scenes.flatMap(v=>(v.beats??[]).map((b,index)=>({scene:v,index,length:b.text.length}))).sort((a,b)=>b.length-a.length).slice(0,6)];
 for(const {scene,index} of samples){
  await open(page,s,scene.id);
  for(let i=0;i<index;i++)await page.locator('.lumi-dialogue__advance').click();
  await shot(page,scene,index,lang);
  await page.screenshot({path:info.outputPath(scene.id+'-'+index+'.png'),animations:'disabled'});
 }
 expect(s.invoices).toBe(0);
});

test('E3 390 authored motion is active and respects reduced-motion preference',async({page})=>{
 const s=await setup(page,390);await page.emulateMedia({reducedMotion:'no-preference'});
 await open(page,s,'e3_cashier');
 const camera=page.locator('.lumi-camera');
 await expect(camera).toHaveAttribute('data-motion','slow-zoom');
 await expect.poll(()=>camera.evaluate(el=>el.getAnimations().some(a=>a instanceof CSSAnimation))).toBe(true);
 const motion=await camera.evaluate(el=>{
  const a=el.getAnimations().find(x=>x instanceof CSSAnimation)!;
  const d=Number(a.effect!.getTiming().duration);a.pause();a.currentTime=1300;
  return {duration:d,scale:new DOMMatrix(getComputedStyle(el).transform).a};
 });
 expect(motion.duration).toBeLessThanOrEqual(5500);expect(motion.scale).toBeGreaterThan(1.005);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect.poll(()=>camera.evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
 expect(s.invoices).toBe(0);
});
