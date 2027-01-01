import { useEffect, useState, type ReactNode } from 'react';
import { season2Request, type S2Snapshot } from '../../api/season2';
import {whiteNoiseSeason2Request} from '../../api/whiteNoiseSeason2';
import { rosesSeason2Request } from '../../api/rosesSeason2Draft';
import { tr } from '../../i18n/language';

type GateStatus = S2Snapshot['status'] | 'loading' | 'error';

// The local episode number is not an entitlement. Ask the authenticated server
// for the verified ending (or an already started, independently saved season).
export function Season2Gate({initData,onOpen,storyId='last-online',variant='catalog',fallback}:{initData:string;onOpen:()=>void;storyId?:string;variant?:'catalog'|'finale';fallback?:ReactNode}) {
  const [status,setStatus] = useState<GateStatus>('loading');
  const [attempt,setAttempt] = useState(0);
  const [accessRequired,setAccessRequired]=useState(false);
  useEffect(()=>{
    const abort = new AbortController();
    const request=storyId==='white-noise'?whiteNoiseSeason2Request:storyId==='house-of-black-roses'?rosesSeason2Request:season2Request;
    request(initData,undefined,abort.signal)
      .then(data=>{if(!abort.signal.aborted){setStatus(data.status);setAccessRequired(data.status==='blocked'&&'reason' in data&&data.reason==='ACCESS_REQUIRED');}})
      .catch(()=>{if(!abort.signal.aborted)setStatus('error');});
    return ()=>abort.abort();
  },[initData,attempt,storyId]);
  const available=status==='eligible'||status==='confirm'||status==='ready';
  const note=<>
    {status==='blocked'&&<p className="lumi-season-gate-note" role="status">{tr(accessRequired?'Проверить доступ':variant==='finale'?"Сначала нужен подтверждённый завершённый финал первого сезона.":"После завершения первого сезона")}</p>}
    {status==='loading'&&<p className="lumi-season-gate-note" role="status">{tr("Загружаем историю…")}</p>}
    {status==='error'&&<div className="lumi-season-gate-note" role="status"><span>{tr("Не удалось загрузить историю.")}</span><button type="button" onClick={()=>{setStatus('loading');setAttempt(x=>x+1);}}>{tr("Повторить")}</button></div>}
  </>;
  // One primary action in the compact finale on small phones: continue
  // only when the server attests access; otherwise retain the library action.
  if(variant==='finale')return status==='blocked'||status==='error'?fallback??null:
    <button className="lumi-primary" type="button" disabled={!available} aria-busy={status==='loading'} onClick={()=>{if(available)onOpen();}}>{tr("Перейти ко второму сезону")} <span aria-hidden="true">→</span></button>;
  return <>
    <nav className="lumi-season-tabs" aria-label={tr("Выбор сезона")}>
      <button type="button" aria-pressed="true" disabled>{tr("Сезон 1")}</button>
      <button type="button" aria-pressed="false" disabled={!available} aria-busy={status==='loading'} data-locked={!available} onClick={()=>{if(available)onOpen();}}>
        {!available&&<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>}
        {tr("Сезон 2")}
      </button>
    </nav>
    {note}
  </>;
}
