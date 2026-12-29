import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import raw1 from '../src/content/house-of-black-roses/season-1/episode-1.json' with {type:'json'};
import raw2 from '../src/content/house-of-black-roses/season-1/episode-2.json' with {type:'json'};
import raw3 from '../src/content/house-of-black-roses/season-1/episode-3.json' with {type:'json'};
import raw4 from '../src/content/house-of-black-roses/season-1/episode-4.json' with {type:'json'};
import raw5 from '../src/content/house-of-black-roses/season-1/episode-5.json' with {type:'json'};
import {parseEpisode,type Episode} from '../src/story/schema';
import {enumeratePaths} from '../src/story/validator';
import {applyChoice,getAvailableChoices} from '../src/story/engine';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {marker,step,zeroState} from './fixtures/story';

const eps=[raw1,raw2,raw3,raw4,raw5].map(parseEpisode), storyId='house-of-black-roses';
const prior=enumeratePaths(eps[1],enumeratePaths(eps[0],zeroState)[0].state)[0].state;
const initial:ProgressDto={storyId,seasonId:'season-1',episodeId:eps[1].id,sceneId:'gothic_ep2_end',...prior};
const other:ProgressDto={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e2',sceneId:'ep2_morning',...zeroState};
function makeStore(progress:ProgressDto=initial){return {progress:structuredClone(progress),saves:[] as ProgressDto[],rewinds:0};}
async function setup(page:Page,store:ReturnType<typeof makeStore>) {
 await page.emulateMedia({reducedMotion:'reduce'});
 await installTelegram(page,await signTelegramInitData());
 await page.route('http://lumi.test/**',async route=>{
  const r=route.request(),u=new URL(r.url());
  const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:h,body:''});
  let data:unknown;
  if(u.pathname.endsWith('/bootstrap'))data={playerId:'p',telegramUserId:555111,season1Owned:true,season1PriceStars:149,progress:other};
  else if(u.pathname.endsWith('/progress')){
   if(r.method()==='PUT'){const dto=r.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);store.progress=structuredClone(dto);store.saves.push(dto)}
   data={progress:u.searchParams.get('storyId')==='last-online'?other:store.progress};
  }else if(u.pathname.endsWith('/payments/status'))data={season1Owned:true,priceStars:249,episodeRewindPriceStars:0,storyId,seasonId:'season-1'};
  else if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers:h,body:''});
  else if(u.pathname.includes('/payments/rewind/')){
   if(r.method()==='POST'){
    expect(r.postDataJSON()).toEqual({episodeId:eps[2].id,allowFreeRewind:true});
    store.rewinds++;store.progress={...initial,episodeId:eps[2].id,sceneId:eps[2].startSceneId};
   }
   data={episodeId:eps[2].id,priceStars:0,applied:true};
  }else return route.fulfill({status:404,headers:h,body:'{}'});
  return route.fulfill({status:200,headers:h,body:JSON.stringify(data)});
 });
}
async function open(page:Page){
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();
 await page.getByRole('button',{name:'Открыть историю «Дом чёрных роз»',exact:true}).click();
 await expect(page.locator('.lumi-episode')).toHaveCount(5);
 await expect(page.getByText('В разработке')).toHaveCount(0);
 await page.locator('.lumi-season').getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.locator('[data-scene-id]')).toBeVisible();
}
async function readEpisode(page:Page,store:ReturnType<typeof makeStore>,ep:Episode,route:number[],ending?:string){
 let expected=structuredClone(store.progress),visits=0;
 for(let i=0;i<350&&await marker(page)!=='offer';i++){
  const id=(await page.locator('[data-scene-id]').getAttribute('data-scene-id'))!;
  const scene=ep.scenes.find(s=>s.id===id)!;
  const before=store.saves.length;
  const opts=await page.locator('.lumi-choice').count();
  if(opts){
   const choices=getAvailableChoices(scene,expected);
   const index=ep.scenes.filter(s=>s.choices?.length).findIndex(s=>s.id===id);
   const selected=ending && id==='gothic_ep5_final_choice'?choices.find(c=>c.id===ending):choices[route[index]??0];
   expect(selected, id).toBeDefined();
   const st=applyChoice(expected,selected!);
   expected={...expected,...st,sceneId:selected!.nextSceneId};
   await page.locator('.lumi-choice').filter({hasText:selected!.text}).click();
   await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',selected!.nextSceneId);
   expect(store.saves.length).toBe(before+1);
   expect(store.progress).toMatchObject(expected);
  }else{
   await step(page,[],ep);
   if(await marker(page)!=='offer'){
    const next=await page.locator('[data-scene-id]').getAttribute('data-scene-id');
    if(next===id)expect(store.saves.length).toBe(before);
    else {expect(store.saves.length).toBe(before+1);expected.sceneId=next!;expect(store.progress).toMatchObject(expected);visits++;}
   }
  }
 }
 await expect(page.locator('.lumi-paywall')).toBeVisible();
 expect(visits).toBeGreaterThan(0);
}
const routes=[
 {name:'self',r3:[1,1,1,2,1,1],r4:[2,0,2,2],r5:[0,2,2],ending:'gothic_final_self',label:'Своя жизнь'},
 {name:'adrian',r3:[0,0,1,1,0,2],r4:[0,2,0,0],r5:[0,0,0],ending:'gothic_final_adrian',label:'Свобода Адриана'},
 {name:'lucian',r3:[2,2,2,0,2,0],r4:[1,1,1,1],r5:[1,1,1],ending:'gothic_final_lucian',label:'За воротами'},
 {name:'house',r3:[2,1,0,2,1,2],r4:[2,2,1,0],r5:[2,2,2],ending:'gothic_final_house',label:'Хозяйка Рейвенхолла'},
];
for(const r of routes)test('complete gothic season with ending '+r.name,async({page})=>{
 test.setTimeout(240_000);const store=makeStore();const errors:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',x=>{if(x.url().includes('/assets/house-of-black-roses/')&&x.status()>=400)errors.push(x.url())});
 await setup(page,store);await open(page);
 expect(store.saves).toHaveLength(0);
 while(await marker(page)!=='offer')await step(page,[],eps[1]);
 for(const [idx,route] of [[2,r.r3],[3,r.r4],[4,r.r5]] as const){
  const before=store.saves.length, entry=structuredClone(store.progress);
  await page.getByRole('button',{name:'Продолжить — Эпизод '+(idx+1),exact:true}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',eps[idx].startSceneId);
  expect(store.saves.length).toBe(before+1);
  expect(store.progress).toEqual({...entry,episodeId:eps[idx].id,sceneId:eps[idx].startSceneId});
  if(idx===2 && r.name==='self'){await open(page);expect(store.saves.length).toBe(before+1)}
  await readEpisode(page,store,eps[idx],route,idx===4?r.ending:undefined);
 }
 expect(store.progress.sceneId).toBe('gothic_ep5_end_'+r.name);
 await expect(page.getByRole('heading',{name:'Сезон 1 завершён'})).toBeVisible();
 await expect(page.getByText('Твой финал: '+r.label)).toBeVisible();
 await expect(page.locator('.lumi-paywall img')).toHaveAttribute('src',new RegExp('ending-'+r.name+'\\.webp'));
 expect(store.progress.flags).toMatchObject(prior.flags);
 await page.screenshot({path:'test-results/rose-season-ending-'+r.name+'.png',animations:'disabled'});
 await page.getByRole('button',{name:'К сезону',exact:true}).click();
 const saved=structuredClone(store.progress), saveCount=store.saves.length;
 await page.getByRole('button',{name:/Эпизод 3:.*Краткая сводка/}).click();
 expect(store.progress).toEqual(saved);expect(store.saves.length).toBe(saveCount);
 if(r.name==='self'){
  await page.getByRole('button',{name:'Изменить события — бесплатно'}).click();
  expect(store.rewinds).toBe(0);
  await page.getByRole('button',{name:'Начать заново бесплатно'}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',eps[2].startSceneId);
  expect(store.rewinds).toBe(1);expect(store.progress).toMatchObject({...prior,episodeId:eps[2].id});
 }
 expect(errors).toEqual([]);
});
for(const [width,height] of [[320,568],[390,844]])test('new chapter key frames and four decisions fit '+width+'px',async({page})=>{
 test.setTimeout(120000);await page.setViewportSize({width,height});
 const state={junhoScore:12,taeyunScore:12,truthScore:15,riskScore:1,flags:{gothic_ep4_release_proof:true,gothic_ep4_crow_proof:true}};
 const store=makeStore({...initial,...state});
 await setup(page,store);
 for(const [idx,id,index] of [[2,'rose',0],[2,'ball',0],[2,'archive',3],[3,'hall',0],[3,'west_1901',0],[4,'voice',0],[4,'final_choice',2],[4,'end_adrian',1]] as const){
  store.progress.episodeId=eps[idx].id;store.progress.sceneId='gothic_ep'+(idx+1)+'_'+id;
  await open(page);
  for(let i=0;i<index;i++)await step(page,[],eps[idx]);
  await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode())));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(await page.locator('.lumi-dialogue__copy').evaluate(el=>el.scrollHeight<=el.clientHeight+1)).toBe(true);
  if(id==='final_choice')await expect(page.locator('.lumi-choice')).toHaveCount(4);
  for(const button of await page.locator('button:not(.lumi-stage-tap)').all()){
   if(!await button.isVisible())continue;const box=(await button.boundingBox())!;
   expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(height+1);
  }
  await page.screenshot({path:'test-results/roses-new-'+width+'-'+id+'.png',animations:'disabled'});
 }
 expect(store.saves).toHaveLength(0);
});

