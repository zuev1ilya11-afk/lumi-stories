import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {mkdirSync,readFileSync} from 'node:fs';
import {verifyFinale,transitionS2,terminalS2} from '../supabase/functions/_shared/season2/contract.ts';
const base=process.env.S2_BROWSER_URL??'http://127.0.0.1:4231/';
if(new URL(base).hostname!=='127.0.0.1')throw Error('LOCAL_ONLY');
const output=process.env.S2_BROWSER_OUTPUT??'/tmp/lumi-s2prod-browser';
mkdirSync(output,{recursive:true});
const fixtures=JSON.parse(readFileSync('src/test/fixtures/s1-ending-fixtures.json','utf8'));
const browser=await chromium.launch({executablePath:process.env.LUMI_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};
for(const width of [320,390]){
 const page=await browser.newPage({viewport:{width,height:width===320?568:844},reducedMotion:'reduce'});
 const id=width===320?555111:555222,ending=width===320?'self':'junho';
 const source={playerId:'synthetic-'+id,storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_'+ending,...structuredClone(fixtures[ending].state),updatedAt:'2026-12-01T00:00:00Z'};
 const before=JSON.stringify(source);let row=null,s1Writes=0,mutations=0;
 const signed=new URLSearchParams({auth_date:'1800000000',user:JSON.stringify({id,first_name:'Тест'}),start_param:'story_last-online',hash:'fake'}).toString();
 await page.route('https://telegram.org/js/telegram-web-app.js*',r=>r.fulfill({body:'',contentType:'application/javascript'}));
 await page.addInitScript(({signed,id})=>{window.Telegram={WebApp:{initData:signed,initDataUnsafe:{user:{id,first_name:'Тест'}},ready(){},expand(){}}};},{signed,id});
 await page.route('http://lumi.test/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const reply=(json,status=200)=>route.fulfill({json,status,headers});
  if(url.pathname==='/bootstrap')return reply({playerId:source.playerId,telegramUserId:id,season1Owned:true,season1PriceStars:0,episodeRewindPriceStars:49,progress:source,storyProgress:[source]});
  if(url.pathname==='/payments/status')return reply({season1Owned:true,priceStars:0,episodeRewindPriceStars:49});
  if(url.pathname==='/progress'){
   if(req.method()==='GET')return reply({progress:url.searchParams.get('storyId')==='last-online'?source:null});
   s1Writes++;return reply({error:'NO_WRITE'},409);
  }
  if(url.pathname==='/chapter-subscription')return reply({subscribed:false});
  if(url.pathname==='/analytics')return reply({ok:true});
  if(url.pathname==='/season2-premiere'){
   if(req.method()==='POST'){
    mutations++;const action=req.postDataJSON();
    if(action.kind==='start'){
      const v=verifyFinale(source,action.legacyEnding);
      assert.equal(v.status,'eligible');row??={origin:v.origin,current:v.origin,revision:0};
    }else{
      assert.equal(action.revision,row.revision);
      const next=transitionS2(row.current,action);assert.ok(next);row={...row,current:next,revision:row.revision+1};
    }
   }
   return reply(row?{status:'ready',episodePreviewFree:true,season2Owned:false,...row,completed:terminalS2(row.current)}:{status:'eligible',episodePreviewFree:true,season2Owned:false});
  }
  return reply({error:'NOT_FOUND'},404);
 });
 await page.goto(base);
 await page.addStyleTag({content:':root {--lumi-safe-top:40px;--lumi-safe-bottom:22px;}'});
 await page.getByRole('button',{name:'Сезон 2',exact:true}).waitFor();
 await page.getByRole('button',{name:'Сезон 2',exact:true}).click();
 await page.getByRole('button',{name:'Начать',exact:false}).waitFor();
 assert.equal(mutations,0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
 await page.locator('.lumi-season__cover').evaluate(img=>img.decode());
 await page.screenshot({path:output+'/season2-'+width+'.png',fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Начать',exact:false}).click();
 const scene=()=>page.locator('[data-scene-id]').getAttribute('data-scene-id');
 assert.equal(await scene(),'s2e1_01');
 if(width===390)await page.screenshot({path:output+'/read-390.png',animations:'disabled'});
 for(let i=0;i<12&&await scene()==='s2e1_01';i++){await page.locator('.lumi-dialogue__advance').click();await page.waitForTimeout(100);}
 await page.waitForFunction(()=>document.querySelector('[data-scene-id]')?.getAttribute('data-scene-id')!=='s2e1_01',{},{timeout:5000});
 const mid=await scene();assert.notEqual(mid,'s2e1_01');
 await page.getByRole('button',{name:'Меню',exact:true}).click();
 await page.getByRole('button',{name:'Сезон 1',exact:true}).click();
 await page.locator('[data-episode-id="last-online-s1-e5"]').waitFor();
 await page.getByRole('button',{name:'Сезон 2',exact:true}).click();
 await page.getByRole('button',{name:'Продолжить',exact:false}).click();
 assert.equal(await scene(),mid);assert.equal(JSON.stringify(source),before);
 // Finish the actual graph on both phone sizes. Each move invokes mock server contract.
 for(let i=0;i<220;i++){
   await page.waitForFunction(()=>!!document.querySelector('.lumi-paywall,.lumi-choice:not([disabled]),.lumi-dialogue__advance:not([disabled])'));
   if(await page.locator('.lumi-paywall').count())break;
   await page.locator('.lumi-choice:not([disabled]),.lumi-dialogue__advance:not([disabled])').first().click();
   await page.waitForTimeout(30);
 }
 await page.locator('.lumi-paywall').waitFor();
 await page.getByRole('button',{name:'К сезону',exact:true}).click();
 await page.getByRole('button',{name:/Открыть финал/}).waitFor();assert.equal(terminalS2(row.current),true);
 await page.screenshot({path:output+'/completed-'+width+'.png',fullPage:true,animations:'disabled'});
 const saved=JSON.stringify(row),count=mutations;
 await page.getByRole('button',{name:/Перечитать с начала/}).click();assert.equal(await scene(),'s2e1_01');
 await page.locator('.lumi-dialogue__advance').click();
 await page.getByRole('button',{name:'Выйти из перечитывания'}).click();
 assert.equal(JSON.stringify(row),saved);assert.equal(mutations,count);assert.equal(s1Writes,0);
 await page.close();
}
await browser.close();console.log('PASS actual App 320/390 with signed-context mock, separate S2 start/resume, full chapter both routes, free reread no writes, S1 unchanged; no payment calls.');
