import {tr,useLanguage} from '../../i18n/language';
import {plannedEpisodeLabel,upcomingRelease,SEASON_TWO_PLANNED_TITLES} from '../../story/releaseSchedule';

/** Display-only planned rows: separate from every published graph/entitlement. */
export function UpcomingSeasonEpisodes({storyId,season=2,published=1,total=5}:{storyId:string;season?:number;published?:number;total?:number}){
 const language=useLanguage();
 return <>{Array.from({length:Math.max(0,total-published)},(_,i)=>{
 const num=published+i+1,planned=upcomingRelease(storyId,season,num),title=SEASON_TWO_PLANNED_TITLES[storyId]?.[num];
 return <article className="lumi-episode lumi-episode--locked" key={num} data-state="planned" data-release-at={planned?.at} data-episode-number={num}>
  <span className="lumi-episode__number">{String(num).padStart(2,'0')}</span>
  <div><strong>{title?tr(title):tr('Эпизод {0}',num)}</strong><small>{plannedEpisodeLabel(storyId,season,num,language)}</small></div>
  <span className="lumi-episode__icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></svg></span>
 </article>
 })}</>;
}
