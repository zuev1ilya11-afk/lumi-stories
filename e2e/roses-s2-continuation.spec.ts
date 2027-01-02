import {test,expect,type Page} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
import {initializeRosesS2} from '../src/story/black-roses-season2-draft';
import {transitionRosesS2,terminalRosesS2,type RosesS2Progress} from '../supabase/functions/_shared/rosesSeason2/contract';
import {parseEpisode} from '../src/story/schema';
import {getScene,getAvailableChoices,applyChoice,resolveNextScene} from '../src/story/engine';
import type {ProgressDto} from '../src/api/types';
import raw from '../src/content/house-of-black-roses/season-2/episode-2.json' with {type:'json'};
import premiereRaw from '../src/content/house-of-black-roses/season-2/episode-1.json' with {type:'json'};
import {marker} from './fixtures/story';
const e2=parseEpisode(raw),e1=parseEpisode(premiereRaw);
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const STORY='house-of-black-roses',SEASON='season-2';
function completePremiere(){
 const initial=initializeRosesS2({storyId:STORY,seasonId:'season-1',episodeId:STORY+'-s1-e5',sceneId:'gothic_ep5_end_adrian'})!;
 const origin:RosesS2Progress={...initial,storyId:STORY,seasonId:SEASON,episodeId:e1.id,sceneId:e1.startSceneId};
 let current=origin,revision=0;
 while(!terminalRosesS2(current)){const s=getScene(e1,current.sceneId),choices=getAvailableChoices(s,current);const chosen=choices.find(c=>c.id.endsWith('_kiss'))??choices[0];const next=transitionRosesS2(current,chosen?{kind:'choose',choiceId:chosen.id}:{kind:'advance'});if(!next||revision++>100)throw Error('E1 fixture failed');current=next;}
 return{origin,current,revision};
}
type Action={kind:'start'|'advance'|'choose';revision?:number;choiceId?:string};
function move(p:ProgressDto,action:Action):ProgressDto|null{
 const scene=getScene(e2,p.sceneId);if(scene.kind==='terminal')return null;const state={junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore,flags:p.flags as Record<string,string|number|boolean>};
 if(scene.choices?.length){const c=getAvailableChoices(scene,state).find(c=>c.id===action.choiceId);if(!c||action.kind!=='choose')return null;return {...p,...applyChoice(state,c),sceneId:c.nextSceneId};}
 const to=resolveNextScene(scene,state);return action.kind==='advance'&&to?{...p,sceneId:to}:null;
}
async function setup(page:Page,width:number,options:{owned?:boolean;complete?:boolean;price?:number;available?:boolean;badOrigin?:boolean;firstIncomplete?:boolean;language?:'ru'|'en'|'de'|'ko';ratingProof?:string;resumeScene?:string}={}){
 await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});if(options.language)await page.addInitScript(l=>localStorage.setItem('lumi:language',l),options.language);const init=await signTelegramInitData(555111,1_800_000_000,'story_house-of-black-roses');
 await installTelegram(page,init);const store=createMockApiStore(true);store.progress={storyId:STORY,seasonId:'season-1',episodeId:STORY+'-s1-e5',sceneId:'gothic_ep5_end_adrian',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{gothic_ending:'adrian'}};await installMockLumiApi(page,store);
 const completed=completePremiere(),first=options.firstIncomplete?{...completed,current:completed.origin,revision:0}:completed,immutable=JSON.stringify(first),origin:ProgressDto={...first.current,episodeId:e2.id,sceneId:e2.startSceneId};let current:ProgressDto|null=null,revision=0,owned=!!options.owned,paymentOwned=owned,conflictOnce=false,invoiceOutcome:'cancelled'|'paid'='cancelled';
 const actions:Action[]=[],invoices:unknown[]=[],firstWrites:Action[]=[],errors:string[]=[];let continuationReads=0;
 if(options.complete||options.resumeScene){current=origin;while(getScene(e2,current.sceneId).kind!=='terminal'&&current.sceneId!==options.resumeScene){const s=getScene(e2,current.sceneId);const choices=getAvailableChoices(s,current as any),pick=choices[0];current=move(current,{kind:pick?'choose':'advance',choiceId:pick?.id})!;if(++revision>120)throw Error('E2 fixture failed');}if(options.resumeScene&&current.sceneId!==options.resumeScene)throw Error('E2 resume fixture could not reach requested scene');}
 const canonical=()=>JSON.stringify({origin,current,revision}),response=()=>({episodePreviewFree:false,season2Owned:owned,...(!owned?{status:'blocked',reason:'SEASON_REQUIRED'}:current?{status:'ready',origin:options.badOrigin?{...origin,riskScore:origin.riskScore+1}:origin,current,revision,completed:getScene(e2,current.sceneId).kind==='terminal'}:{status:'eligible'})});
 const verify=(r:any)=>expect(r.request().headers()['x-telegram-init-data']).toBe(init);
 await page.route('http://lumi.test/roses-season2-premiere**',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});verify(r);if(r.request().method()==='POST')firstWrites.push(r.request().postDataJSON());return r.fulfill({json:{status:'ready',episodePreviewFree:true,season2Owned:false,...first,completed:!options.firstIncomplete},headers:cors});});
 await page.route('http://lumi.test/roses-season2-continuation**',async r=>{
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});verify(r);if(options.available===false)return r.fulfill({status:404,json:{error:'NOT_FOUND'},headers:cors});
  if(r.request().method()==='GET')continuationReads++;if(r.request().method()==='POST'){const action=r.request().postDataJSON() as Action;actions.push(action);expect(Object.keys(action).sort()).toEqual(action.kind==='start'?['kind']:action.kind==='advance'?['kind','revision']:['choiceId','kind','revision']);if(!owned)return r.fulfill({status:403,json:{error:'SEASON_REQUIRED'},headers:cors});
   if(action.kind==='start'){if(!current)current=origin;}else{expect(current).not.toBeNull();expect(action.revision).toBe(revision);const next=move(current!,action);expect(next).not.toBeNull();current=next;revision++;if(conflictOnce){conflictOnce=false;return r.fulfill({status:409,json:{error:'STALE_PROGRESS'},headers:cors});}}}
  return r.fulfill({json:response(),headers:cors});});
 await page.route('http://lumi.test/payments/status**',async r=>{const u=new URL(r.request().url());if(u.searchParams.get('storyId')!==STORY||u.searchParams.get('seasonId')!==SEASON)return r.fallback();if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});verify(r);const price=options.price??149;return r.fulfill({json:{season1Owned:paymentOwned,priceStars:price,seasonSaleAvailable:price>0&&options.available!==false,continuationAvailable:options.available!==false},headers:cors});});
 await page.route('http://lumi.test/payments/invoice**',async r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});verify(r);invoices.push(r.request().postDataJSON());expect(r.request().postDataJSON()).toEqual({storyId:STORY,seasonId:SEASON});if(invoiceOutcome==='paid')paymentOwned=true;return r.fulfill({json:{season1Owned:false,priceStars:options.price??149,invoiceUrl:'https://synthetic.invalid/invoice'},headers:cors});});
 page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',STORY);
 if(options.ratingProof){const label={ru:'Возрастная категория',en:'Age rating',de:'Altersfreigabe',ko:'연령 등급'}[options.language??'ru'];const title={ru:'Дом чёрных роз',en:'House of Black Roses',de:'Haus der schwarzen Rosen',ko:'검은 장미의 저택'}[options.language??'ru'];await expect(page.getByRole('heading',{name:title,exact:true})).toHaveAccessibleDescription(label+' 18+');await expect(page.locator('.lumi-season .lumi-content-rating')).toHaveAttribute('aria-label',label+' 18+');await expect(page.locator('.lumi-season .lumi-content-rating')).toHaveText('18+');expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);await page.screenshot({path:options.ratingProof+'-s1.png',animations:'disabled'});}
 await page.locator('.lumi-season-tabs button').nth(1).click();await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();
 return{store,actions,invoices,firstWrites,errors,immutable,first,canonical,continuationReads:()=>continuationReads,current:()=>current,setOwned:()=>{owned=true;paymentOwned=true},conflict:()=>{conflictOnce=true},invoiceOutcome:async(outcome:'cancelled'|'paid')=>{invoiceOutcome=outcome;await page.evaluate(v=>{window.Telegram!.WebApp!.openInvoice=(_url,callback)=>callback?.(v)},outcome);}};
}
async function advanceUntilChoice(page:Page){for(let i=0;i<60;i++){if(await page.locator('.lumi-choice').count())return;const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}throw Error('choice not reached');}
for(const width of [320,390]){
 test(`paid E2: scope, cancel, delayed confirmation, CAS and resume ${width}px`,async({page},info)=>{
  test.setTimeout(150000);const h=await setup(page,width);const row=page.locator(`[data-episode-id="${e2.id}"]`);await expect(row).toHaveAttribute('data-state','paid');
  await page.screenshot({path:info.outputPath(`catalog-locked-${width}.png`),fullPage:true});
  await page.locator('.lumi-season__play').click();await expect(page.locator('.lumi-paywall')).toBeVisible();await page.screenshot({path:info.outputPath(`paywall-${width}.png`),fullPage:true});
  await h.invoiceOutcome('cancelled');await page.getByRole('button',{name:'Купить за 149 ⭐',exact:true}).click();await expect(page.getByText('Оплата отменена. Доступ не изменён.')).toBeVisible();expect(h.actions).toEqual([]);
  await h.invoiceOutcome('paid');await page.getByRole('button',{name:'Купить за 149 ⭐',exact:true}).click();await expect(page.getByRole('button',{name:'Проверить доступ'})).toBeVisible();await expect(row).toHaveAttribute('data-state','locked');expect(h.actions).toEqual([]);
  h.setOwned();await page.getByRole('button',{name:'Проверить доступ'}).click();await expect(row).toHaveAttribute('data-state','available');
  await page.locator('.lumi-season__play').click();await expect(page.locator('[data-scene-id="br2e2_morning"]')).toBeVisible();expect(h.actions).toEqual([{kind:'start'}]);await page.screenshot({path:info.outputPath(`episode2-start-${width}.png`)});
  h.conflict();const s0=h.current()!.sceneId;for(let i=0;i<30&&h.current()?.sceneId===s0;i++){const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}
  await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.current()!.sceneId);expect(h.actions.filter(a=>a.kind==='advance')).toHaveLength(1);
  await page.getByRole('button',{name:'Меню'}).click();await expect(row).toHaveAttribute('data-state','current');await page.locator('.lumi-season__play').click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.current()!.sceneId);
  await page.reload();await page.getByRole('button',{name:'Сезон 2'}).click();await expect(row).toHaveAttribute('data-state','current');await page.locator('.lumi-season__play').click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.current()!.sceneId);
  expect(h.actions.filter(a=>a.kind==='start')).toHaveLength(1);expect(h.store.saves).toEqual([]);expect(h.firstWrites).toEqual([]);expect(JSON.stringify(h.first)).toBe(h.immutable);expect(h.invoices).toHaveLength(2);expect(h.errors).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 });
 test(`canonical E2 replay locks alternatives and does not write ${width}px`,async({page},info)=>{
  test.setTimeout(150000);const h=await setup(page,width,{owned:true,complete:true});const original=h.canonical();await expect(page.locator(`[data-episode-id="${e2.id}"]`)).toHaveAttribute('data-state','completed');
  await page.getByRole('button',{name:/Перечитать — Эпизод 2/}).click();await expect(page.locator('[data-replay="true"][data-scene-id]')).toHaveAttribute('data-scene-id',e2.startSceneId);await advanceUntilChoice(page);
  await expect(page.locator('[data-replay-choice="original"]')).toHaveCount(1);const alternatives=page.locator('[data-replay-choice="locked"]');expect(await alternatives.count()).toBeGreaterThan(0);for(const a of await alternatives.all())await expect(a).toBeDisabled();
  await page.screenshot({path:info.outputPath(`reread-${width}.png`)});await page.locator('[data-replay-choice="original"]').click();await page.getByRole('button',{name:'Выйти из перечитывания'}).click();await expect(page.locator(`[data-episode-id="${e2.id}"]`)).toHaveAttribute('data-state','completed');
  expect(h.canonical()).toBe(original);expect(h.actions).toEqual([]);expect(h.firstWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.store.saves).toEqual([]);expect(h.errors).toEqual([]);
 });
}
test('missing configured price never offers invoice or start',async({page})=>{const h=await setup(page,320,{price:0});await expect(page.getByText('Покупка продолжения пока недоступна')).toBeVisible();await expect(page.getByRole('button',{name:/Купить за/})).toHaveCount(0);expect(h.actions).toEqual([]);expect(h.invoices).toEqual([]);});
test('owned but rollout disabled must not enter or reset canonical reader',async({page})=>{const h=await setup(page,390,{owned:true,available:false});await expect(page.getByRole('button',{name:'Проверить доступ'})).toBeVisible();await expect(page.locator(`[data-episode-id="${e2.id}"]`)).toHaveAttribute('data-state','locked');expect(h.actions).toEqual([]);expect(h.invoices).toEqual([]);});
test('mismatched E2 origin vs frozen E1 never renders reader',async({page})=>{const h=await setup(page,390,{owned:true,complete:true,badOrigin:true});await expect(page.getByRole('button',{name:'Проверить доступ'})).toBeVisible();await expect(page.locator(`[data-episode-id="${e2.id}"]`)).toHaveAttribute('data-state','locked');expect(h.actions).toEqual([]);expect(h.invoices).toEqual([]);});

