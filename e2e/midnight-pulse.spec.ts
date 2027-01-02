import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import raw from '../src/content/midnight-pulse/season-1/episode-1.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
import {applyChoice,getAvailableChoices} from '../src/story/engine';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {marker,step,zeroState} from './fixtures/story';
import {savedRoute,fixtureRuntime} from './fixtures/reread';

const ep=parseEpisode(raw), storyId='midnight-pulse', seasonId='season-1';
const initial:ProgressDto={storyId,seasonId,episodeId:ep.id,sceneId:ep.startSceneId,...zeroState};
const other:ProgressDto={storyId:'last-online',seasonId,episodeId:'last-online-s1-e2',sceneId:'ep2_morning',...zeroState};
function createStore(progress:ProgressDto|null=null){return {progress,saves:[] as ProgressDto[],rewinds:0,invoice:0};}
async function setup(page:Page,store:ReturnType<typeof createStore>,direct=false){
 await page.emulateMedia({reducedMotion:direct?'no-preference':'reduce'});await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,direct?'story_midnight-pulse':undefined));
 await page.route('http://lumi.test/**',async route=>{
  const r=route.request(),u=new URL(r.url());
  const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:h,body:''});
  let data:unknown;
  if(u.pathname.endsWith('/bootstrap'))data={playerId:'p',telegramUserId:555111,season1Owned:true,season1PriceStars:149,progress:other};
  else if(u.pathname.endsWith('/progress')){
   if(r.method()==='PUT'){const dto=r.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);store.progress=structuredClone(dto);store.saves.push(dto)}
   data={progress:u.searchParams.get('storyId')==='last-online'?other:store.progress};
  }else if(u.pathname.endsWith('/payments/status')){expect(u.searchParams.get('storyId')).toBe(storyId);data={season1Owned:true,priceStars:0,episodeRewindPriceStars:0,storyId,seasonId};}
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
 await page.getByRole('button',{name:'Открыть историю «Пульс полуночи»',exact:true}).click();
 await expect(page.locator('.lumi-episode')).toHaveCount(5);
 await expect(page.locator('.lumi-episode[data-state=planned]')).toHaveCount(2);
 await expect(page.getByText('Сезон открыт для вашего аккаунта.')).toBeVisible();
 await expect(page.getByText(/Полный сезон —/)).toHaveCount(0);
 await page.locator('.lumi-season').getByRole('button',{name:store.progress&&store.progress.sceneId!==ep.startSceneId?'Продолжить':'Начать',exact:true}).click();
 await expect(page.locator('[data-scene-id]')).toBeVisible();
}
for(const [name,route] of [['emotion',[0,0,0,0,0]],['proof',[1,1,1,1,1]],['distance',[2,0,2,2,0]]] as const)test('full first chapter '+name,async({page})=>{
 test.setTimeout(180000);const store=createStore();const issues:string[]=[];
 page.on('pageerror',e=>issues.push(e.message));page.on('response',x=>{if(x.url().includes('/assets/midnight-pulse/')&&x.status()>=400)issues.push(x.url())});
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
 expect(decision).toBe(5);expect(store.progress?.sceneId).toBe('reveal_end');
 await expect(page.getByRole('button',{name:'Продолжить — Эпизод 2'})).toBeVisible();
 expect(store.invoice).toBe(0);
 await page.screenshot({path:'test-results/pulse-terminal-'+name+'.png',animations:'disabled'});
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
 for(const id of ['cold_open','thrift','ticket_choice','mara','stage','bar','search','pixie_path','mirror_nika','rules','roof']){
  store.progress={...initial,sceneId:id};
  await open(page,store);
  await page.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>(i as HTMLImageElement).decode())));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(await page.locator('.lumi-dialogue__copy').evaluate(el=>el.scrollHeight<=el.clientHeight+1),id+' dialogue must fit without internal scrolling').toBe(true);
  if(id==='ticket_choice'||id==='search'){
    const scene=ep.scenes.find(s=>s.id===id)!;
    for(let i=1;i<(scene.beats?.length??1);i++)await page.locator('.lumi-dialogue__advance').click();
    await expect(page.locator('.lumi-choice')).toHaveCount(3);
  }
  for(const button of await page.locator('button:not(.lumi-stage-tap)').all()){
   if(!await button.isVisible())continue;const box=(await button.boundingBox())!;
   expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(height+1);
  }
  await page.screenshot({path:'test-results/pulse-'+width+'-'+id+'.png',animations:'disabled'});
 }
 expect(store.saves).toHaveLength(0);
});

for (const [lang,title] of [['ru','Пульс полуночи'],['en','Midnight Pulse'],['de','Mitternachtspuls'],['ko','자정의 맥박']] as const) test('localization and motion off '+lang,async({page})=>{
  const store=createStore({...initial,sceneId:'ticket_choice'});
  await page.addInitScript(({lang})=>{localStorage.setItem('lumi:language',lang);sessionStorage.setItem('lumi:interface:motion','off')},{lang});
  await setup(page,store,true);
  await page.goto('/');
  await expect(page.locator('.lumi-season h1')).toHaveText(title);
  await expect(page.locator('.lumi-episode[data-state=planned]')).toHaveCount(2);
  await page.locator('.lumi-season__play').click();
  await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-translation',lang==='ru'?'original':'reviewed');
  await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-calm','true');
  await page.locator('.lumi-dialogue__advance').click();
  await expect(page.locator('.lumi-choice')).toHaveCount(3);
  const text=await page.locator('.lumi-dialogue__copy').innerText(); if(lang!=='ru') expect(text).not.toMatch(/[А-Яа-яЁё]/u);
  await page.screenshot({path:'test-results/pulse-language-'+lang+'.png',animations:'disabled'});
  await page.locator('.lumi-choice').first().click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','inspect');
  expect(store.progress?.flags['pulse-ticket']).toBe('inspect');
});

test('neon moves when enabled and actually stops with reader motion off',async({page})=>{
  const store=createStore({...initial,sceneId:'inside'});
  await setup(page,store,true);
  await page.goto('/');
  await page.locator('.lumi-season__play').click();
  const stage=page.locator('[data-testid=story-stage]');
  await expect(stage).toHaveAttribute('data-calm','false');
  const neon=stage.locator('.lumi-scene-particles[data-atmosphere=neon] i').first();
  await expect(neon).toHaveCSS('animation-name','lumi-city-glimmer');
  await page.evaluate(()=>sessionStorage.setItem('lumi:interface:motion','off'));
  await page.reload();
  await page.locator('.lumi-season__play').click();
  await expect(stage).toHaveAttribute('data-calm','true');
  await expect(neon).toHaveCSS('animation-name','none');
});
test('completed pilot can be reread without changing saved branch or issuing invoice',async({page})=>{
  const {saved}=await savedRoute(fixtureRuntime(storyId),1);
  const store=createStore(saved);
  await setup(page,store,true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  await page.getByRole('button',{name:'Перечитать с начала'}).click();
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','cold_open');
  await page.locator('.lumi-dialogue__advance').click();
  expect(store.saves).toHaveLength(0);
  expect(store.progress).toEqual(saved);
  expect(store.invoice).toBe(0);
});
