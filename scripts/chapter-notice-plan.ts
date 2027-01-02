/** Offline sandbox only. No credentials, network calls, real chat IDs, or bot messages. */
type Release={approved:boolean;releasedAt:string;chapterId:string};
type Subscription={reader:string;storyId:string;language:string;subscribedAt:string;subscribed:boolean};
const chapterPattern=/^(last-online|house-of-black-roses|memory-for-two|midnight-pulse)-s[1-9]\d*-e[1-9]\d*$/;
const readerPattern=/^test-reader-[a-zA-Z0-9_-]+$/;
const time=(x:string)=>{const n=Date.parse(x);if(!Number.isFinite(n))throw Error('INVALID_TIME');return n;};
export function planChapterDispatch(release:Release,subscriptions:readonly Subscription[],ledger:readonly string[],now:string){
 const match=chapterPattern.exec(release.chapterId);
 if(!match||release.approved!==true||time(release.releasedAt)>time(now))throw Error('UNAPPROVED_OR_NOT_RELEASED');
 const prior=new Set(ledger);
 const planned=new Set<string>();
 for(const sub of subscriptions){
   if(!readerPattern.test(sub.reader)||!['ru','en','ko','de'].includes(sub.language))throw Error('SYNTHETIC_DATA_ONLY');
   if(!sub.subscribed||sub.storyId!==match[1]||time(sub.subscribedAt)>time(release.releasedAt))continue;
   const key=sub.reader+':'+release.chapterId;
   if(!prior.has(key))planned.add(key);
 }
 return [...planned].sort();
}
export function simulateChapterDispatch(release:Release,subscriptions:readonly Subscription[],ledger:readonly string[],now:string){
 const plan=planChapterDispatch(release,subscriptions,ledger,now);
 return {simulated:plan.length,ledger:[...new Set([...ledger,...plan])].sort()};
}
