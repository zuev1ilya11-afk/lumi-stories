import {expect, type Page} from '@playwright/test';

export async function iphoneReader(page: Page) {
  await page.setViewportSize({width:393, height:852});
  await page.addStyleTag({content:':root {--tg-safe-area-inset-top:47px;--tg-content-safe-area-inset-top:48px;--tg-safe-area-inset-bottom:34px;}'});
}

// Source coordinates, not percentages of the outer element: cover can crop
// horizontally OR vertically. Include the transform of the moving camera.
export async function expectReaderFrame(page: Page, focus?: [number, number, number, number]) {
  const image = page.locator('.lumi-story__backdrop.is-loaded:not(.lumi-art-previous)');
  await expect(image).toBeVisible();
  const g = await image.evaluate((img: HTMLImageElement) => {
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const stage = rect('.lumi-story'), header = rect('.lumi-story__topbar');
    const card = rect('.lumi-story__content'), r = img.getBoundingClientRect();
    const style = getComputedStyle(img);
    const scale = Math.max(r.width/img.naturalWidth, r.height/img.naturalHeight);
    const width = img.naturalWidth*scale, height = img.naturalHeight*scale;
    return {
      fit:style.objectFit, pos:style.objectPosition, filter:style.filter, mask:style.maskImage,
      left:r.left, right:r.right, top:r.top, bottom:r.bottom,
      stageLeft:stage.left, stageRight:stage.right, header:header.bottom, card:card.top,
      sourceX:r.left+(r.width-width)/2, sourceY:r.top, width, height,
      overflow:document.documentElement.scrollWidth>innerWidth,
    };
  });
  await expect(page.locator('.lumi-art-fill')).toHaveCount(0);
  expect(g.overflow).toBe(false);
  expect(g.fit).toBe('cover');
  expect(g.pos).toBe('50% 0%');
  expect(g.filter).not.toContain('blur');
  expect(g.mask).toContain('linear-gradient');
  expect(g.left).toBeLessThanOrEqual(g.stageLeft+.5);
  expect(g.right).toBeGreaterThanOrEqual(g.stageRight-.5);
  expect(g.top).toBeLessThan(g.card);
  expect(g.bottom).toBeGreaterThanOrEqual(g.card-.5);
  if (focus) {
    const [x,y,right,bottom]=focus;
    expect(g.sourceX+x*g.width).toBeGreaterThanOrEqual(g.stageLeft);
    expect(g.sourceX+right*g.width).toBeLessThanOrEqual(g.stageRight);
    expect(g.sourceY+y*g.height).toBeGreaterThanOrEqual(Math.max(g.header,g.top)-1);
    expect(g.sourceY+bottom*g.height).toBeLessThanOrEqual(Math.min(g.card,g.bottom)+1);
  }
  return g;
}
