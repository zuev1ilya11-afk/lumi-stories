import {tr} from '../../i18n/language';
import { useEffect, useId, useRef, useState } from 'react';
import { getReferralOffer } from '../../api/client';
import type { ReferralOffer } from '../../api/types';
import { getTelegramContext } from '../../telegram/telegram';
import { getStoryCatalogEntry } from '../../story/catalog';
import { publicAsset } from '../../publicAsset';
import { canShareToStory, openStoryEditor, storyShareDetails } from '../../telegram/sharing';

function ShareIcon() {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 16V3m-4 4 4-4 4 4M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>
  </svg>;
}

export function StoryShareControl({ storyId, compact = false, promoOnly = false }: { storyId: string; compact?: boolean; promoOnly?:boolean }) {
  const [offer,setOffer]=useState<ReferralOffer>();
  const [loading,setLoading]=useState(false);
  const [offerFailed,setOfferFailed]=useState(false);
  const offerRequest=useRef(0);
  const details = storyShareDetails(storyId,offer?.status==='available' ? offer.token : undefined);
  const rewardTitle=offer?.rewardStoryId ? tr(getStoryCatalogEntry(offer.rewardStoryId).title) : '';
  const eligibleStory=storyId==='last-online'||storyId==='house-of-black-roses';
  async function refreshOffer() {
    if(!eligibleStory)return;
    let initData:string;
    try{initData=getTelegramContext().initData;}catch{return;}
    const request=++offerRequest.current;
    setLoading(true);setOfferFailed(false);
    try{
      const data=await getReferralOffer(initData,storyId);
      if(offerRequest.current===request)setOffer(data);
    }catch{if(offerRequest.current===request){setOffer(undefined);setOfferFailed(true);}}
    finally{if(offerRequest.current===request)setLoading(false);}
  }
  useEffect(()=>{
    if(promoOnly)void refreshOffer();
    return ()=>{offerRequest.current++;};
  },[storyId,promoOnly]);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');
  const [opened, setOpened] = useState(false);
  const [storySupported, setStorySupported] = useState(false);

  function open() {
    setOpened(true);
    setNotice('');
    if(eligibleStory)void refreshOffer();
    setStorySupported(Boolean(details.mediaUrl) && canShareToStory(window.Telegram?.WebApp));
    if (typeof dialog.current?.showModal === 'function') dialog.current.showModal();
    else dialog.current?.setAttribute('open', '');
  }

  function close() {
    setOpened(false);
    if (typeof dialog.current?.close === 'function') dialog.current.close();
    else dialog.current?.removeAttribute('open');
    trigger.current?.focus();
  }

  function shareStory() {
    if(loading)return;
    if (openStoryEditor(details, window.Telegram?.WebApp)) {
      setNotice("Редактор сторис открыт. Публикацию подтвердите в Telegram.");
    } else {
      setStorySupported(false);
      setNotice("Редактор сторис недоступен. Можно открыть обложку или скопировать ссылку.");
    }
  }

  async function copyLink() {
    if(loading)return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Unsupported clipboard');
      await navigator.clipboard.writeText(details.link);
      setNotice("Ссылка скопирована.");
    } catch {
      linkField.current?.focus();
      linkField.current?.select();
      setNotice("Выделена ссылка. Скопируйте её вручную.");
    }
  }

  if(promoOnly && offer?.status!=='available' && !opened)return null;
  return <>
    {promoOnly ? <button className="lumi-referral-cta" type="button" ref={trigger} onClick={open} aria-haspopup="dialog">
      <span>{tr("Первые 10 · подарок за приглашение")}</span><strong>{tr("Полный сезон «{0}» бесплатно",rewardTitle)}</strong>
      <small>{tr("Осталось подарков: {0}",offer?.remaining??0)} · {tr("Пригласить друга")} ↗</small>
    </button> : <button ref={trigger} className={compact ? 'lumi-icon-button lumi-share__trigger' : 'lumi-share__trigger lumi-share__trigger--full'} type="button" aria-label={tr("Поделиться историей")} aria-haspopup="dialog" onClick={open}>
      <ShareIcon />{!compact && tr("Поделиться историей")}
    </button>}
    <dialog ref={dialog} className="lumi-share" aria-labelledby={titleId} onCancel={() => { setOpened(false); trigger.current?.focus(); }} onClose={() => setOpened(false)}>
      <div className="lumi-share__heading">
        <h2 id={titleId}>{tr("Поделиться")}</h2>
        <button className="lumi-icon-button" type="button" onClick={close} aria-label={tr("Закрыть")}>×</button>
      </div>
      <div className="lumi-share__preview">
        {opened && details.mediaUrl && <img alt="" src={publicAsset(details.mediaAsset!)} />}
        <div><strong>{details.title}</strong><p>{tr("Интерактивная история в LUMI. Без спойлеров.")}</p></div>
      </div>
      {loading ? <p className="lumi-share__hint" role="status">{tr("Проверяем доступность бонуса…")}</p> :
      offer?.status==='available' ? <div className="lumi-referral-info">
        <strong>{tr("Первые 10 · подарок за приглашение")}</strong>
        <p>{tr("Полный сезон «{0}» бесплатно",rewardTitle)}. {tr("Осталось подарков: {0}",offer.remaining??0)}.</p>
        <small>{tr("Новый читатель должен открыть персональную ссылку и начать первую главу. Один подарок на аккаунт.")}</small>
      </div> : offer?.status==='rewarded' ? <p className="lumi-share__hint">{tr("Ваш подарок: «{0}»",rewardTitle)}</p> : offer?.status==='closed' ? <p className="lumi-share__hint">{tr("Все 10 подарков уже выданы.")}</p> : offerFailed ? <p className="lumi-share__hint">{tr("Бонус сейчас недоступен. Обычная ссылка работает.")}</p> : null}
      <a className="lumi-share__action lumi-share__action--primary" href={details.messageUrl} aria-disabled={loading} target="_blank" rel="noopener noreferrer" onClick={event => {
        if(loading){event.preventDefault();return;}
        const sdk = window.Telegram?.WebApp;
        if (!sdk?.openTelegramLink) return;
        try { sdk.openTelegramLink(details.messageUrl); event.preventDefault(); }
        catch { /* Let the safe href provide the browser fallback. */ }
      }}>{tr("Отправить другу")}<span aria-hidden="true">↗</span></a>
      {storySupported ? <button className="lumi-share__action" type="button" disabled={loading} onClick={shareStory}>{tr("Добавить в сторис")}<span aria-hidden="true">↗</span></button> :
        <p className="lumi-share__hint">{tr("Редактор сторис доступен в поддерживаемых версиях Telegram.")} {details.mediaUrl && <a href={publicAsset(details.mediaAsset!)} target="_blank" rel="noopener noreferrer">{tr("Открыть обложку")}</a>}</p>}
      <button className="lumi-share__action" type="button" disabled={loading} onClick={() => void copyLink()}>{tr("Скопировать ссылку")}<span aria-hidden="true">⎘</span></button>
      <input ref={linkField} className="lumi-share__link" aria-label={tr("Ссылка на историю")} value={loading?'':details.link} readOnly onFocus={event => event.currentTarget.select()} />
      <p className="lumi-share__hint">{tr(offer?.status==='available'?"Ссылка содержит код приглашения, а не ваш профиль или прогресс.":"В ссылке только название истории: получатель откроет собственный прогресс.")}</p>
      <p role="status" className="lumi-share__notice">{notice && tr(notice)}</p>
    </dialog>
  </>;
}
