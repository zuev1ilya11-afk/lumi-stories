import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import e1raw from '../src/content/white-noise/season-1/episode-1.json' with {type:'json'};
import e2raw from '../src/content/white-noise/season-1/episode-2.json' with {type:'json'};
import en from '../src/i18n/approved/white-noise-s1-e2.en.json' with {type:'json'};
import de from '../src/i18n/approved/white-noise-s1-e2.de.json' with {type:'json'};
import ko from '../src/i18n/approved/white-noise-s1-e2.ko.json' with {type:'json'};
import {applyEpisodeTranslation} from '../src/i18n/content';
import {parseEpisode,type StoryState,type Scene} from '../src/story/schema';
import {applyChoice,getScene} from '../src/story/engine';
import {enumeratePaths} from '../src/story/validator';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {zeroState} from './fixtures/story';
const e1=parseEpisode(e1raw),e2=parseEpisode(e2raw),storyId='white-noise',seasonId='season-1';
const firstFlags={wn_c1:'A',wn_c2:'A',wn_c3:'A',wn_c4:'A',wn_c5:'A'};
const initial:ProgressDto={storyId,seasonId,episodeId:e2.id,sceneId:e2.startSceneId,...zeroState,flags:firstFlags};
const fixtures=new Map<string,StoryState>();
for(const old of enumeratePaths(e1,zeroState)){
 for(const path of enumeratePaths(e2,old.state)){
  let state=structuredClone(old.state);
  for(let i=0;i<path.sceneIds.length;i++){
   const scene=getScene(e2,path.sceneIds[i]);if(!fixtures.has(scene.id))fixtures.set(scene.id,structuredClone(state));
   const choice=scene.choices?.find(c=>c.nextSceneId===path.sceneIds[i+1]);
   if(choice)state=applyChoice(state,choice);
  }
  if(fixtures.size===e2.scenes.length)break;
 }
 if(fixtures.size===e2.scenes.length)break;
}
async function setup(page:Page,width:number,language='ru',owned=true,price=149){
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),language);
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_white-noise'));
 const s={progress:{...initial},saves:[] as ProgressDto[],invoices:0,owned,price,continuationAvailable:true as boolean|undefined,rewindPending:false};
 await page.route('http://lumi.test/**',async route=>{
  const req=route.request(),url=new URL(req.url()),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
  let data:unknown;
  if(url.pathname.endsWith('/bootstrap'))data={playerId:'p1',telegramUserId:555111,season1Owned:s.owned,season1PriceStars:s.price,progress:null,storyProgress:[s.progress]};
  else if(url.pathname.endsWith('/payments/status'))data={season1Owned:s.owned,priceStars:s.price,seasonSaleAvailable:s.price>0,continuationAvailable:s.continuationAvailable,episodeRewindPriceStars:49,storyId,seasonId};
  else if(url.pathname.endsWith('/progress')){
   if(req.method()==='PUT'){const dto=req.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);if(s.rewindPending&&dto.episodeId===e2.id)return route.fulfill({status:409,headers,json:{error:'WHITE_NOISE_E1_REWIND_PENDING'}});s.saves.push(dto);s.progress=structuredClone(dto);}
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
 await page.goto('/',{waitUntil:'domcontentloaded'});await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);
 await page.locator('.lumi-season__play').click();
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id',sceneId);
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
for(const width of [320,390])for(let offset=0;offset<e2.scenes.length;offset+=15)test('White Noise chapter two scenes '+(offset+1)+'–'+Math.min(offset+15,e2.scenes.length)+' and all beats '+width,async({page},info)=>{
 test.setTimeout(240000);const s=await setup(page,width);
 expect(fixtures.size).toBe(e2.scenes.length);
 for(const scene of e2.scenes.slice(offset,offset+15)){
  await open(page,s,scene.id);
  for(let i=0;i<Math.max(1,scene.beats?.length??0);i++){
   if(i){await page.locator('.lumi-dialogue__advance').click();}
   await shot(page,scene,i);
   await page.screenshot({path:info.outputPath(scene.id+'-'+i+'.png'),animations:'disabled'});
  }
  if(scene.choices?.length)await expect(page.locator('.lumi-choice')).toHaveCount(scene.choices.length);
 }
 expect(s.invoices).toBe(0);
});
for(const [lang,pack] of [['en',en],['de',de],['ko',ko]] as const)test('chapter two locale '+lang+' longest lines and choices on 320px',async({page},info)=>{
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
for(const owned of [false,true])test('first episode completion with entitlement '+owned,async({page})=>{
 const s=await setup(page,390,'ru',owned,149);
 await open(page,s,'wn_end',e1.id,{...zeroState,flags:firstFlags});
 await page.locator('.lumi-dialogue__advance').click();
 if(!owned){
  await expect(page.locator('.lumi-paywall')).toBeVisible();
  expect(await page.locator('.lumi-paywall').innerText()).toContain('149');
  expect(s.saves).toHaveLength(0);expect(s.invoices).toBe(0);
 }else{
  await page.locator('.lumi-paywall .lumi-primary').first().click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',e2.startSceneId);
  expect(s.saves.at(-1)?.flags).toEqual(firstFlags);
  expect(s.invoices).toBe(0);
 }
});

for(const capability of [false,undefined])test('disabled or missing continuation capability preserves progress '+String(capability),async({page})=>{
 const s=await setup(page,390,'ru',true,0);s.continuationAvailable=capability;
 s.progress={...initial,sceneId:'wn2_lab',...fixtures.get('wn2_lab')!};
 const snapshot=structuredClone(s.progress);
 await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);
 await page.locator('.lumi-season__play').click();
 await expect(page.getByText('Продолжение временно недоступно. Ваш прогресс сохранён.')).toBeVisible();
 expect(s.progress).toEqual(snapshot);expect(s.saves).toHaveLength(0);
 await expect(page.locator('[data-testid=story-stage]')).toHaveCount(0);
 s.continuationAvailable=true;
 await page.getByRole('button',{name:'Проверить доступ'}).click();
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id','wn2_lab');
 expect(s.progress).toEqual(snapshot);expect(s.saves).toHaveLength(0);
});
test('enabled continuation and existing ownership work without a configured sale price',async({page})=>{
 const s=await setup(page,390,'ru',true,0);
 await open(page,s,'wn_end',e1.id,{...zeroState,flags:firstFlags});
 await page.locator('.lumi-dialogue__advance').click();
 await page.locator('.lumi-paywall .lumi-primary').first().click();
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',e2.startSceneId);
 expect(s.saves.at(-1)?.flags).toEqual(firstFlags);expect(s.invoices).toBe(0);
});

for(const [choice,sceneId] of [['A','wn2_c9a'],['B','wn2_c9b'],['C','wn2_c9c']] as const)test('apartment consent branch '+choice+' saves its exact state',async({page})=>{
 const s=await setup(page,390);
 await open(page,s,'wn2_choice9');
 await page.locator('.lumi-choice').nth(choice==='A'?0:choice==='B'?1:2).click();
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id',sceneId);
 expect(s.saves.at(-1)?.flags.wn_c9).toBe(choice);
 expect(s.invoices).toBe(0);
});
test('completed E2 remains free to reread while paid rewind is unavailable',async({page})=>{
 const s=await setup(page,390);const p=enumeratePaths(e2,enumeratePaths(e1,zeroState)[0].state).find(x=>x.state.flags.wn_c9==='B')!;
 s.progress={...initial,sceneId:p.sceneIds.at(-1)!,...p.state};
 await page.goto('/');
 await page.locator('[data-episode-id=white-noise-s1-e2]').click();
 await expect(page.getByText('Изменение сюжета временно недоступно. Сохранённый маршрут можно перечитать бесплатно.')).toBeVisible();
 await expect(page.getByRole('button',{name:'Изменить события — 49 ⭐'})).toHaveCount(0);
 await page.getByRole('button',{name:'Перечитать с начала'}).click();
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id','wn_birthday');
 expect(s.saves).toHaveLength(0);expect(s.invoices).toBe(0);
});

test('pending E1 rewind stops E2 save and reloads canonical E1 without retries',async({page})=>{
 const s=await setup(page,390,'ru',true,149);s.rewindPending=true;
 await open(page,s,'wn_end',e1.id,{...zeroState,flags:firstFlags});
 const checkpoint=structuredClone(s.progress);
 await page.locator('.lumi-dialogue__advance').click();
 await page.locator('.lumi-paywall .lumi-primary').first().click();
 await expect(page.getByText('Дождитесь подтверждения изменения первой главы, затем обновите историю.')).toBeVisible();
 expect(s.saves).toHaveLength(0);expect(s.progress).toEqual(checkpoint);
 await page.locator('.lumi-save-error').getByRole('button',{name:'Проверить'}).click();
 await expect(page.locator('.lumi-save-error')).toHaveCount(0);
 expect(s.progress).toEqual(checkpoint);expect(s.saves).toHaveLength(0);
});

for(const width of [320,390])test('White Noise 18+ category without separate warning '+width,async({page},info)=>{
 const s=await setup(page,width);s.progress={...initial,episodeId:e1.id,sceneId:e1.startSceneId,...zeroState};
 await page.goto('/');
 await expect(page.locator('.lumi-season .lumi-content-rating')).toHaveText('18+');
 await expect(page.getByText('Предупреждение о содержании')).toHaveCount(0);
 await page.screenshot({path:info.outputPath('white-noise-rating-'+width+'.png'),animations:'disabled'});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 await page.getByRole('button',{name:'Назад'}).click();
 await expect(page.locator('[data-shelf-id=white-noise] .lumi-content-rating')).toHaveText('18+');
 await expect(page.locator('.lumi-bookshelf .lumi-content-rating')).toHaveCount(1);
 await page.locator('[data-shelf-id=white-noise]').scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath('white-noise-library-rating-'+width+'.png'),animations:'disabled'});
 expect(s.saves).toHaveLength(0);
});

