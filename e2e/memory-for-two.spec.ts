import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import raw from '../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
import {applyChoice,getAvailableChoices} from '../src/story/engine';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {marker,step,zeroState} from './fixtures/story';

const ep=parseEpisode(raw), storyId='memory-for-two', seasonId='season-1';
const initial:ProgressDto={storyId,seasonId,episodeId:ep.id,sceneId:ep.startSceneId,...zeroState};
const other:ProgressDto={storyId:'last-online',seasonId,episodeId:'last-online-s1-e2',sceneId:'ep2_morning',...zeroState};
function createStore(progress:ProgressDto|null=null){return {progress,saves:[] as ProgressDto[],rewinds:0,invoice:0};}
async function setup(page:Page,store:ReturnType<typeof createStore>){
 await page.emulateMedia({reducedMotion:'reduce'});await installTelegram(page,await signTelegramInitData());
 await page.route('http://lumi.test/**',async route=>{
  const r=route.request(),u=new URL(r.url());
  const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:h,body:''});
  let data:unknown;
  if(u.pathname.endsWith('/bootstrap'))data={playerId:'p',telegramUserId:555111,season1Owned:true,season1PriceStars:149,progress:other};
  else if(u.pathname.endsWith('/progress')){
   if(r.method()==='PUT'){const dto=r.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);store.progress=structuredClone(dto);store.saves.push(dto)}
   data={progress:u.searchParams.get('storyId')==='last-online'?other:store.progress};
  }else if(u.pathname.endsWith('/payments/status')){expect(u.searchParams.get('storyId')).toBe(storyId);data={season1Owned:false,priceStars:0,episodeRewindPriceStars:0,storyId,seasonId};}
  else if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers:h,body:''});
  else if(u.pathname.includes('/payments/rewind/')){
   if(r.method()==='POST'){expect(r.postDataJSON()).toEqual({episodeId:ep.id,allowFreeRewind:true});store.rewinds++;store.progress=structuredClone(initial);}
   data={episodeId:ep.id,priceStars:0,applied:true};
  }else if(u.pathname.endsWith('/payments/invoice')){store.invoice++;return route.fulfill({status:400,headers:h,body:'{}'});}
  else return route.fulfill({status:404,headers:h,body:'{}'});
  return route.fulfill({status:200,headers:h,body:JSON.stringify(data)});
 });
}
async function open(page:Page,store:ReturnType<typeof createStore>){
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();
 await page.getByRole('button',{name:'Открыть историю «Память на двоих»',exact:true}).click();
 await expect(page.locator('.lumi-episode')).toHaveCount(5);
 await expect(page.getByText('В разработке',{exact:true})).toHaveCount(3);
 await expect(page.getByText('Опубликованные эпизоды бесплатно. Следующие главы в разработке.')).toBeVisible();
 await expect(page.getByText(/Полный сезон —/)).toHaveCount(0);
 await page.locator('.lumi-season').getByRole('button',{name:store.progress&&store.progress.sceneId!==ep.startSceneId?'Продолжить':'Начать',exact:true}).click();
 await expect(page.locator('[data-scene-id]')).toBeVisible();
}
for(const [name,route] of [['emotion',[0,0,0,2]],['proof',[1,1,1,0]],['distance',[2,2,2,1]]] as const)test('full first chapter '+name,async({page})=>{
 test.setTimeout(180000);const store=createStore();const issues:string[]=[];
 page.on('pageerror',e=>issues.push(e.message));page.on('response',x=>{if(x.url().includes('/assets/memory-for-two/')&&x.status()>=400)issues.push(x.url())});
 await setup(page,store);await open(page,store);
 await expect(page.getByRole('button',{name:'Автопродолжение'})).toBeVisible();
 let expected=structuredClone(initial),decision=0;
 for(let i=0;i<200&&await marker(page)!=='offer';i++){
  const id=(await page.locator('[data-scene-id]').getAttribute('data-scene-id'))!;
  const scene=ep.scenes.find(s=>s.id===id)!;
  const before=store.saves.length;
  if(await page.locator('.lumi-choice').count()){
   const available=getAvailableChoices(scene,expected),c=available[route[decision++]];
   expect(c).toBeDefined();expected={...expected,...applyChoice(expected,c),sceneId:c.nextSceneId};
   await page.locator('.lumi-choice').filter({hasText:c.text}).click();
   await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',c.nextSceneId);
   expect(store.saves.length).toBe(before+1);expect(store.progress).toEqual(expected);
   if(decision===1 && name==='emotion'){
    await open(page,store);await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',expected.sceneId);
    expect(store.saves.length).toBe(before+1);
   }
  }else{
   await step(page,[],ep);
   if(await marker(page)!=='offer'){
    const next=(await page.locator('[data-scene-id]').getAttribute('data-scene-id'))!;
    if(next===id)expect(store.saves.length).toBe(before);
    else {expected.sceneId=next;expect(store.saves.length).toBe(before+1);expect(store.progress).toEqual(expected);}
   }
  }
 }
 expect(decision).toBe(4);expect(store.progress?.sceneId).toBe('mem_ep1_end');
 await expect(page.getByRole('button',{name:'Продолжить — Эпизод 2'})).toBeVisible();
 expect(store.invoice).toBe(0);
 await page.screenshot({path:'test-results/memory-terminal-'+name+'.png',animations:'disabled'});
 await page.getByRole('button',{name:'К сезону',exact:true}).click();
 const saved=structuredClone(store.progress),n=store.saves.length;
 await page.getByRole('button',{name:/Эпизод 1:.*Краткая сводка/}).click();
 expect(store.progress).toEqual(saved);expect(store.saves.length).toBe(n);
 if(name==='emotion'){
  await page.getByRole('button',{name:'Изменить события — бесплатно'}).click();expect(store.rewinds).toBe(0);
  await page.getByRole('button',{name:'Начать заново бесплатно'}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',ep.startSceneId);
  expect(store.rewinds).toBe(1);expect(store.progress).toEqual(initial);
 }
 expect(issues).toEqual([]);
});
for(const [width,height] of [[320,568],[390,844]])test('six art frames and choices visible '+width+'px',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height});const store=createStore({...initial});
 await setup(page,store);
 for(const id of ['city','delivery','wedding','first','rey_arrives','station','proof_choice','signature','warning']){
  store.progress={...initial,sceneId:'mem_ep1_'+id};
  await open(page,store);
  await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode())));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(await page.locator('.lumi-dialogue__copy').evaluate(el=>el.scrollHeight<=el.clientHeight+1)).toBe(true);
  if(id==='first'||id==='proof_choice')await expect(page.locator('.lumi-choice')).toHaveCount(3);
  for(const button of await page.locator('button:not(.lumi-stage-tap)').all()){
   if(!await button.isVisible())continue;const box=(await button.boundingBox())!;
   expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(height+1);
  }
  await page.screenshot({path:'test-results/memory-'+width+'-'+id+'.png',animations:'disabled'});
 }
 expect(store.saves).toHaveLength(0);
});