test('rose memory reveal is skippable and follows reduced motion without saving a partial beat',async({page})=>{
 const store=makeStore({...initial,episodeId:eps[2].id,sceneId:'gothic_ep3_touch'});
 await setup(page,store);await page.emulateMedia({reducedMotion:'no-preference'});await open(page);
 for(let i=0;i<3 && await page.locator('[data-scene-id]').getAttribute('data-beat-index')!=='1';i++)await step(page,[],eps[2]);
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-beat-index','1');
 const effect=page.locator('.lumi-cinematic-effect[data-effect="dark-pulse"]');
 await expect(effect).toHaveCSS('animation-name','lumi-dark-pulse');
 expect(store.saves).toHaveLength(0);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(effect).toBeHidden();
 await expect(page.getByText('Музыка становится громче. Свет хлещет сквозь ресницы.')).toBeVisible();
 expect(store.saves).toHaveLength(0);
});

for(const width of [320,390])test('diversity artwork appears on the actual dialogue at '+width+'px',async({page})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width,height:width===320?568:844});
 const store=makeStore({...initial,junhoScore:12,taeyunScore:12,truthScore:15,riskScore:1,flags:{gothic_ep4_release_proof:true,gothic_ep4_crow_proof:true}});
 await setup(page,store);
 const targets=[
  [0,'waiting',0,'ep1-bedroom-wait'],[0,'voice',0,'ep1-midnight-clock'],
  [1,'isabel_hint',0,'ep2-archive-detail'],[1,'lucian_meet',1,'ep2-lucian-portrait'],
  [2,'rose',3,'ep3-garden-adrian'],[2,'promise',0,'ep3-promise-close'],
  [3,'crow_seen',0,'ep4-crow-memory'],[3,'ball_order',0,'ep4-order-guests'],[3,'west_1901',1,'ep4-ritual-1901'],
  [4,'adrian_bind',0,'ep5-adrian-library'],[4,'last_conversation',4,'ep5-mirror-choice'],[4,'lucian_release',3,'ep5-chapel-escape']
 ] as const;
 for(const [idx,id,index,shot] of targets){
  store.progress.episodeId=eps[idx].id;store.progress.sceneId='gothic_ep'+(idx+1)+'_'+id;
  await open(page);
  for(let i=0;i<index;i++)await step(page,[],eps[idx]);
  const art=page.locator('img[src*="'+shot+'"]');
  await expect(art).toHaveCount(1);
  await art.evaluate(el=>(el as HTMLImageElement).decode());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/diversity-'+width+'-'+shot+'.png',animations:'disabled'});
 }
 expect(store.saves).toHaveLength(0);
});

