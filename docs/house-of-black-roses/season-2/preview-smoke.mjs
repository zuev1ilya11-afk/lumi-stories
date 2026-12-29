import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {readFile,mkdir} from 'node:fs/promises';
const out='/tmp/roses-preview-shots';await mkdir(out,{recursive:true});
const root='src/content/house-of-black-roses/season-2/';
const graph=JSON.parse(await readFile(root+'episode-1.json','utf8')), allowed=JSON.parse(await readFile(root+'preview-assets.json','utf8'));
const targets=new Map();
for(const s of graph.scenes)for(const [i,b] of s.beats.entries()){
 const cg=b.presentation?.cg??s.presentation?.cg;
 if(cg&&!targets.has(cg))targets.set(cg,{scene:s.id,i});
}
assert.equal(targets.size,allowed.length);for(const path of allowed)assert(targets.has(path));
const browser=await chromium.launch({executablePath:process.env.LUMI_CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox']});
try {
 for(const width of [320,390]){
  const page=await browser.newPage({viewport:{width,height:width===320?568:844},reducedMotion:'reduce'});
  for(const [path,{scene,i}] of targets){
   const asset=path.split('/').pop().replace('.webp','');
   const route=scene.includes('adrian')?'adrian':scene.includes('lucian')?'lucian':scene.includes('house')?'house':'self';
   await page.goto(`http://127.0.0.1:4175/roses-s2-preview.html?route=${route}&scene=${scene}`);
   await page.locator(`[data-scene-id="${scene}"]`).waitFor();
   for(let j=0;j<i;j++){
    await page.getByRole('button',{name:'Продолжить сцену',exact:true}).click({force:true});
    await page.waitForTimeout(100);
   }
   await page.waitForFunction(path=>Array.from(document.images).some(im=>im.src.includes(path)&&im.complete&&im.naturalWidth>0),path,{timeout:5000});
   const m=await page.evaluate(path=>({overflow:document.documentElement.scrollWidth>innerWidth,text:document.body.innerText,images:Array.from(document.images).filter(im=>im.src.includes(path)&&im.complete&&im.naturalWidth>0).map(im=>({top:im.getBoundingClientRect().top,bottom:im.getBoundingClientRect().bottom,width:im.getBoundingClientRect().width}))}),path);
   assert.equal(m.overflow,false);assert(!m.text.includes('иллюстрация в работе'));assert(m.images.some(im=>im.width>0&&im.top>=0));
   await page.screenshot({path:`${out}/${asset}-${width}.png`,animations:'disabled'}); console.log(width,asset,scene,i,m.images);
  }
  await page.close();
 }
}finally{await browser.close()}
