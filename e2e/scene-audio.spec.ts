import {test,expect,type Page} from '@playwright/test';
import {seed,episodeOne} from './fixtures/story';
import {installTelegram,signTelegramInitData,installMockLumiApi,createMockApiStore} from './fixtures/telegram';
import {parseEpisode} from '../src/story/schema';
import memoryRaw from '../src/content/memory-for-two/season-1/episode-1.json' with {type:'json'};
import rosesRaw from '../src/content/house-of-black-roses/season-1/episode-1.json' with {type:'json'};
import pulseRaw from '../src/content/midnight-pulse/season-1/episode-1.json' with {type:'json'};
import {readFileSync} from 'node:fs';
import {fixtureRuntime,savedRoute,replayStep} from './fixtures/reread';

type Played={path:string;loop:boolean;duration:number;rms:number;gain:number};
async function traceNativeAudio(page:Page){
 await page.addInitScript(()=>{
  const traces:{started:Played[];stopped:string[];decoded:string[]}={started:[],stopped:[],decoded:[]};
  (window as any).__sceneAudio=traces;
  const bytes=new WeakMap<ArrayBuffer,string>(),buffers=new WeakMap<AudioBuffer,string>();
  const fetchOriginal=window.fetch;
  window.fetch=async(...args:Parameters<typeof fetch>)=>{
   const resp=await fetchOriginal(...args);
   if(/\.m4a(?:$|\?)/.test(resp.url)){
    const original=resp.arrayBuffer.bind(resp);
    resp.arrayBuffer=async()=>{const value=await original();bytes.set(value,resp.url);return value;};
   }
   return resp;
  };
  const decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=async function(data,...args){
   const path=bytes.get(data);const buffer=await decode.call(this,data,...args);
   if(path){buffers.set(buffer,path);traces.decoded.push(path);}
   return buffer;
  };
  const targets=new WeakMap<AudioParam,number>(),gains=new WeakMap<AudioBufferSourceNode,GainNode>();
  const setTarget=AudioParam.prototype.setTargetAtTime;
  AudioParam.prototype.setTargetAtTime=function(value,time,constant){targets.set(this,value);return setTarget.call(this,value,time,constant);};
  const connect=AudioNode.prototype.connect;
  (AudioBufferSourceNode.prototype as any).connect=function(destination:any,...args:any[]){
   if(destination instanceof GainNode)gains.set(this,destination);
   return (connect as any).call(this,destination,...args);
  };
  const originalStart=AudioBufferSourceNode.prototype.start,originalStop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer){
    const path=buffers.get(this.buffer);
    if(path){const data=this.buffer.getChannelData(0);let sum=0,count=0;
     for(let i=0;i<data.length;i+=7){sum+=data[i]*data[i];count++;}
     const g=gains.get(this);
     traces.started.push({path,loop:this.loop,duration:this.buffer.duration,rms:Math.sqrt(sum/count),gain:g?targets.get(g.gain)??g.gain.value:0});
    }
   }
   return originalStart.apply(this,args);
  };
  AudioBufferSourceNode.prototype.stop=function(...args){const path=this.buffer&&buffers.get(this.buffer);if(path)traces.stopped.push(path);return originalStop.apply(this,args);};
 });
}
const trace=(page:Page)=>page.evaluate(()=>(window as any).__sceneAudio as {started:Played[];stopped:string[];decoded:string[]});
async function enable(page:Page){
 await page.getByRole('button',{name:'Настройки звука'}).click();
 await page.getByRole('button',{name:/Звук Выкл/}).click();
 await page.getByRole('button',{name:'Готово'}).click();
}
async function waitSound(page:Page,name:string){
 await expect.poll(async()=> (await trace(page)).started.some(x=>x.path.endsWith(name)&&x.loop&&x.duration>1&&x.rms>.005&&x.gain>0)).toBe(true);
}
async function open(page:Page,story:string,id:string,episode=episodeOne){
 const store=seed(id,episode);store.progress!.storyId=story;
 await page.emulateMedia({reducedMotion:'reduce'});await traceNativeAudio(page);
 await page.addInitScript(()=>{localStorage.setItem('lumi:language','ru');localStorage.removeItem('lumi:audio:v1');});
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_'+story));
 await installMockLumiApi(page,store);
 await page.goto('/');await page.getByRole('button',{name:id===episode.startSceneId?'Начать':'Продолжить',exact:true}).click();
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',id);
 return store;
}
for(const width of [320,390])test('muffled bus rain starts at the rainy beat, changes to score-only hall, and stops on mute at '+width,async({page})=>{
 await page.setViewportSize({width,height:844});
 const store=await open(page,'last-online','ep1_arrival');
 expect((await trace(page)).started).toEqual([]);
 await enable(page);await waitSound(page,'/music/last-online.m4a');
 // First beat is abstract narration; the following beat explicitly describes rain behind the bus window.
 expect((await trace(page)).started.filter(x=>x.path.includes('/ambience/rain'))).toHaveLength(0);
 await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.locator('[data-beat-index]')).toHaveAttribute('data-beat-index','1');
 await waitSound(page,'/ambience/rain-indoor.m4a');
 const {started}=await trace(page);const r=started.find(x=>x.path.endsWith('/rain-indoor.m4a'))!,m=started.find(x=>x.path.endsWith('/last-online.m4a'))!;
 expect(started.filter(x=>x.path.endsWith('/rain-v2.m4a'))).toHaveLength(0);
 // Require a genuine, audible decoded signal; indoor rain is intentionally muffled, not louder than the music.
 expect(r.rms*r.gain).toBeGreaterThan(.005);
 for(let i=0;i<15&&await page.locator('[data-scene-id]').getAttribute('data-scene-id')==='ep1_arrival';i++)await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','ep1_building');
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/ambience/hall.m4a'))).toHaveLength(0);
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/rain-indoor.m4a'))).toBe(true);
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/music/last-online.m4a'))).toHaveLength(1);
 await page.getByRole('button',{name:'Настройки звука'}).click();
 await page.getByRole('button',{name:/Звук Вкл/}).click();
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/music/last-online.m4a'))).toBe(true);
 expect(store.saves).toEqual(['ep1_building']);
 console.log('native mobile mix',width,JSON.stringify({rain:r,music:m}));
});
test('rain is muffled inside the car and becomes stronger only when Evelyn exits',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const store=await open(page,'house-of-black-roses','gothic_ep1_arrival',parseEpisode(rosesRaw));
 await enable(page);await waitSound(page,'/ambience/rain-indoor.m4a');
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/rain-v2.m4a'))).toHaveLength(0);
 await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.locator('[data-beat-index]')).toHaveAttribute('data-beat-index','1');
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/rain-v2.m4a'))).toHaveLength(0);
 await page.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect(page.locator('[data-beat-index]')).toHaveAttribute('data-beat-index','2');
 await waitSound(page,'/ambience/rain-v2.m4a');
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/rain-indoor.m4a'))).toBe(true);
 const {started}=await trace(page);
 const inside=started.find(x=>x.path.endsWith('/rain-indoor.m4a'))!,outside=started.find(x=>x.path.endsWith('/rain-v2.m4a'))!;
 expect(outside.rms*outside.gain).toBeGreaterThan(inside.rms*inside.gain);
 expect(store.saves).toEqual([]);
});
for(const {story,id,episode,expected} of [
 {story:'last-online',id:'ep1_campus_cafe',episode:episodeOne,expected:'/ambience/cafe.m4a'},
 {story:'midnight-pulse',id:'inside',episode:parseEpisode(pulseRaw),expected:'/ambience/club.m4a'},
 {story:'house-of-black-roses',id:'gothic_ep1_room',episode:parseEpisode(rosesRaw),expected:'/ambience/fireplace.m4a'},
])test('scene-specific native sound '+story+' '+id,async({page})=>{
 await open(page,story,id,episode);await enable(page);await waitSound(page,expected);
 await page.getByRole('button',{name:'Меню',exact:true}).click();
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith(expected))).toBe(true);
});

