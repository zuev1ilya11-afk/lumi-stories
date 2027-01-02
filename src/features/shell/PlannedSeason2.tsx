import {WHITE_NOISE_S2_ENABLED} from '../../api/whiteNoiseSeason2';
import {useId} from 'react';
import {tr} from '../../i18n/language';

// These stories have no published continuation or authoritative S2 endpoint.
// This presentation must not call Season2Gate or infer access from local S1 progress.
export function hasPlannedSeason2(storyId: string): boolean {
  return storyId==='white-noise'?!WHITE_NOISE_S2_ENABLED:['memory-for-two','midnight-pulse'].includes(storyId);
}

export function PlannedSeason2() {
  const noteId=useId();
  return <>
    <nav className="lumi-season-tabs" aria-label={tr("Выбор сезона")} data-season2-status="planned">
      <button type="button" aria-pressed="true" disabled>{tr("Сезон 1")}</button>
      <button type="button" aria-pressed="false" disabled data-locked="true" aria-describedby={noteId}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
        {tr("Сезон 2")}
      </button>
    </nav>
    <p id={noteId} className="lumi-season-gate-note">{tr("В разработке. Доступ после выхода и подтверждённого завершения сезона 1.")}</p>
  </>;
}
