import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {installTelegram,signTelegramInitData,installMockLumiApi} from './fixtures/telegram';
import {seed} from './fixtures/story';

type Played={path:string;loop:boolean;duration:number;rms:number;gain:number};
async function traceNative(page:Page){
 await page.addInitScript(()=>{
  const traces:{started:Played[];stopped:string[]}={started:[],stopped:[]};(window as any).__moodAudio=traces;
  const bytes=new WeakMap<ArrayBuffer,string>(),buffers=new WeakMap<AudioBuffer,string>();
  const fetchOriginal=window.fetch;
  window.fetch=async(...args:Parameters<typeof fetch>)=>{
   const resp=await fetchOriginal(...args);
   if(/\.m4a(?:$|\?)/.test(resp.url)){const original=resp.arrayBuffer.bind(resp);resp.arrayBuffer=async()=>{const value=await original();bytes.set(value,resp.url);return value;};}
   return resp;
  };
  const decode=AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData=async function(data,...args){const path=bytes.get(data);const b=await decode.call(this,data,...args);if(path)buffers.set(b,path);return b;};
  const targets=new WeakMap<AudioParam,number>(),gains=new WeakMap<AudioBufferSourceNode,GainNode>();
  const setTarget=AudioParam.prototype.setTargetAtTime;
  AudioParam.prototype.setTargetAtTime=function(value,time,constant){targets.set(this,value);return setTarget.call(this,value,time,constant);};
  const connect=AudioNode.prototype.connect;
  (AudioBufferSourceNode.prototype as any).connect=function(destination:any,...args:any[]){if(destination instanceof GainNode)gains.set(this,destination);return (connect as any).call(this,destination,...args);};
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.start=function(...args){
   const b=this.buffer,path=b&&buffers.get(b);if(path&&b){const data=b.getChannelData(0);let sum=0,count=0;
    for(let i=0;i<data.length;i+=7){sum+=data[i]*data[i];count++;}
    const g=gains.get(this);traces.started.push({path,loop:this.loop,duration:b.duration,rms:Math.sqrt(sum/count),gain:g?targets.get(g.gain)??g.gain.value:0});}
   return start.apply(this,args);
  };
  AudioBufferSourceNode.prototype.stop=function(...args){const path=this.buffer&&buffers.get(this.buffer);if(path)traces.stopped.push(path);return stop.apply(this,args);};
 });
}
const trace=(page:Page)=>page.evaluate(()=>(window as any).__moodAudio as {started:Played[];stopped:string[]});
async function openS2(page:Page,id:string,transitions:Record<string,string>){
 await traceNative(page);await page.emulateMedia({reducedMotion:'reduce'});
 await page.addInitScript(()=>{localStorage.setItem('lumi:language','ru');localStorage.removeItem('lumi:audio:v1');});
 const fixtures=JSON.parse(readFileSync('src/test/fixtures/s1-ending-fixtures.json','utf8'));
 const source={storyId:'last-online',seasonId:'season-1',episodeId:'last-online-s1-e5',sceneId:'ep5_end_junho',...fixtures.junho.state};
 await installTelegram(page,await signTelegramInitData(555111,1_800_000_000,'story_last-online'));
 const store=seed('ep1_arrival');store.progress=source;await installMockLumiApi(page,store);
 const origin={...source,seasonId:'season-2',episodeId:'last-online-s2-e1',sceneId:'s2e1_01'};
 let current={...origin,sceneId:id},revision=0;
 await page.route('http://lumi.test/season2-premiere',async r=>{
  const req=r.request();
  if(req.method()==='POST'){const next=transitions[current.sceneId];if(!next)throw Error('Unexpected mocked transition');current={...current,sceneId:next};revision++;}
  const options=req.method()==='OPTIONS';
  await r.fulfill({status:options?204:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type,X-Telegram-Init-Data'},...(options?{}:{json:{status:'ready',episodePreviewFree:true,season2Owned:false,origin,current,revision,completed:false}})});
 });
 await page.goto('/');await page.getByRole('button',{name:'Сезон 2',exact:true}).click();
 await page.getByRole('button',{name:'Продолжить →',exact:true}).click();await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',id);
 return store;
}
async function enable(page:Page){
 await page.getByRole('button',{name:'Настройки звука'}).click();await page.getByRole('button',{name:/Звук Выкл/}).click();await page.getByRole('button',{name:'Готово'}).click();
}
async function waitMusic(page:Page,name:string){
 await expect.poll(async()=> (await trace(page)).started.some(x=>x.path.endsWith('/music/'+name+'.m4a')&&x.loop&&x.duration>20&&x.rms*x.gain>.002)).toBe(true);
}
async function reach(page:Page,start:string,end:string){
 const marker=()=>page.locator('[data-scene-id]').evaluate(n=>n.getAttribute('data-scene-id')+':'+n.getAttribute('data-beat-index'));
 for(let i=0;i<12&&await page.locator('[data-scene-id]').getAttribute('data-scene-id')===start;i++){
  const before=await marker();await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect.poll(marker).not.toBe(before);
 }
 await expect(page.locator('[data-scene-id]')).toHaveAttribute('data-scene-id',end);
}
test('mystery cue is a native original loop, does not play until opt-in or restart on adjacent reveal beats',async({page})=>{
 await page.setViewportSize({width:320,height:780});const store=await openS2(page,'s2e1_14',{'s2e1_14':'s2e1_15'});
 expect((await trace(page)).started).toEqual([]);
 await enable(page);await waitMusic(page,'mood-mystery');
 await reach(page,'s2e1_14','s2e1_15');
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/mood-mystery.m4a'))).toHaveLength(1);
 expect((await trace(page)).started.filter(x=>x.path.endsWith('/mood-warm.m4a'))).toHaveLength(0);
 await page.getByRole('button',{name:'Настройки звука'}).click();await page.getByRole('button',{name:/Звук Вкл/}).click();
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/mood-mystery.m4a'))).toBe(true);
 expect(store.saves).toEqual([]);
 console.log('native mystery',JSON.stringify((await trace(page)).started.filter(x=>x.path.includes('/music/'))));
});
test('warm support arc returns to neutral original score and then the mystery cue without touching S1',async({page})=>{
 await page.setViewportSize({width:390,height:844});const store=await openS2(page,'s2e1_25_junho',{'s2e1_25_junho':'s2e1_26','s2e1_26':'s2e1_27'});
 expect((await trace(page)).started).toEqual([]);await enable(page);await waitMusic(page,'mood-warm');
 await reach(page,'s2e1_25_junho','s2e1_26');await waitMusic(page,'last-online');
 await reach(page,'s2e1_26','s2e1_27');await waitMusic(page,'mood-mystery');
 const names=(await trace(page)).started.filter(x=>x.path.includes('/music/')).map(x=>x.path.split('/').at(-1));
 expect(names).toEqual(['mood-warm.m4a','last-online.m4a','mood-mystery.m4a']);
 await page.getByRole('button',{name:'Настройки звука'}).click();await page.getByRole('button',{name:/Звук Вкл/}).click();
 await expect.poll(async()=> (await trace(page)).stopped.some(p=>p.endsWith('/mood-mystery.m4a'))).toBe(true);
 expect(store.saves).toEqual([]);
 console.log('native warm-neutral-mystery',JSON.stringify((await trace(page)).started.filter(x=>x.path.includes('/music/'))));
});
