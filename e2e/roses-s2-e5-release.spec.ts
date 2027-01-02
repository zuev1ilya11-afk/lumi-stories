import {expectReaderFrame, iphoneReader} from './fixtures/readerFrame';
import {test,expect,type Page} from '@playwright/test';
import {createMockApiStore,installMockLumiApi,installTelegram,signTelegramInitData} from './fixtures/telegram';
import {initializeRosesS2} from '../src/story/black-roses-season2-draft';
import {transitionRosesS2,terminalRosesS2,type RosesS2Progress} from '../supabase/functions/_shared/rosesSeason2/contract';
import {parseEpisode,type Episode} from '../src/story/schema';import {getScene,getAvailableChoices,applyChoice,resolveNextScene} from '../src/story/engine';
import type {ProgressDto} from '../src/api/types';import e1raw from '../src/content/house-of-black-roses/season-2/episode-1.json' with {type:'json'};import e2raw from '../src/content/house-of-black-roses/season-2/episode-2.json' with {type:'json'};import e3raw from '../src/content/house-of-black-roses/season-2/episode-3.json' with {type:'json'};
import {marker} from './fixtures/story';
import e4raw from '../src/content/house-of-black-roses/season-2/episode-4.json' with {type:'json'};
import e5raw from '../src/content/house-of-black-roses/season-2/episode-5.json' with {type:'json'};
const e5=parseEpisode(e5raw),e1=parseEpisode(e1raw),e2=parseEpisode(e2raw),e3=parseEpisode(e3raw),e4=parseEpisode(e4raw),STORY='house-of-black-roses',SEASON='season-2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
type Action={kind:'start'|'advance'|'choose';revision?:number;choiceId?:string};
function completePremiere(){const initial=initializeRosesS2({storyId:STORY,seasonId:'season-1',episodeId:STORY+'-s1-e5',sceneId:'gothic_ep5_end_adrian'})!;const origin:RosesS2Progress={...initial,storyId:STORY,seasonId:SEASON,episodeId:e1.id,sceneId:e1.startSceneId};let current=origin,revision=0;while(!terminalRosesS2(current)){const s=getScene(e1,current.sceneId),choices=getAvailableChoices(s,current);const chosen=choices[0];const next=transitionRosesS2(current,chosen?{kind:'choose',choiceId:chosen.id}:{kind:'advance'});if(!next||revision++>100)throw Error('E1 fixture failed');current=next;}return{origin,current,revision};}
function move(ep:Episode,p:ProgressDto,action:Action):ProgressDto|null{const s=getScene(ep,p.sceneId);if(s.kind==='terminal')return null;const state={junhoScore:p.junhoScore,taeyunScore:p.taeyunScore,truthScore:p.truthScore,riskScore:p.riskScore,flags:p.flags as Record<string,string|number|boolean>};if(s.choices?.length){const c=getAvailableChoices(s,state).find(c=>c.id===action.choiceId);if(!c||action.kind!=='choose')return null;return {...p,...applyChoice(state,c),sceneId:c.nextSceneId};}const to=resolveNextScene(s,state);return action.kind==='advance'&&to?{...p,sceneId:to}:null;}
function finish(ep:Episode,initial:ProgressDto,relationship?:'adrian'|'lucian'){let current=initial,revision=0;while(getScene(ep,current.sceneId).kind!=='terminal'){const choices=getAvailableChoices(getScene(ep,current.sceneId),current as any);const c=relationship&&current.sceneId==='br2e4_choice'?choices.find(c=>c.id===`br2e4_relationship_${relationship}`):choices[0];current=move(ep,current,c?{kind:'choose',choiceId:c.id}:{kind:'advance'})!;if(++revision>150)throw Error('fixture cycle');}return{origin:initial,current,revision};}
function toOptions(initial:ProgressDto){let current=initial,revision=0;while(current.sceneId!=='br2e5_options'){const choices=getAvailableChoices(getScene(e5,current.sceneId),current as any);current=move(e5,current,choices[0]?{kind:'choose',choiceId:choices[0].id}:{kind:'advance'})!;if(++revision>150)throw Error('option fixture cycle');}return{origin:initial,current,revision};}
async function setup(page:Page,width:number,opts:{owned?:boolean;e4Incomplete?:boolean;e5GateOff?:boolean;e5Complete?:boolean;e5AtOptions?:boolean;badOrigin?:boolean;relationship?:'adrian'|'lucian'}={}){await page.setViewportSize({width,height:width===320?568:844});await page.emulateMedia({reducedMotion:'reduce'});const init=await signTelegramInitData(555112,1_800_000_000,'story_house-of-black-roses');await installTelegram(page,init);const store=createMockApiStore(true);store.progress={storyId:STORY,seasonId:'season-1',episodeId:STORY+'-s1-e5',sceneId:'gothic_ep5_end_adrian',junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{gothic_ending:'adrian'}};await installMockLumiApi(page,store);
 const first=completePremiere(),origin2:ProgressDto={...first.current,episodeId:e2.id,sceneId:e2.startSceneId},second=finish(e2,origin2);const origin3:ProgressDto={...second.current,episodeId:e3.id,sceneId:e3.startSceneId};const third=finish(e3,origin3);const origin4:ProgressDto={...third.current,episodeId:e4.id,sceneId:e4.startSceneId};const fourth=opts.e4Incomplete?{origin:origin4,current:origin4,revision:0}:finish(e4,origin4,opts.relationship);const frozen=JSON.stringify([first,second,third,fourth]);const origin5:ProgressDto={...fourth.current,episodeId:e5.id,sceneId:e5.startSceneId};const end5=opts.e5Complete?finish(e5,origin5):opts.e5AtOptions?toOptions(origin5):null;let current:ProgressDto|null=end5?.current??null,revision=end5?.revision??0,reads=0,conflictOnce=false;const actions:Action[]=[],oldWrites:Action[]=[],invoices:unknown[]=[];const owned=opts.owned!==false;const signed=(r:any)=>expect(r.request().headers()['x-telegram-init-data']).toBe(init);
 await page.route('http://lumi.test/roses-season2-premiere**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});signed(r);if(r.request().method()==='POST')oldWrites.push(r.request().postDataJSON());return r.fulfill({json:{status:'ready',episodePreviewFree:true,season2Owned:false,...first,completed:true},headers:cors});});
 await page.route('http://lumi.test/roses-season2-continuation**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});signed(r);if(r.request().method()==='POST')oldWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,...second,completed:true}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/roses-season2-episode3-continuation**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});signed(r);if(r.request().method()==='POST')oldWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,...third,completed:true}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/roses-season2-episode5-continuation**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});signed(r);if(r.request().method()==='GET')reads++;if(opts.e5GateOff)return r.fulfill({status:404,json:{error:'NOT_FOUND'},headers:cors});if(r.request().method()==='POST'){const a=r.request().postDataJSON() as Action;actions.push(a);expect(Object.keys(a).sort()).toEqual(a.kind==='start'?['kind']:a.kind==='advance'?['kind','revision']:['choiceId','kind','revision']);expect(owned).toBe(true);expect(opts.e4Incomplete).not.toBe(true);if(a.kind==='start'){if(!current)current=origin5;}else{expect(a.revision).toBe(revision);expect(current).not.toBeNull();current=move(e5,current!,a);expect(current).not.toBeNull();revision++;if(conflictOnce){conflictOnce=false;return r.fulfill({status:409,json:{error:'STALE_PROGRESS'},headers:cors});}}}return r.fulfill({json:current?{status:'ready',episodePreviewFree:false,season2Owned:true,origin:opts.badOrigin?{...origin5,riskScore:origin5.riskScore+1}:origin5,current,revision,completed:getScene(e5,current.sceneId).kind==='terminal'}:{status:'eligible',episodePreviewFree:false,season2Owned:true},headers:cors});});
 await page.route('http://lumi.test/roses-season2-episode4-continuation**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});signed(r);if(r.request().method()==='POST')oldWrites.push(r.request().postDataJSON());return r.fulfill({json:owned?{status:'ready',episodePreviewFree:false,season2Owned:true,...fourth,completed:!opts.e4Incomplete}:{status:'blocked',episodePreviewFree:false,season2Owned:false,reason:'SEASON_REQUIRED'},headers:cors});});
 await page.route('http://lumi.test/payments/status**',r=>{if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:cors});const u=new URL(r.request().url());if(u.searchParams.get('storyId')!==STORY||u.searchParams.get('seasonId')!==SEASON)return r.fallback();return r.fulfill({json:{season1Owned:owned,priceStars:149,seasonSaleAvailable:true,continuationAvailable:true,episode4ContinuationAvailable:true,episode5ContinuationAvailable:!opts.e5GateOff,storyId:STORY,seasonId:SEASON},headers:cors});});await page.route('http://lumi.test/payments/invoice**',r=>{invoices.push(r.request().postDataJSON());return r.fulfill({status:403,headers:cors,json:{error:'unexpected'}});});
 await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',STORY);await page.locator('.lumi-season-tabs button').nth(1).click();await expect(page.locator('[data-season-id="season-2"]')).toBeVisible();const row=page.locator(`[data-episode-id="${e5.id}"]`);return{row,store,actions,oldWrites,invoices,reads:()=>reads,current:()=>current,conflict:()=>{conflictOnce=true},frozen:()=>JSON.stringify([first,second,third,fourth])===frozen,canonical:()=>JSON.stringify({origin5,current,revision})};}

// Add only after actual E4 canonical graph/assets/locale approved and front gate flipped in a separate candidate. No placeholder fixture.
for(const width of [320,390]){
 test(`E5 exact E4 terminal, same entitlement, scoped CAS, reload and no invoice ${width}`,async({page},info)=>{test.setTimeout(120000);const h=await setup(page,width);await expect(h.row).toHaveAttribute('data-state','available');await page.screenshot({path:info.outputPath(`E5-season-${width}.png`)});await h.row.click();await expect(page.locator('[data-scene-id="br2e5_start"]')).toBeVisible();expect(h.actions).toEqual([{kind:'start'}]);h.conflict();const s0=h.current()!.sceneId;for(let i=0;i<30&&h.current()?.sceneId===s0;i++){const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.current()!.sceneId);await page.reload();await page.getByRole('button',{name:'Сезон 2'}).click();await expect(h.row).toHaveAttribute('data-state','current');await h.row.click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',h.current()!.sceneId);expect(h.actions.filter(a=>a.kind==='start')).toHaveLength(1);expect(h.actions.filter(a=>a.kind==='advance')).toHaveLength(1);expect(h.oldWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.store.saves).toEqual([]);expect(h.frozen()).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);});
 test(`E5 reread locks alternatives and preserves canonical choices ${width}`,async({page},info)=>{test.setTimeout(120000);const h=await setup(page,width,{e5Complete:true});await expect(h.row).toHaveAttribute('data-state','completed');const stored=h.canonical();await page.getByRole('button',{name:/Перечитать — Эпизод 5/}).click();await expect(page.locator('[data-replay="true"][data-scene-id]')).toHaveAttribute('data-scene-id',e5.startSceneId);for(let i=0;i<100&&!await page.locator('.lumi-choice').count();i++){const prev=await marker(page);await page.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(prev);}await expect(page.locator('[data-replay-choice="original"]')).toHaveCount(1);for(const a of await page.locator('[data-replay-choice="locked"]').all())await expect(a).toBeDisabled();await page.screenshot({path:info.outputPath(`E5-reread-${width}.png`)});await page.getByRole('button',{name:'Выйти из перечитывания'}).click();expect(h.canonical()).toBe(stored);expect(h.actions).toEqual([]);expect(h.oldWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.store.saves).toEqual([]);});
}
for(const opts of [{owned:false},{e4Incomplete:true},{e5GateOff:true},{e5Complete:true,badOrigin:true}])test(`E5 fails closed ${JSON.stringify(opts)}`,async({page})=>{const h=await setup(page,320,opts);await expect(h.row).toHaveAttribute('data-state','locked');if(opts.e5Complete&&opts.badOrigin)await expect(page.getByRole('alert')).toBeVisible();if(opts.e4Incomplete||opts.owned===false||opts.e5GateOff)expect(h.reads()).toBe(0);expect(h.actions).toEqual([]);expect(h.oldWrites).toEqual([]);expect(h.invoices).toEqual([]);});


for(const width of [320,390])test('E5 power signed fourth choice, exact completion and locked local replay '+width,async({page},info)=>{
 test.setTimeout(240000);
 const h=await setup(page,width,{e5AtOptions:true,relationship:width===320?'adrian':'lucian'});
 await expect(h.row).toHaveAttribute('data-state','current');await h.row.click();
 const stage=page.locator('[data-testid="story-stage"]');await expect(stage).toHaveAttribute('data-scene-id','br2e5_options');
 for(let i=0;i<5&&!await stage.locator('.lumi-choice').count();i++){const before=await marker(page);await stage.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(before);}
 await expect(stage.locator('.lumi-choice')).toHaveCount(4);await page.screenshot({path:info.outputPath('E5-power-options-'+width+'.png')});
 await page.getByRole('button',{name:/Стать хозяйкой/}).click();await expect(stage).toHaveAttribute('data-scene-id','br2e5_power_claim');
 expect(h.actions.at(-1)?.choiceId).toBe('br2e5_take_power');
 const visited=new Set<string>();for(let i=0;i<35;i++){const id=await stage.getAttribute('data-scene-id');visited.add(id!);if(id==='br2e5_end_power')break;const before=await marker(page);await stage.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(before);}
 await expect(stage).toHaveAttribute('data-scene-id','br2e5_end_power');expect(h.current()?.flags.br2e5_resolution).toBe('power');expect(h.current()?.flags.br2e5_relationship_end).toBeUndefined();expect([...visited].some(x=>x.startsWith('br2e5_epilogue_')||x==='br2e5_end')).toBe(false);await page.screenshot({path:info.outputPath('E5-power-end-'+width+'.png')});
 await page.reload();await page.getByRole('button',{name:'Сезон 2'}).click();await expect(h.row).toHaveAttribute('data-state','completed');
 const stored=h.canonical(),writes=h.actions.length;await page.getByRole('button',{name:/Перечитать — Эпизод 5/}).click();
 await expect(stage).toHaveAttribute('data-scene-id',e5.startSceneId);
 for(let i=0;i<120;i++){const id=await stage.getAttribute('data-scene-id');const choices=stage.locator('.lumi-choice');if(id==='br2e5_options'&&await choices.count()){await expect(choices).toHaveCount(4);const original=stage.locator('[data-replay-choice="original"]');await expect(original).toContainText('Стать хозяйкой');for(const opt of await stage.locator('[data-replay-choice="locked"]').all())await expect(opt).toBeDisabled();break;}
 const before=await marker(page);if(await choices.count())await stage.locator('[data-replay-choice="original"]').click();else await stage.locator('.lumi-dialogue__advance').click();await expect.poll(()=>marker(page)).not.toBe(before);}
 await expect(stage).toHaveAttribute('data-scene-id','br2e5_options');await expect(stage.locator('[data-replay-choice="locked"]')).toHaveCount(3);await page.screenshot({path:info.outputPath('E5-power-replay-'+width+'.png')});
 await page.getByRole('button',{name:'Выйти из перечитывания'}).click();expect(h.canonical()).toBe(stored);expect(h.actions).toHaveLength(writes);expect(h.oldWrites).toEqual([]);expect(h.invoices).toEqual([]);expect(h.store.saves).toEqual([]);expect(h.frozen()).toBe(true);
});

// The reply may scroll with the answers, but the artwork and header stay put.
for (const width of [320, 390]) for (const lang of ['ru', 'en', 'de', 'ko']) {
  test(`E5 decision sheet ${width} ${lang}`, async ({ page }) => {
    await page.addInitScript(({ width, lang }) => {
      localStorage.setItem('lumi:language', lang);
      document.addEventListener('DOMContentLoaded', () => {
        const css = document.documentElement.style;
        css.setProperty('--tg-safe-area-inset-top', width === 320 ? '20px' : '47px');
        css.setProperty('--tg-content-safe-area-inset-top', '44px');
        css.setProperty('--tg-safe-area-inset-bottom', width === 320 ? '0px' : '34px');
      });
    }, { width, lang });
    const h = await setup(page, width, { e5AtOptions: true, relationship: 'adrian' });
    await expect(h.row).toHaveAttribute('data-state', 'current');
    await h.row.click();
    const stage = page.locator('[data-testid="story-stage"]');
    await expect(stage).toHaveAttribute('data-scene-id', 'br2e5_options');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    const camera = stage.locator('.lumi-camera');
    const before = (await camera.boundingBox())!;
    expect(before.height).toBeGreaterThan(width);
    await stage.locator('.lumi-dialogue__advance').click();
    const block = stage.locator('.lumi-story__content');
    const options = block.locator('.lumi-choice');
    await expect(options).toHaveCount(4);
    await expect(block.locator('.lumi-dialogue + .lumi-choices')).toHaveCount(1);
    const head = (await stage.locator('.lumi-story__topbar').boundingBox())!;
    const sheet = (await block.boundingBox())!;
    const question = (await block.locator('.lumi-dialogue').boundingBox())!;
    expect(sheet.y).toBeGreaterThanOrEqual(head.y + head.height);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(width === 320 ? 568 : 810);
    expect(sheet.width).toBeGreaterThan(width * .85);
    expect(question.y).toBeGreaterThanOrEqual(sheet.y);
    expect((await options.first().boundingBox())!.y).toBeGreaterThanOrEqual(question.y + question.height);
    expect(await block.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollTop === 0)).toBe(true);
    if (width === 320) await expect(block).toHaveAttribute('data-more', '');
    for (const button of await options.all()) {
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.y).toBeGreaterThanOrEqual(sheet.y - 1);
      expect(box.y + box.height).toBeLessThanOrEqual(sheet.y + sheet.height + 1);
      await button.click({ trial: true });
      expect(await camera.boundingBox()).toEqual(before);
    }
    await block.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await expect(block).not.toHaveAttribute('data-more', '');
    expect(await block.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(1);
    await options.last().click();
    await expect(stage).toHaveAttribute('data-scene-id', 'br2e5_power_claim');
    expect(h.actions.at(-1)?.choiceId).toBe('br2e5_take_power');
    expect(await block.evaluate(el => el.scrollTop)).toBe(0);
    expect(h.invoices).toEqual([]);
    expect(h.oldWrites).toEqual([]);
  });
}

test('iPhone reader edge: fourth option to Evelyn at the door', async ({page},info) => {
  test.setTimeout(120000);
  const h=await setup(page,393,{e5AtOptions:true,relationship:'adrian'});
  await iphoneReader(page);
  await expect(h.row).toHaveAttribute('data-state','current');
  await h.row.click();
  const stage=page.getByTestId('story-stage');
  await expect(stage).toHaveAttribute('data-scene-id','br2e5_options');
  const before=await expectReaderFrame(page);
  await stage.locator('.lumi-dialogue__advance').click();
  const options=stage.locator('.lumi-choice');
  await expect(options).toHaveCount(4);
  const decision=await expectReaderFrame(page,[.18,.15,.78,.36]);
  expect([decision.left,decision.top,decision.right,decision.bottom])
    .toEqual([before.left,before.top,before.right,before.bottom]);
  await page.screenshot({path:info.outputPath('iphone-choices.png')});
  await options.last().scrollIntoViewIfNeeded();
  await options.last().click();
  await expect(stage).toHaveAttribute('data-scene-id','br2e5_power_claim');
  for(let n=0;n<35;n++){
    const prev=await marker(page);
    if(prev.startsWith('br2e5_end_power:1:'))break;
    await stage.locator('.lumi-dialogue__advance').click();
    await expect.poll(()=>marker(page)).not.toBe(prev);
  }
  await expect(stage).toHaveAttribute('data-scene-id','br2e5_end_power');
  await expect(stage).toHaveAttribute('data-beat-index','1');
  await expect(stage.locator('.lumi-story__backdrop.is-loaded').last()).toHaveAttribute('src',/power-p07b-approved-r1\.webp$/);
  await expectReaderFrame(page,[.20,.19,.92,.50]); // face, hand on journal, open doorway
  await page.screenshot({path:info.outputPath('iphone-evelyn.png')});
  expect(h.invoices).toEqual([]);
  expect(h.oldWrites).toEqual([]);
});
