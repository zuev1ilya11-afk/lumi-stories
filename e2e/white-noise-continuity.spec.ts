import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import raw from '../src/content/white-noise/season-1/episode-1.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {zeroState} from './fixtures/story';

const episode=parseEpisode(raw),storyId='white-noise',seasonId='season-1';
const initial:ProgressDto={storyId,seasonId,episodeId:episode.id,sceneId:episode.startSceneId,...zeroState};
const seedFlags={wn_c1:'A',wn_c2:'A',wn_c3:'A',wn_c4:'A'};
const state={progress:{...initial},saves:[] as ProgressDto[],invoices:0};
async function setup(page:Page,width:number,language='ru',reduced=true){
  await page.setViewportSize({width,height:width===320?568:844});
  await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
  await page.addInitScript(lang=>localStorage.setItem('lumi:language',lang),language);
  await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_white-noise'));
  const s={progress:{...initial},saves:[] as ProgressDto[],invoices:0};
  await page.route('http://lumi.test/**',async route=>{
    const req=route.request(),url=new URL(req.url()),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
    let data:unknown;
    if(url.pathname.endsWith('/bootstrap'))data={playerId:'p1',telegramUserId:555111,season1Owned:false,season1PriceStars:149,progress:null,storyProgress:[s.progress]};
    else if(url.pathname.endsWith('/payments/status'))data={season1Owned:false,priceStars:0,seasonSaleAvailable:false,episodeRewindPriceStars:49,storyId,seasonId};
    else if(url.pathname.endsWith('/progress')){
      if(req.method()==='PUT'){const dto=req.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);expect(dto.episodeId).toBe(episode.id);s.saves.push(dto);s.progress=structuredClone(dto);}
      data={progress:url.searchParams.get('storyId')==='last-online'?null:s.progress};
    }else if(url.pathname.endsWith('/chapter-subscription'))data={subscribed:false};
    else if(url.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers,body:''});
    else if(url.pathname.includes('/payments/invoice')){s.invoices++;return route.fulfill({status:400,headers,body:'{}'});}
    else return route.fulfill({status:404,headers,body:'{}'});
    return route.fulfill({status:200,headers,json:data});
  });
  return s;
}
async function open(page:Page,s:typeof state,sceneId:string,flags:ProgressDto['flags']=seedFlags){
  s.progress={...initial,sceneId,flags:{...flags}};
  await page.goto('/');
  await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);
  await page.locator('.lumi-season__play').click();
  await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-scene-id',sceneId);
}
async function advance(page:Page,index:number){
  const stage=page.locator('[data-testid=story-stage]');
  // In ordinary motion mode the first tap may complete typewriter text.
  while(Number(await stage.getAttribute('data-beat-index'))<index){
    await page.locator('.lumi-dialogue__advance').click();
  }
  await expect(stage).toHaveAttribute('data-beat-index',String(index));
}
async function loadedShot(page:Page){
  const current=page.locator('.lumi-story__backdrop:not(.lumi-art-previous)').last();
  await expect(current).toHaveClass(/is-loaded/);
  // No screenshot on an undecoded or transitioning previous CG.
  await current.evaluate((el:HTMLImageElement)=>el.decode());
  await expect(page.locator('.lumi-story__backdrop.lumi-art-previous')).toHaveCount(0);
  return current;
}

async function expectShot(page:Page,name:string){
  const shot=await loadedShot(page);
  await expect(shot).toHaveAttribute('src',new RegExp(name+'\\.webp'));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}
for (const width of [320,390]) {
  test('continuous bus seating and Danya at '+width,async({page},info)=>{
    test.setTimeout(180000);
    const s=await setup(page,width);
    const targets:[string,ProgressDto['flags'],[number,string][]][]=[
      ['wn_bus',seedFlags,[[0,'bus-dialogue-continuity'],[2,'bus-dialogue-continuity'],[3,'bus-dialogue-continuity'],[6,'bus-dialogue-continuity']]],
      ['wn_warning',seedFlags,[[0,'bus-dialogue-continuity'],[2,'bus-dialogue-continuity'],[3,'bus'],[9,'bus']]],
      ['wn_c5a',{...seedFlags,wn_c5:'A'},[[0,'bus-share-continuity'],[4,'bus-share-continuity']]],
      ['wn_c5b',{...seedFlags,wn_c5:'B'},[[0,'bus'],[3,'bus']]],
      ['wn_c5c',{...seedFlags,wn_c5:'C'},[[0,'bus-dialogue-continuity'],[3,'bus-dialogue-continuity']]],
      ['wn_goodbye',{...seedFlags,wn_c5:'A'},[[0,'goodbye-continuity'],[2,'goodbye-continuity']]],
      ['wn_debt',{wn_c1:'A',wn_c2:'A'},[[0,'danya-stairs-continuity'],[1,'danya-stairs-continuity'],[2,'mark-worry']]],
      ['wn_pressure',{wn_c1:'A',wn_c2:'A'},[[0,'pressure-offer-continuity'],[2,'pressure-offer-continuity'],[3,'mark-cigarette-pressure'],[4,'mark-cigarette-pressure']]],
      ['wn_c3c',{wn_c1:'A',wn_c2:'A',wn_c3:'C'},[[0,'pressure-comply-continuity'],[1,'pressure-comply-continuity']]],
      ['wn_company',{wn_c1:'A'},[[0,'teen-company-continuity'],[1,'teen-first-cigarette'],[2,'teen-late-walk'],[3,'teen-mother-phone'],[4,'teen-absence']]],
      ['wn_c4c',{...seedFlags,wn_c4:'C'},[[0,'alone'],[1,'mark-window-continuity']]],
    ];
    for(const [scene,flags,beats] of targets){
      await open(page,s,scene,flags);
      for(const [beat,shot] of beats){
        await advance(page,beat);await expectShot(page,shot);
        await page.screenshot({path:info.outputPath('after-'+scene+'-'+beat+'.png'),animations:'disabled'});
      }
    }
    expect(s.invoices).toBe(0);
  });
}