for(const width of [320,390])test('realist E1 school flashback QA '+width,async({page},info)=>{
 test.setTimeout(120000);const s=await setup(page,width);const state={...zeroState,flags:{wn_c1:'A'}};
 for(const id of ['wn_bus_stop','wn_company','wn_friend_boundary']){
  const scene=getScene(e1,id);await open(page,s,id,e1.id,state);
  for(let i=0;i<Math.max(1,scene.beats?.length??0);i++){
   if(i)await page.locator('.lumi-dialogue__advance').click();
   await shot(page,scene,i);
   if((id==='wn_company'&&i<5)||i===0)await page.screenshot({path:info.outputPath(id+'-'+i+'.png'),animations:'disabled'});
  }
 }
});

for(const width of [320,390])test('realist E1 Mark pressure and courtyard '+width,async({page},info)=>{
 test.setTimeout(150000);const s=await setup(page,width);
 const samples=[['wn_mark',[0,8]],['wn_debt',[2,5]],['wn_pressure',[2,3,4]],['wn_c3c',[0]],['wn_c4a',[0,3,4]]] as const;
 const route=enumeratePaths(e1,zeroState).find(path=>path.state.flags.wn_c3==='C'&&path.state.flags.wn_c4==='A')!;
 let state=structuredClone(zeroState);const checkpoints=new Map<string,StoryState>();
 for(let i=0;i<route.sceneIds.length;i++){
  const scene=getScene(e1,route.sceneIds[i]);checkpoints.set(scene.id,structuredClone(state));
  const c=scene.choices?.find(x=>x.nextSceneId===route.sceneIds[i+1]);if(c)state=applyChoice(state,c);
 }
 for(const [id,picks] of samples){
  const scene=getScene(e1,id);await open(page,s,id,e1.id,checkpoints.get(id));
  for(let i=0;i<Math.max(1,scene.beats?.length??0);i++){
   if(i)await page.locator('.lumi-dialogue__advance').click();await shot(page,scene,i);
   if((picks as readonly number[]).includes(i))await page.screenshot({path:info.outputPath(id+'-'+i+'.png'),animations:'disabled'});
  }
 }
});

