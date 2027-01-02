import {tr,getLanguage} from '../i18n/language';
import { STORY_CATALOG, getStoryCatalogEntry } from '../story/catalog';
import type { TelegramWebAppLike } from './telegram';

const BOT = 'https://t.me/lumi_history_bot';
const PUBLIC_MEDIA = 'https://zuev1ilya11-afk.github.io/lumi-stories/assets/share/';
const REFERRAL_STORY=/^(last-online|house-of-black-roses)$/;
const REFERRAL_TOKEN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHAREABLE = ['last-online', 'house-of-black-roses', 'memory-for-two', 'midnight-pulse', 'white-noise'] as const;

export function resolveSharedStory(initData: string): string | undefined {
  // start_param only selects the catalogue entry; it does not authorize or change progress.
  const value = new URLSearchParams(initData).get('start_param');
  if (!value) return undefined;
  const ref = /^ref_(last-online|house-of-black-roses)_([0-9a-f-]+)$/i.exec(value);
  const id = ref && REFERRAL_TOKEN.test(ref[2]) ? ref[1] : value.startsWith('story_') ? value.slice('story_'.length) : undefined;
  if (!id) return undefined;
  return STORY_CATALOG.some(story => story.id === id && story.available) ? id : undefined;
}

export function storyShareDetails(storyId: string, referralToken?:string): { title: string; link: string; messageUrl: string; mediaUrl?: string; mediaAsset?: string; caption: string } {
  const story = getStoryCatalogEntry(storyId);
  if (!story.available) throw new Error('Story not available');
  const target=referralToken && REFERRAL_STORY.test(story.id) && REFERRAL_TOKEN.test(referralToken)
    ? 'ref_'+story.id+'_'+referralToken.toLowerCase() : 'story_'+story.id;
  const link = `${BOT}?startapp=${encodeURIComponent(target)}`;
  const title=tr(story.title);
  const lang=getLanguage();
  const mediaFile=story.id+(lang==='ru'||['midnight-pulse','white-noise'].includes(story.id)?'':'.'+lang)+'.jpg';
  const message=tr("Читаю «{0}» в LUMI. Попробуй и ты ✨",title);
  const messageUrl = new URL('https://t.me/share/url');
  messageUrl.searchParams.set('url', link);
  messageUrl.searchParams.set('text', message);
  return {
    title,
    link,
    messageUrl: messageUrl.toString(),
    ...(SHAREABLE.some(id => id === story.id) ? { mediaUrl: `${PUBLIC_MEDIA}${mediaFile}`,mediaAsset:`assets/share/${mediaFile}` } : {}),
    caption: `${message}\n${link}`,
  };
}

export function canShareToStory(webApp?: TelegramWebAppLike): boolean {
  if (!webApp?.shareToStory) return false;
  try { return webApp.isVersionAtLeast?.('7.8') ?? true; }
  catch { return false; }
}

export function openStoryEditor(details: ReturnType<typeof storyShareDetails>, webApp?: TelegramWebAppLike): boolean {
  if (!details.mediaUrl || !canShareToStory(webApp)) return false;
  try {
    webApp!.shareToStory!(details.mediaUrl, {
      text: details.caption.slice(0, 200),
      // Telegram only supports a clickable link widget for Premium accounts.
      ...(webApp?.initDataUnsafe?.user?.is_premium === true ? { widget_link: { url: details.link, name: tr('Читать в LUMI') } } : {}),
    });
    return true;
  } catch { return false; }
}
