import { describe, expect, it, vi } from 'vitest';
import { canShareToStory, openStoryEditor, resolveSharedStory, storyShareDetails } from './sharing';

describe('story sharing helpers', () => {
  const ids = ['last-online', 'house-of-black-roses', 'memory-for-two'];
  it.each(ids)('makes a scoped public link for %s without any user data', storyId => {
    const details = storyShareDetails(storyId);
    expect(details.link).toBe(`https://t.me/lumi_history_bot?startapp=story_${storyId}`);
    expect(details.caption).toContain(details.link);
    expect(details.caption.length).toBeLessThanOrEqual(200);
    expect(details.mediaUrl).toMatch(/^https:\/\/[^/]+\/lumi-stories\/assets\/share\/[^/]+\.jpg$/);
    const share = new URL(details.messageUrl);
    expect(share.origin + share.pathname).toBe('https://t.me/share/url');
    expect(share.searchParams.get('url')).toBe(details.link);
    expect(share.searchParams.get('text')).toContain(details.title);
    expect(resolveSharedStory(`hash=test&start_param=story_${storyId}`)).toBe(storyId);
  });
  it.each(['', 'start_param=story_unknown', 'start_param=story___proto__', 'start_param=https://example.com', 'start_param=story_last-online%26x%3D1'])('rejects unknown / malformed start parameters', initData => {
    expect(resolveSharedStory(initData)).toBeUndefined();
  });

  it('only adds a clickable widget for Telegram Premium', () => {
    const details = storyShareDetails('last-online');
    const shareToStory = vi.fn();
    const isVersionAtLeast = vi.fn(() => true);
    expect(openStoryEditor(details, { shareToStory, isVersionAtLeast })).toBe(true);
    expect(isVersionAtLeast).toHaveBeenCalledWith('7.8');
    expect(shareToStory).toHaveBeenCalledWith(details.mediaUrl, { text: details.caption });
    expect(openStoryEditor(details, { shareToStory, isVersionAtLeast, initDataUnsafe: { user: { is_premium: true } } })).toBe(true);
    expect(shareToStory).toHaveBeenLastCalledWith(details.mediaUrl, { text: details.caption, widget_link: { url: details.link, name: 'Читать в LUMI' } });
  });

  it('does not open unsupported SDKs and reports failures safely', () => {
    const details = storyShareDetails('memory-for-two');
    const shareToStory = vi.fn(() => { throw new Error('SDK unavailable'); });
    expect(canShareToStory(undefined)).toBe(false);
    expect(openStoryEditor(details, { shareToStory, isVersionAtLeast: () => false })).toBe(false);
    expect(shareToStory).not.toHaveBeenCalled();
    expect(openStoryEditor(details, { shareToStory, isVersionAtLeast: () => true })).toBe(false);
  });
});

it('preserves ordinary share links and decodes a validated referral locator without changing progress', () => {
  const token='c82b1220-82a8-4fe9-9908-3d8712bc43e4';
  const details=storyShareDetails('last-online',token);
  expect(details.link).toBe('https://t.me/lumi_history_bot?startapp=ref_last-online_'+token);
  expect(resolveSharedStory('start_param=ref_last-online_'+token)).toBe('last-online');
  expect(resolveSharedStory('start_param=ref_house-of-black-roses_'+token)).toBe('house-of-black-roses');
  expect(resolveSharedStory('start_param=ref_memory-for-two_'+token)).toBeUndefined();
  expect(resolveSharedStory('start_param=ref_last-online_x')).toBeUndefined();
  expect(storyShareDetails('last-online').link).toContain('startapp=story_last-online');
});
