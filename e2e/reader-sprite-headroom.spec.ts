import {test,expect} from '@playwright/test';
import {enterStory,seed,inheritedState,episodeTwo} from './fixtures/story';
import {parseEpisode} from '../src/story/schema';
import raw from '../src/content/last-online/season-1/episode-5.json' with {type:'json'};

const episode=parseEpisode(raw);
for(const width of [320,390]) test(`sprite stage starts below controls, with shared floor and headroom on ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:width===320?568:844});
 await enterStory(page,seed('ep2_call',episodeTwo,inheritedState('trust')),false);
 await page.addStyleTag({content:':root {--tg-safe-area-inset-top:40px;}'});
 await expect(page.locator('.lumi-stage-layers')).toHaveAttribute('data-depth-stage','true');
 await page.locator('.lumi-actor img.is-loaded').last().waitFor();
 const geometry=await page.evaluate(()=>{
  const header=document.querySelector('.lumi-story__topbar')!.getBoundingClientRect();
  const bounds=[...document.querySelectorAll('.lumi-camera .lumi-actor')].map(n=>n.getBoundingClientRect().top);
  return {header:header.bottom,min:Math.min(...bounds),count:bounds.length,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 console.log('headroom',width,geometry);
 expect(geometry.count).toBeGreaterThan(0);
 expect(geometry.min).toBeGreaterThanOrEqual(geometry.header-3);
 expect(geometry.overflow).toBe(false);
 await page.screenshot({path:test.info().outputPath(`headroom-${width}.png`),animations:'disabled'});
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect.poll(()=>page.locator('.lumi-camera').evaluate(n=>getComputedStyle(n).animationName)).toBe('none');
});

for(const width of [320,390]) for(const scene of ['ep1_first_meet','ep5_junho_music']) test(`cinematic art ${scene} leaves safe header space through the camera move on ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:width===320?568:844});
 await enterStory(page,scene==='ep5_junho_music'?seed(scene,episode,inheritedState('trust')):seed(scene),false);
 await page.addStyleTag({content:':root {--tg-safe-area-inset-top:40px;}'});
 await expect(page.locator('.lumi-stage-layers')).toHaveAttribute('data-cg','true');
 await page.locator('.lumi-story__backdrop.is-loaded').last().waitFor();
 const geometry=await page.evaluate(()=>{
  const camera=document.querySelector('.lumi-camera')!;
  const animation=camera.getAnimations()[0];if(animation){animation.pause();animation.currentTime=1800;}
  const header=document.querySelector('.lumi-story__topbar')!.getBoundingClientRect(),bounds=camera.getBoundingClientRect();
  return {header:header.bottom,top:bounds.top,overflow:document.documentElement.scrollWidth>innerWidth};
 });
 console.log('CG safe headroom',width,geometry);
 expect(geometry.top).toBeGreaterThanOrEqual(geometry.header-2);
 expect(geometry.overflow).toBe(false);
 await page.screenshot({path:test.info().outputPath(`cg-headroom-${scene}-${width}.png`),animations:'disabled'});
});