for(const width of [320,390])test('new emotional and continuity reaction shots are readable in the actual reader at '+width+'px',async({page})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width,height:width===320?568:844});
 const store=makeStore({...initial,junhoScore:12,taeyunScore:12,truthScore:15,riskScore:1,flags:{gothic_ep4_release_proof:true,gothic_ep4_crow_proof:true}});
 await setup(page,store);
 const targets=[
  [0,'voice',3,'evelyn-startled-bedroom'],
  [1,'isabel_confide',3,'isabel-worried-archive'],
  [1,'show_adrian',3,'adrian-grief-hall'],
  [2,'return_garden',2,'garden-after-rose'],
  [2,'adrian_truth',2,'garden-confession'],
  [3,'crow_seen',1,'lucian-concerned-chapel'],
  [4,'voice',0,'mirror-persuasive'],
 ] as const;
 for(const [idx,id,index,shot] of targets){
  store.progress.episodeId=eps[idx].id;store.progress.sceneId='gothic_ep'+(idx+1)+'_'+id;
  await open(page);
  for(let i=0;i<index;i++)await step(page,[],eps[idx]);
  const art=page.locator('img.lumi-story__backdrop.is-loaded[src*="'+shot+'"]');
  await expect(art).toHaveCount(1);await art.evaluate(el=>(el as HTMLImageElement).decode());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  expect(await page.locator('.lumi-dialogue__copy').evaluate(el=>el.scrollHeight<=el.clientHeight+1)).toBe(true);
  await expect(page.locator('.lumi-camera')).toHaveCSS('animation-name','none');
  const box=await page.locator('.lumi-dialogue').boundingBox();
  expect(box?.y).toBeGreaterThan(0);expect(box!.y+box!.height).toBeLessThanOrEqual((width===320?568:844)+1);
  await page.screenshot({path:'test-results/roses-reaction-'+width+'-'+shot+'.png',animations:'disabled'});
 }
 expect(store.saves).toHaveLength(0);
});

test('story reveal moves the camera and keeps choice pauses reduced-motion safe',async({page})=>{
 const store=makeStore({...initial,episodeId:eps[4].id,sceneId:'gothic_ep5_voice'});
 await setup(page,store);await page.emulateMedia({reducedMotion:'no-preference'});await open(page);
 const camera=page.locator('.lumi-camera');
 await expect(camera).toHaveAttribute('data-motion','reveal');
 // The renderer's authored reveal must play, even if it is short.
 expect(await camera.evaluate(e=>getComputedStyle(e).animationName)).not.toBe('none');
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(camera).toHaveCSS('animation-name','none');
 expect(store.saves).toHaveLength(0);
});
