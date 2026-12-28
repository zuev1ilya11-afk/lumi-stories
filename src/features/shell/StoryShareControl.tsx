import {tr} from '../../i18n/language';
import { useId, useRef, useState } from 'react';
import { publicAsset } from '../../publicAsset';
import { canShareToStory, openStoryEditor, storyShareDetails } from '../../telegram/sharing';

function ShareIcon() {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 16V3m-4 4 4-4 4 4M7 10H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-2"/>
  </svg>;
}

export function StoryShareControl({ storyId, compact = false }: { storyId: string; compact?: boolean }) {
  const details = storyShareDetails(storyId);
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
    if (openStoryEditor(details, window.Telegram?.WebApp)) {
      setNotice("Редактор сторис открыт. Публикацию подтвердите в Telegram.");
    } else {
      setStorySupported(false);
      setNotice("Редактор сторис недоступен. Можно открыть обложку или скопировать ссылку.");
    }
  }

  async function copyLink() {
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

  return <>
    <button ref={trigger} className={compact ? 'lumi-icon-button lumi-share__trigger' : 'lumi-share__trigger lumi-share__trigger--full'} type="button" aria-label={tr("Поделиться историей")} aria-haspopup="dialog" onClick={open}>
      <ShareIcon />{!compact && tr("Поделиться историей")}
    </button>
    <dialog ref={dialog} className="lumi-share" aria-labelledby={titleId} onCancel={() => { setOpened(false); trigger.current?.focus(); }} onClose={() => setOpened(false)}>
      <div className="lumi-share__heading">
        <h2 id={titleId}>{tr("Поделиться")}</h2>
        <button className="lumi-icon-button" type="button" onClick={close} aria-label={tr("Закрыть")}>×</button>
      </div>
      <div className="lumi-share__preview">
        {opened && details.mediaUrl && <img alt="" src={publicAsset(details.mediaAsset!)} />}
        <div><strong>{details.title}</strong><p>{tr("Интерактивная история в LUMI. Без спойлеров.")}</p></div>
      </div>
      <a className="lumi-share__action lumi-share__action--primary" href={details.messageUrl} target="_blank" rel="noopener noreferrer" onClick={event => {
        const sdk = window.Telegram?.WebApp;
        if (!sdk?.openTelegramLink) return;
        try { sdk.openTelegramLink(details.messageUrl); event.preventDefault(); }
        catch { /* Let the safe href provide the browser fallback. */ }
      }}>{tr("Отправить другу")}<span aria-hidden="true">↗</span></a>
      {storySupported ? <button className="lumi-share__action" type="button" onClick={shareStory}>{tr("Добавить в сторис")}<span aria-hidden="true">↗</span></button> :
        <p className="lumi-share__hint">{tr("Редактор сторис доступен в поддерживаемых версиях Telegram.")} {details.mediaUrl && <a href={publicAsset(details.mediaAsset!)} target="_blank" rel="noopener noreferrer">{tr("Открыть обложку")}</a>}</p>}
      <button className="lumi-share__action" type="button" onClick={() => void copyLink()}>{tr("Скопировать ссылку")}<span aria-hidden="true">⎘</span></button>
      <input ref={linkField} className="lumi-share__link" aria-label={tr("Ссылка на историю")} value={details.link} readOnly onFocus={event => event.currentTarget.select()} />
      <p className="lumi-share__hint">{tr("В ссылке только название истории: получатель откроет собственный прогресс.")}</p>
      <p role="status" className="lumi-share__notice">{notice && tr(notice)}</p>
    </dialog>
  </>;
}