test('E1 unfinished: E2 remains locked and never requests continuation or payment',async({page})=>{const h=await setup(page,320,{owned:true,firstIncomplete:true});await expect(page.locator(`[data-episode-id="${e2.id}"]`)).toHaveAttribute('data-state','locked');expect(h.continuationReads()).toBe(0);expect(h.actions).toEqual([]);expect(h.invoices).toEqual([]);});

for(const width of [320,390])for(const language of ['ru','en','de','ko'] as const)test('Roses 18+ library and both seasons '+language+' '+width,async({page},info)=>{
 const prefix=info.outputPath('roses-rating-'+language+'-'+width);const h=await setup(page,width,{language,ratingProof:prefix});
 const label={ru:'Возрастная категория',en:'Age rating',de:'Altersfreigabe',ko:'연령 등급'}[language]+' 18+';
 const title={ru:'Дом чёрных роз',en:'House of Black Roses',de:'Haus der schwarzen Rosen',ko:'검은 장미의 저택'}[language];await expect(page.getByRole('heading',{name:title,exact:true})).toHaveAccessibleDescription(label);
 await expect(page.locator('[data-season-id="season-2"] .lumi-content-rating')).toHaveAttribute('aria-label',label);
 await expect(page.locator('[data-season-id="season-2"] .lumi-content-rating')).toHaveText('18+');await expect(page.getByRole('dialog')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);await page.screenshot({path:prefix+'-s2.png',animations:'disabled'});
 await page.locator('.lumi-season__topbar button').first().click();await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',STORY);await page.locator('.lumi-season__topbar button').first().click();
 await expect(page.locator('[data-shelf-id=house-of-black-roses] .lumi-content-rating')).toHaveAttribute('aria-label',label);await expect(page.locator('[data-shelf-id=house-of-black-roses]').getByRole('heading',{name:title,exact:true})).toHaveAccessibleDescription(label);
 await expect(page.locator('[data-shelf-id=white-noise] .lumi-content-rating')).toHaveText('18+');await expect(page.locator('.lumi-bookshelf .lumi-content-rating')).toHaveCount(2);
 await page.locator('[data-shelf-id=house-of-black-roses]').scrollIntoViewIfNeeded();await page.screenshot({path:prefix+'-library.png',animations:'disabled'});await expect(page.getByRole('dialog')).toHaveCount(0);expect(h.actions).toEqual([]);expect(h.invoices).toEqual([]);
});