test('second season cinema plays native ambience without starting or changing earlier season',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await traceNativeAudio(page);
 await page.addInitScript(()=>{localStorage.setItem('lumi:language','ru');localStorage.removeItem('lumi:audio:v1');});
 const fixtures=JSON.parse(readFileSync('src/test/fixtures/s1-ending-fixtures.json','utf8'));
 const source={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_self',...fixtures.self.state};
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_last-online'));
 const store=seed('ep1_arrival');store.progress=source;await installMockLumiApi(page,store);
 const origin={...source,seasonId:'season-2',episodeId:'last-online-s2-e1',sceneId:'s2e1_01'};
 const current={...origin,sceneId:'s2e1_14'};
 await page.route('http://lumi.test/season2-premiere',async r=>r.fulfill({status:r.request().method()==='OPTIONS'?204:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data'},...(r.request().method()==='OPTIONS'?{}:{json:{status:'ready',episodePreviewFree:true,season2Owned:false,origin,current,revision:0,completed:false}})}));
 await page.goto('/');await page.getByRole('button',{name:'Сезон 2',exact:true}).click();
 await page.getByRole('button',{name:'Продолжить →',exact:true}).click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id','s2e1_14');
 await enable(page);await waitSound(page,'/ambience/cinema.m4a');
 expect(store.saves).toEqual([]);
});

test('authored phone and door Foley use native one-shot playback, not background loops',async({page})=>{
 await open(page,'last-online','ep1_photo_save');await enable(page);
 await expect.poll(async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/effects/phone.m4a')&&!x.loop&&x.duration>0&&x.rms*x.gain>.005).length).toBe(1);
 await page.getByRole('button',{name:'Настройки звука'}).click();await page.getByRole('button',{name:'Готово'}).click();
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/effects/phone.m4a'))).toHaveLength(1);
 const context=page.context(),newPage=await context.newPage();
 await open(newPage,'house-of-black-roses','gothic_ep1_foyer',parseEpisode(rosesRaw));await enable(newPage);
 expect((await trace(newPage)).started.some(x=>x.path.endsWith('/effects/door.m4a'))).toBe(false);
 await newPage.getByRole('button',{name:'Продолжить',exact:true}).click();
 await expect.poll(async()=> (await trace(newPage)).started.filter(x=>x.path.endsWith('/effects/door.m4a')&&!x.loop&&x.rms*x.gain>.005).length).toBe(1);
 await newPage.close();
});

for(const width of [320,390])test('menu music survives tabs, mutes and returns from reader at '+width,async({page})=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await traceNativeAudio(page);
 await page.addInitScript(()=>{localStorage.setItem('lumi:language','ru');localStorage.removeItem('lumi:audio:v1');});
 await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,seed(episodeOne.startSceneId));
 await page.goto('/');await expect(page.locator('.lumi-start__cta')).toBeVisible();
 const menuStarts=async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/music/home.m4a')).length;
 const menuStops=async()=> (await trace(page)).stopped.filter(x=>x.endsWith('/music/home.m4a')).length;
 expect(await menuStarts()).toBe(0);
 await page.getByRole('button',{name:'Настройки',exact:true}).click();
 await page.getByRole('button',{name:/Звук Выкл/}).click();
 await waitSound(page,'/music/home.m4a');
 for(const tab of ['Главная','Истории','Профиль','Настройки','Главная']){
  await page.getByRole('button',{name:tab,exact:true}).click();
  expect(await menuStarts()).toBe(1);expect(await menuStops()).toBe(0);
 }
 await page.getByRole('button',{name:'Настройки',exact:true}).click();
 await page.getByRole('button',{name:/Звук Вкл/}).click();
 await expect.poll(menuStops).toBe(1);
 await page.getByRole('button',{name:'Главная',exact:true}).click();expect(await menuStarts()).toBe(1);
 await page.getByRole('button',{name:'Настройки',exact:true}).click();
 await page.getByRole('button',{name:/Звук Выкл/}).click();await expect.poll(menuStarts).toBe(2);
 await page.getByRole('button',{name:'Главная',exact:true}).click();
 await page.locator('.lumi-start__cta').click();await expect.poll(menuStops).toBe(2);
 await page.getByRole('button',{name:'Начать',exact:true}).click();
 await expect(page.locator('[data-scene-id]')).toBeVisible();
 await waitSound(page,'/music/last-online.m4a');
 expect(await menuStarts()).toBe(2);
 await page.getByRole('button',{name:'Меню',exact:true}).click();
 await page.getByRole('button',{name:'Назад',exact:true}).click();
 await expect(page.getByRole('region',{name:'Истории',exact:true})).toBeVisible();
 await expect.poll(menuStarts).toBe(3);
 expect(await menuStops()).toBe(2);
});

test('saved sound preference resumes on a real gesture and page lifecycle without duplicate music',async({page})=>{
 await traceNativeAudio(page);
 await page.addInitScript(()=>{localStorage.setItem('lumi:language','ru');localStorage.setItem('lumi:audio:v1',JSON.stringify({enabled:true,music:.22,effects:.3}));});
 await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,seed(episodeOne.startSceneId));
 await page.goto('/');await expect(page.locator('.lumi-start__cta')).toBeVisible();
 const starts=async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/music/home.m4a')).length;
 const stops=async()=> (await trace(page)).stopped.filter(x=>x.endsWith('/music/home.m4a')).length;
 expect(await starts()).toBe(0);
 await page.getByRole('button',{name:'Истории',exact:true}).click();
 await waitSound(page,'/music/home.m4a');expect(await starts()).toBe(1);
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
 await expect.poll(stops).toBe(1);
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
 await expect.poll(starts).toBe(2);
 await page.getByRole('button',{name:'Профиль',exact:true}).click();
 expect(await starts()).toBe(2);expect(await stops()).toBe(1);
});

for(const width of [320,390])test('Memory station has no rail loop, actual footsteps stop at next beat and arrival signal plays once '+width,async({page})=>{
 await page.setViewportSize({width,height:844});
 const episode=parseEpisode(memoryRaw);const store=await open(page,'memory-for-two','mem_ep1_station',episode);
 await enable(page);await waitSound(page,'/music/memory.m4a');
 const button=page.getByRole('button',{name:'Продолжить',exact:true});
 const beat=()=>page.locator('[data-beat-index]').getAttribute('data-beat-index');
 const noRail=async()=>expect((await trace(page)).started.filter(x=>x.path.endsWith('/ambience/tram.m4a')||x.path.includes('/effects/knock'))).toHaveLength(0);
 await noRail();await button.click();await expect.poll(beat).toBe('1');
 await expect.poll(async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/effects/footstep.m4a')&&!x.loop).length).toBe(1);
 await button.click();await expect.poll(beat).toBe('2');
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/effects/footstep.m4a'))).toBe(true);
 for(let i=3;i<=7;i++){await button.click();await expect.poll(beat).toBe(String(i));await noRail();}
 await expect.poll(async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/effects/chime.m4a')&&!x.loop).length).toBe(1);
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/effects/footstep.m4a'))).toHaveLength(1);
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/music/memory.m4a'))).toHaveLength(1);
 expect((await trace(page)).stopped.filter(x=>x.endsWith('/music/memory.m4a'))).toHaveLength(0);
 expect(store.saves).toEqual([]);
});

test('quiet Memory laboratory is score-only, even after audio opt-in',async({page})=>{
 await open(page,'memory-for-two','mem_ep1_first',parseEpisode(memoryRaw));await enable(page);
 await waitSound(page,'/music/mood-warm.m4a');
 expect((await trace(page)).started.filter(x=>x.path.includes('/ambience/'))).toHaveLength(0);
});

test('auto-reading does not replay a one-shot or restart score on adjacent Memory station beats',async({page})=>{
 await page.setViewportSize({width:390,height:844});await open(page,'memory-for-two','mem_ep1_station',parseEpisode(memoryRaw));
 await enable(page);await waitSound(page,'/music/memory.m4a');
 const auto=page.getByRole('button',{name:'Автопродолжение'});await auto.click();
 await expect.poll(async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/effects/footstep.m4a')&&!x.loop).length,{timeout:15000}).toBe(1);
 await expect.poll(async()=>Number(await page.locator('[data-beat-index]').getAttribute('data-beat-index')),{timeout:20000}).toBeGreaterThanOrEqual(2);
 await auto.click();
 const {started,stopped}=await trace(page);
 expect(started.filter(x=>x.path.endsWith('/effects/footstep.m4a'))).toHaveLength(1);
 expect(started.filter(x=>x.path.endsWith('/ambience/tram.m4a')||x.path.includes('/effects/knock'))).toHaveLength(0);
 expect(started.filter(x=>x.path.endsWith('/music/memory.m4a'))).toHaveLength(1);
 expect(stopped.filter(x=>x.endsWith('/music/memory.m4a'))).toHaveLength(0);
});
test('canonical reread keeps station cue localized and silent between authored events without a progress write',async({page})=>{
 test.setTimeout(180000);await page.setViewportSize({width:320,height:844});await page.emulateMedia({reducedMotion:'reduce'});await traceNativeAudio(page);
 await page.addInitScript(()=>{localStorage.setItem('lumi:language','ru');localStorage.removeItem('lumi:audio:v1');});
 const story=fixtureRuntime('memory-for-two');const {saved,chosen,scenePath}=await savedRoute(story,1,{partial:true});expect(scenePath).toContain('mem_ep1_station');
 const store=createMockApiStore(false);store.season1PriceStars=0;store.progress=null;
 await installTelegram(page,await signTelegramInitData());await installMockLumiApi(page,store);
 await page.route('http://lumi.test/progress?**',async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  const id=new URL(route.request().url()).searchParams.get('storyId');await route.fulfill({json:{progress:id===story.id?saved:null},headers:{'Access-Control-Allow-Origin':'*'}});
 });
 await page.goto('/');await page.getByRole('button',{name:'Истории',exact:true}).click();
 await page.locator('.lumi-story-card[data-story-id="memory-for-two"]').click();
 await page.getByRole('button',{name:'Перечитать с начала'}).click();
 const stage=page.locator('[data-replay="true"][data-scene-id]');
 await expect(stage).toHaveAttribute('data-scene-id',story.firstEpisode.startSceneId);
 for(let i=0;i<220&&await stage.getAttribute('data-scene-id')!=='mem_ep1_station';i++)await replayStep(page,story.firstEpisode,chosen);
 await expect(stage).toHaveAttribute('data-scene-id','mem_ep1_station');await enable(page);await waitSound(page,'/music/memory.m4a');
 await replayStep(page,story.firstEpisode,chosen);
 await expect.poll(async()=> (await trace(page)).started.filter(x=>x.path.endsWith('/effects/footstep.m4a')&&!x.loop).length).toBe(1);
 await replayStep(page,story.firstEpisode,chosen);
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/effects/footstep.m4a'))).toBe(true);
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/ambience/tram.m4a')||x.path.includes('/effects/knock'))).toHaveLength(0);
 expect(store.saves).toEqual([]);
});
