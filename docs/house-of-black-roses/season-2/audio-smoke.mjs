import {chromium} from 'playwright';import {strict as assert} from 'node:assert';
const browser=await chromium.launch({executablePath:process.env.LUMI_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox']});
try{for(const [scene,expected] of [['br2e1_adrian_talk',['/ambience/rain-v2.m4a','/music/mood-warm.m4a']],['br2e1_message_first',['/effects/phone.m4a','/music/mood-mystery.m4a']]]){
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await page.addInitScript(()=>{
  const records=[];window.__roseAudio=records;const bytes=new WeakMap(),buffers=new WeakMap(),origFetch=window.fetch;
  window.fetch=async(...args)=>{const resp=await origFetch(...args);if(/\.m4a(?:$|\?)/.test(resp.url)){const read=resp.arrayBuffer.bind(resp);resp.arrayBuffer=async()=>{const v=await read();bytes.set(v,resp.url);return v}}return resp};
  const dec=AudioContext.prototype.decodeAudioData;AudioContext.prototype.decodeAudioData=async function(data,...args){const p=bytes.get(data);const b=await dec.call(this,data,...args);if(p)buffers.set(b,p);return b};
  const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...args){const p=this.buffer&&buffers.get(this.buffer);if(p&&this.buffer){const x=this.buffer.getChannelData(0);let q=0,n=0;for(let i=0;i<x.length;i+=7){q+=x[i]*x[i];n++}records.push({path:p,loop:this.loop,rms:Math.sqrt(q/n)})}return start.apply(this,args)};
 });
 await page.goto('http://127.0.0.1:4175/roses-s2-preview.html?route=adrian&scene='+scene);
 await page.locator('[data-scene-id="'+scene+'"]').waitFor();await page.getByRole('button',{name:'Настройки звука'}).click();await page.getByRole('button',{name:/Звук Выкл/}).click();await page.getByRole('button',{name:'Готово'}).click();
 await page.waitForFunction(exp=>exp.every(e=>window.__roseAudio.some(x=>x.path.endsWith(e)&&x.rms>0.005)),expected,{timeout:10000});const records=await page.evaluate(()=>window.__roseAudio);assert(records.every(x=>x.rms>0.005));console.log(scene,records);await page.close();
}}finally{await browser.close()}
