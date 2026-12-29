import {translateText,type Language} from '../i18n/language';

type ScheduleEntry={storyId:string;season:1|2;episode:number;at:string};
const PLAN:readonly [string,1|2,number,string][]=[
 // Once a week, one episode per story; these are the user's agreed Moscow slots.
 ['last-online',2,2,'2027-01-04'],['last-online',2,3,'2027-01-11'],['last-online',2,4,'2027-01-18'],['last-online',2,5,'2027-01-25'],
 ['house-of-black-roses',2,2,'2027-01-06'],['house-of-black-roses',2,3,'2027-01-13'],['house-of-black-roses',2,4,'2027-01-20'],['house-of-black-roses',2,5,'2027-01-27'],
 ['memory-for-two',1,3,'2027-01-08'],['memory-for-two',1,4,'2027-01-15'],['memory-for-two',1,5,'2027-01-22'],
 ['midnight-pulse',1,3,'2027-01-10'],['midnight-pulse',1,4,'2027-01-17'],['midnight-pulse',1,5,'2027-01-24'],
 ['white-noise',1,3,'2027-01-12'],['white-noise',1,4,'2027-01-19'],['white-noise',1,5,'2027-01-26'],['white-noise',1,6,'2027-02-02'],['white-noise',1,7,'2027-02-09'],
];
export const RELEASE_SCHEDULE:readonly ScheduleEntry[]=PLAN.map(([storyId,season,episode,date])=>({storyId,season,episode,at:date+'T18:00:00+03:00'}));
/** A release window is editorial metadata, never a proof of publication/access.
 * An unshipped chapter keeps its target for the entire Moscow release day; after midnight it no longer promises an elapsed date.
 */
export function upcomingRelease(storyId:string,season:number,episode:number,now=Date.now()):ScheduleEntry|undefined{
 const plan=RELEASE_SCHEDULE.find(x=>x.storyId===storyId&&x.season===season&&x.episode===episode);
 return plan&&Date.parse(plan.at)+6*60*60*1000>now?plan:undefined;
}
const locales:Record<Language,string>={ru:'ru-RU',en:'en-GB',de:'de-DE',ko:'ko-KR'};
export function formatReleaseDate(at:string,language:Language):string{
 const date=new Intl.DateTimeFormat(locales[language],{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Moscow'}).format(new Date(at));
 return translateText('Выход {0}',language,[date]);
}
export function plannedEpisodeLabel(storyId:string,season:number,episode:number,language:Language,now=Date.now()):string{
 const planned=upcomingRelease(storyId,season,episode,now);
 return planned?formatReleaseDate(planned.at,language):translateText('В разработке',language);
}
// Only known working titles. Unknown future chapter titles intentionally remain generic.
export const SEASON_TWO_PLANNED_TITLES:Readonly<Record<string,Readonly<Record<number,string>>>>={
 'last-online':{2:'За кадром'},
 'house-of-black-roses':{2:'Ночь без масок',3:'Цена близости'},
};
