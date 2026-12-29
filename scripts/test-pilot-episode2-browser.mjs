import {chromium} from 'playwright';
import assert from 'node:assert/strict';import fs from 'node:fs';
import {parseEpisode} from '../src/story/schema.ts';import {enumeratePaths} from '../src/story/validator.ts';
import {pilotEpisodeGuard} from '../supabase/functions/lumi-api/pilot-episodes.ts';
const base=process.env.PILOT_BROWSER_URL??'http://127.0.0.1:4232/';const output=process.env.PILOT_BROWSER_OUTPUT??'/tmp/lumi-pilot-browser';
if(new URL(base).hostname!=='127.0.0.1')throw Error('LOCAL_ONLY');
fs.mkdirSync(output,{recursive:true});
const b=await chromium.launch({executablePath:process.env.LUMI_CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};
try{for(const story of ['memory-for-two','midnight-pulse'])for(const width of [320,390]){
 const p=await b.newPage({viewport:{width,height:width===320?680:844},reducedMotion:'reduce'});const first=parseEpisode(JSON.parse(fs.readFileSync('src/content/'+story+'/season-1/episode-1.json','utf8')));const second=parseEpisode(JSON.parse(fs.readFileSync('src/content/'+story+'/season-1/episode-2.json','utf8')));
 const initial=enumeratePaths(first,{junhoScore:0,taeyunScore:0,truthScore:0,riskScore:0,flags:{}})[width===320?0:3];
 let source={playerId:'synthetic-'+width,storyId:story,seasonId:'season-1',episodeId:first.id,sceneId:initial.sceneIds.at(-1),...structuredClone(initial.state),updatedAt:'2026-12-29T00:00:00Z'};let writes=[], invoices=0,events=[];
 const signed=new URLSearchParams({auth_date:'1800000000',user:JSON.stringify({id:555111,first_name:'Тест'}),start_param:'story_'+story,hash:'fake'}).toString();
 await p.route('https://telegram.org/js/telegram-web-app.js*',r=>r.fulfill({body:'',contentType:'application/javascript'}));
 await p.addInitScript(signed=>{window.Telegram={WebApp:{initData:signed,initDataUnsafe:{user:{id:555111,first_name:'Тест'}},ready(){},expand(){}}};},signed);
 await p.route('http://lumi.test/**',async route=>{
  const req=route.request(),url=new URL(req.url());if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const reply=(json,status=200)=>route.fulfill({json,status,headers});
  if(url.pathname==='/bootstrap')return reply({playerId:source.playerId,telegramUserId:555111,season1Owned:false,season1PriceStars:149,episodeRewindPriceStars:49,progress:null,storyProgress:[source]});
  if(url.pathname==='/payments/status')return reply({season1Owned:false,priceStars:0,episodeRewindPriceStars:49});
  if(url.pathname==='/progress'){
   if(req.method()==='GET')return reply({progress:url.searchParams.get('storyId')===story?source:null});
   const input=req.postDataJSON();const guard=pilotEpisodeGuard(input,source);assert.ok(guard.allowed,JSON.stringify(guard));writes.push(input);source={...source,...input};return reply({progress:source});
  }
  if(url.pathname==='/chapter-subscription')return reply({subscribed:false});
  if(url.pathname==='/analytics'){events.push(req.postDataJSON());return reply({ok:true});}
  if(url.pathname.includes('invoice')){invoices++;return reply({error:'NO_INVOICE'},400);}
  return reply({error:'NOT_FOUND'},404);
 });
 await p.goto(base);await p.locator('.lumi-season__play').waitFor();
 assert.equal(await p.locator('[data-episode-id="'+second.id+'"]').count(),1);
 await p.locator('.lumi-season__play').click();await p.locator('[data-scene-id]').waitFor();
 for(let i=0;i<30 && !await p.getByRole('button',{name:'Продолжить — Эпизод 2'}).count();i++){const btn=p.getByRole('button',{name:'Продолжить',exact:true});if(await btn.count())await btn.click();else break;}
 await p.getByRole('button',{name:'Продолжить — Эпизод 2'}).click();await p.waitForFunction(id=>document.querySelector('[data-scene-id]')?.getAttribute('data-scene-id')===id,second.startSceneId);assert.equal(writes.length,1);assert.deepEqual(writes[0].flags,initial.state.flags);assert.equal(invoices,0);
 await p.screenshot({path:output+'/'+story+'-'+width+'-start.png'});
 let count=0;for(;count<260;count++){
   if(await p.getByText('Эпизод 3 в разработке').count())break;
   const choice=p.locator('.lumi-choice:not([disabled])').first(),advance=p.getByRole('button',{name:'Продолжить',exact:true});
   if(await choice.count())await choice.click();else if(await advance.count())await advance.click();else {await p.waitForTimeout(100);}
   await p.waitForTimeout(20);
 }
 assert.ok(count<260,'second episode did not finish');assert.equal(source.episodeId,second.id);assert.equal(source.sceneId,second.scenes.find(s=>s.kind==='terminal').id);assert.equal(invoices,0);assert.ok(writes.every(x=>x.storyId===story&&x.episodeId===second.id));
 await p.screenshot({path:output+'/'+story+'-'+width+'-finished.png'});
 console.log('PASS',story,width,'E1 ending→E2 free, inherited flags, '+writes.length+' writes, E3 teaser only, paid invoices '+invoices);
 await p.close();
}}finally{await b.close()}
