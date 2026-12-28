import {tr,getLanguage} from '../i18n/language';
import { STORY_CATALOG, getStoryCatalogEntry } from '../story/catalog';
import type { TelegramWebAppLike } from './telegram';

const BOT = 'https://t.me/lumi_history_bot';
const PUBLIC_MEDIA = 'https://zuev1ilya11-afk.github.io/lumi-stories/assets/share/';
const SHAREABLE = ['last-online', 'house-of-black-roses', 'memory-for-two'] as const;

export function resolveSharedStory(initData: string): string | undefined {
  // start_param only selects the catalogue entry; it does not authorize or change progress.
  const value = new URLSearchParams(initData).get('start_param');
  if (!value?.startsWith('story_')) return undefined;
  const id = value.slice('story_'.length);
  return STORY_CATALOG.some(story => story.id === id && story.available) ? id : undefined;
}

export function storyShareDetails(storyId: string): { title: string; link: string; messageUrl: string; mediaUrl?: string; mediaAsset?: string; caption: string } {
  const story = getStoryCatalogEntry(storyId);
  if (!story.available) throw new Error('Story not available');
  const link = `${BOT}?startapp=story_${encodeURIComponent(story.id)}`;
  const title=tr(story.title);
  const lang=getLanguage();
  const mediaFile=story.id+(lang==='ru'?'':'.'+lang)+'.jpg';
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
