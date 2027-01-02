import {chapterArt} from './chapterArt';
import {publicAsset} from '../../publicAsset';
import type { ReactNode } from 'react';
import { tr } from '../../i18n/language';

export function SeasonHeader({onBack, children}: {onBack(): void; children: ReactNode}) {
  return <header className="lumi-topbar lumi-season__topbar">
    <button className="lumi-icon-button" type="button" onClick={onBack} aria-label={tr("Назад")}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m15 6-6 6 6 6"/>
      </svg>
    </button>
    <strong>LUMI</strong>
    {children}
  </header>;
}

export type EpisodeState = 'completed' | 'current' | 'available' | 'locked' | 'paid' | 'planned';

function EpisodeIcon({ state, selectable }: { state: EpisodeState; selectable: boolean }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {selectable ? <path d="m9 6 6 6-6 6"/> :
      state === 'completed' ? <path d="m5 12 4 4L19 6"/> :
      state === 'current' || state === 'available' ? <><path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1zm0 0v15"/></> :
      state === 'planned' ? <><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></> :
      <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>}
  </svg>;
}

type EpisodeRowProps = {
  number: number;
  episodeId?: string;
  releaseAt?: string;
  title: string;
  state: EpisodeState;
  label: string;
  actionLabel?: string;
  locked: boolean;
  disabled?: boolean;
  onOpen?: () => void;
  onReplay?: () => void;
};

export function EpisodeRow({number, episodeId, releaseAt, title, state, label, actionLabel,
  locked, disabled, onOpen, onReplay}: EpisodeRowProps) {
  const art=!locked&&episodeId?chapterArt[episodeId]:undefined;
  const row = <article
    className={`lumi-episode${locked ? ' lumi-episode--locked' : ''}`}
    data-art={art?'yes':undefined} data-state={state} data-episode-id={episodeId} data-release-at={releaseAt}
    role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined}
    aria-disabled={onOpen ? disabled : undefined}
    aria-label={onOpen ? tr("Эпизод {0}: {1}. {2}", number, title, actionLabel ?? label) : undefined}
    onClick={disabled ? undefined : onOpen}
    onKeyDown={event => {
      if (disabled || !onOpen || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      onOpen();
    }}
  >
    {art ? <span className="lib-mini"><img alt="" loading="lazy" src={publicAsset(art)}/></span> :
      <span className="lumi-episode__number">{String(number).padStart(2, '0')}</span>}
    <div>{art&&<span className="lib-chapter">{tr("Глава {0}",number)}</span>}<strong>{title}</strong><small>{label}</small></div>
    <span className="lumi-episode__icon"><EpisodeIcon state={state} selectable={!!onOpen}/></span>
  </article>;

  // The saved ending and the read-only journey to it are distinct actions.
  if (!onReplay) return row;
  return <div className="lumi-episode-pair">
    {row}
    <button type="button" className="lumi-reread-action" disabled={disabled} onClick={onReplay}
      aria-label={tr('Перечитать — Эпизод {0}', number)}>{tr('Повторное чтение')}</button>
  </div>;
}
