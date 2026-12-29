import {test,expect} from '@playwright/test';
import {enterStory,seed} from './fixtures/story';

for(const width of [320,390]) test(`camera motion is perceptible within one reading beat at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:width===320?568:844});
  await enterStory(page,seed('ep1_first_meet'),false);
  const camera=page.locator('.lumi-camera');
  await expect(camera).toHaveAttribute('data-motion','push-in');
  const motion=await camera.evaluate(node=>{
    const animation=node.getAnimations().find(a=>a instanceof CSSAnimation);
    if(!animation)return {duration:Infinity,scale:1};
    animation.pause();
    const duration=Number(animation.effect!.getTiming().duration);
    animation.currentTime=1200;
    const m=new DOMMatrix(getComputedStyle(node).transform);
    return {duration,scale:m.a};
  });
  expect(motion.duration).toBeLessThanOrEqual(4500);
  expect(motion.scale).toBeGreaterThan(1.02);
  expect(motion.scale).toBeLessThan(1.075);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(()=>camera.evaluate(node=>getComputedStyle(node).animationName)).toBe('none');
});