for(const width of [320,390])test('realist E2 apartment choices and consequences visual review '+width,async({page},info)=>{
 test.setTimeout(240000);const s=await setup(page,width);
 const samples=[['wn2_lab_arrival',[0]],['wn2_studio_confession',[0]],['wn2_apartment',[2,5,7,8,10]],['wn2_choice9',[0]],['wn2_c9a',[0,2,3,6]],['wn2_c9b',[0,2,5]],['wn2_c9c',[0,2,7]],['wn2_reflect_accept',[0]],['wn2_reflect_refuse',[0]],['wn2_reflect_stay',[0]],['wn2_pool',[0]],['wn2_pool_debt',[3,5,8,9]],['wn2_home_call',[3,5,9]]] as const;
 for(const [id,picks] of samples){
  const scene=getScene(e2,id);await open(page,s,id);
  for(let i=0;i<Math.max(1,scene.beats?.length??0);i++){
   if(i)await page.locator('.lumi-dialogue__advance').click();await shot(page,scene,i);
   if((picks as readonly number[]).includes(i))await page.screenshot({path:info.outputPath(id+'-'+i+'.png'),animations:'disabled'});
  }
  if(id==='wn2_choice9')await expect(page.locator('.lumi-choice')).toHaveCount(3);
 }
});