// Actual WebAudio decode/start, not a network request or mocked playback.
for(const width of [320,390])test('Roses deadline notification plays once, dialogue is silent '+width,async({page},info)=>{
 await page.addInitScript(()=>{
  localStorage.removeItem('lumi:audio:v1');
  const paths=new WeakMap<ArrayBuffer,string>(),buffers=new WeakMap<AudioBuffer,string>();
  const started:{path:string;loop:boolean;rms:number}[]=[];(window as any).__rosesDeadlineAudio=started;
  const fetchNative=window.fetch;window.fetch=async(...args:Parameters<typeof fetch>)=>{const response=await fetchNative(...args);if(response.url.endsWith('/effects/phone.m4a')){const native=response.arrayBuffer.bind(response);response.arrayBuffer=async()=>{const value=await native();paths.set(value,response.url);return value;};}return response;};
  const decode=AudioContext.prototype.decodeAudioData;AudioContext.prototype.decodeAudioData=async function(data,...args){const path=paths.get(data);const buffer=await decode.call(this,data,...args);if(path)buffers.set(buffer,path);return buffer;};
  const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){const path=this.buffer&&buffers.get(this.buffer);if(path&&this.buffer){const data=this.buffer.getChannelData(0);let sum=0,count=0;for(let i=0;i<data.length;i+=7){sum+=data[i]*data[i];count++;}started.push({path,loop:this.loop,rms:Math.sqrt(sum/count)});}return start.apply(this,args);};
 });
 const h=await setup(page,width,{owned:true,resumeScene:'br2e2_deadline'});
 await page.locator('.lumi-season__play').click();await expect(page.locator('[data-scene-id="br2e2_deadline"]')).toBeVisible();
 await page.getByRole('button',{name:'Настройки звука'}).click();await page.getByRole('button',{name:/Звук Выкл/}).click();await page.getByRole('button',{name:'Готово'}).click();
 const sounds=()=>page.evaluate(()=>(window as any).__rosesDeadlineAudio as {path:string;loop:boolean;rms:number}[]);
 await expect.poll(async()=> (await sounds()).filter(s=>!s.loop&&s.rms>.005).length).toBe(1);
 const before=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(before);await expect(page.locator('[data-scene-id="br2e2_deadline"]')).toBeVisible();
 // Let any accidentally duplicated one-shot have time to be dispatched.
 await page.waitForTimeout(800);expect(await sounds()).toHaveLength(1);expect(h.actions).toEqual([]);expect(h.firstWrites).toEqual([]);expect(h.invoices).toEqual([]);
 await page.screenshot({path:info.outputPath('deadline-single-phone-'+width+'.png')});
});
