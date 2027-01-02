import {expect,test,type Page} from '@playwright/test';
import type {ProgressDto} from '../src/api/types';
import raw from '../src/content/white-noise/season-1/episode-1.json' with {type:'json'};
import {parseEpisode} from '../src/story/schema';
import {installTelegram,signTelegramInitData} from './fixtures/telegram';
import {marker,step,zeroState} from './fixtures/story';
const ep=parseEpisode(raw),storyId='white-noise',seasonId='season-1';
const initial:ProgressDto={storyId,seasonId,episodeId:ep.id,sceneId:ep.startSceneId,...zeroState};
function store(p:ProgressDto|null=null){return {progress:p,saves:[] as ProgressDto[],invoices:0}}
async function setup(page:Page,s:ReturnType<typeof store>,lang='ru'){
 await page.emulateMedia({reducedMotion:'reduce'});await page.addInitScript(l=>localStorage.setItem('lumi:language',l),lang);
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_white-noise'));
 await page.route('http://lumi.test/**',async route=>{
  const r=route.request(),u=new URL(r.url()),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS','Content-Type':'application/json'};
  if(r.method()==='OPTIONS')return route.fulfill({status:204,headers,body:''});
  let data:unknown;
  if(u.pathname.endsWith('/bootstrap'))data={playerId:'p1',telegramUserId:555111,season1Owned:false,season1PriceStars:149,progress:null,storyProgress:s.progress?[s.progress]:[]};
  else if(u.pathname.endsWith('/payments/status'))data={season1Owned:false,priceStars:0,seasonSaleAvailable:false,continuationAvailable:true,episodeRewindPriceStars:49,storyId,seasonId};
  else if(u.pathname.endsWith('/progress')){
   if(r.method()==='PUT'){const dto=r.postDataJSON() as ProgressDto;expect(dto.storyId).toBe(storyId);expect(dto.episodeId).toBe(ep.id);s.saves.push(dto);s.progress=structuredClone(dto);}
   data={progress:u.searchParams.get('storyId')==='last-online'?null:s.progress};
  }else if(u.pathname.endsWith('/chapter-subscription'))data={subscribed:false};
  else if(u.pathname.endsWith('/analytics'))return route.fulfill({status:204,headers,body:''});
  else if(u.pathname.includes('/payments/invoice')){s.invoices++;return route.fulfill({status:400,headers,body:'{}'});}
  else return route.fulfill({status:404,headers,body:'{}'});
  return route.fulfill({status:200,headers,json:data});
 });
}
async function open(page:Page){await page.goto('/');await expect(page.locator('.lumi-season')).toHaveAttribute('data-story-id',storyId);await expect(page.locator('.lumi-episode[data-state=planned]')).toHaveCount(5);await page.locator('.lumi-season__play').click();await expect(page.locator('[data-scene-id]')).toBeVisible();}
for(const [lang,title] of [['ru','Белый шум'],['en','White Noise'],['de','Weißes Rauschen'],['ko','백색 소음']])test('premiere catalog and choice '+lang,async({page})=>{
 await page.setViewportSize({width:320,height:568});const s=store({...initial,sceneId:'wn_c2',flags:{wn_c1:'A'}});
 await setup(page,s,lang);await page.goto('/');await expect(page.locator('.lumi-season h1')).toHaveText(title+' 18+');await expect(page.locator('.lumi-episode[data-state=planned]')).toHaveCount(5);await page.locator('.lumi-season__play').click();
 await expect(page.locator('[data-testid=story-stage]')).toHaveAttribute('data-translation',lang==='ru'?'original':'reviewed');
 await expect(page.locator('.lumi-choice')).toHaveCount(3);
 expect(await page.locator('.lumi-dialogue__copy').evaluate(el=>el.scrollHeight<=el.clientHeight+1)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'test-results/white-noise-'+lang+'-320.png',animations:'disabled'});
 await page.locator('.lumi-choice').nth(1).click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','wn_c2b');expect(s.progress?.flags.wn_c2).toBe('B');expect(s.invoices).toBe(0);
});
test('read all scenes on a complete choice route, reload and no invoice',async({page})=>{
 test.setTimeout(180000);const s=store();await setup(page,s);
 await open(page);let n=0;let last='';
 for(let i=0;i<240;i++){
  const id=await page.locator('[data-scene-id]').getAttribute('data-scene-id');
  if(id==='wn_end' && await page.locator('.lumi-dialogue__advance').count()===0)break;
  if(await page.getByRole('button',{name:'К сезону',exact:true}).isVisible())break;
  if(await page.locator('.lumi-choice').count()){
    await page.locator('.lumi-choice').nth(n++===0?1:0).click();
    await expect.poll(()=>s.progress?.sceneId).not.toBe(id);
    // The progress save can resolve before the scene transition finishes.
    await expect(page.locator('[data-scene-id]')).not.toHaveAttribute('data-scene-id',id!);
    await expect(page.locator('.lumi-choice')).toHaveCount(0);
    if(n===1){const before=s.saves.length;await open(page);expect(s.saves.length).toBe(before);}
  }else{
    await step(page,[],ep);
    if(await page.getByRole('button',{name:'К сезону',exact:true}).isVisible())break;
  }
  last=(await marker(page));
 }
 expect(n).toBe(5);expect(s.progress?.sceneId).toBe('wn_end');expect(Object.keys(s.progress!.flags)).toHaveLength(5);expect(s.invoices).toBe(0);await page.screenshot({path:'test-results/white-noise-finale.png',animations:'disabled'});
});
