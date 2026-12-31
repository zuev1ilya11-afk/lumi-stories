import { corsHeaders, jsonResponse } from '../../_shared/http.ts';
import { verifyTelegramInitData } from '../../_shared/telegram.ts';

const EPISODES = [
  ...Array.from({ length: 5 }, (_, i) => `last-online-s1-e${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `house-of-black-roses-s1-e${i + 1}`),
  'last-online-s2-e1',
  'last-online-s2-e2',
  'last-online-s2-e3',
  'last-online-s2-e4',
  'last-online-s2-e5',
  'house-of-black-roses-s2-e1',
  'house-of-black-roses-s2-e2',
  'house-of-black-roses-s2-e3',
  'house-of-black-roses-s2-e4',
  'house-of-black-roses-s2-e5',
  'memory-for-two-s1-e1',
  'memory-for-two-s1-e2',
  'memory-for-two-s1-e3',
  'midnight-pulse-s1-e1',
  'midnight-pulse-s1-e2',
  'midnight-pulse-s1-e3',
  'midnight-pulse-s1-e4',
  'midnight-pulse-s1-e5',
  'white-noise-s1-e1',
  'white-noise-s1-e2',
  'white-noise-s1-e3',
];
const FIRST = new Set(EPISODES.filter(id => id.endsWith('-s1-e1')));
const KNOWN = new Set(EPISODES);
const VALID_ID = /^[1-9]\d{0,15}$/;

/** No credentials or allowlisted IDs are exposed to the client. A missing
 * role or missing migration denies access without breaking ordinary bootstrap. */
export async function isAnalyticsAdmin(supabaseUrl:string,secretKey:string,userId:number,fetcher:typeof fetch=fetch):Promise<boolean>{
  if(!Number.isSafeInteger(userId)||userId<=0)return false;
  try {
    const query=new URLSearchParams({select:'telegram_user_id',telegram_user_id:'eq.'+userId,limit:'1'});
    const response=await fetcher(supabaseUrl.replace(/\/$/,'')+'/rest/v1/lumi_analytics_admins?'+query,{headers:{apikey:secretKey}});
    if(!response.ok)return false;
    const rows=await response.json();
    return Array.isArray(rows)&&rows.length===1&&String(rows[0]?.telegram_user_id)===String(userId);
  }catch{return false;}
}
type Player = { id: string; created_at: string };
type Event = { player_id: string | null; event_name: string; episode_id: string | null; timestamp: string };
type Payment = { player_id: string; amount: number; paid_at: string | null };
type ReportInputs = { players: Player[]; events: Event[]; payments: Payment[]; testIds: Set<string>; now: string };

export function summarizeAnalytics({players,events,payments,testIds,now}:ReportInputs) {
  const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
  const dayStart = new Date(day+'T00:00:00+03:00').toISOString();
  const valid = new Set(players.map(p=>p.id));
  const live = (id:string|null):id is string => !!id && valid.has(id) && !testIds.has(id);
  const started = (e:Event) => e.event_name==='episode_started' || e.event_name==='episode_finished';
  const finished = (e:Event) => e.event_name==='episode_finished';
  const fromToday=(value:string)=>Date.parse(value)>=Date.parse(dayStart);
  const today = (e:Event)=>fromToday(e.timestamp);
  const clean=events.filter(e=>live(e.player_id));
  const count = (rows:Event[],pred:(e:Event)=>boolean) => new Set(rows.filter(pred).map(e=>e.player_id)).size;
  // Calendar-day retention from the first observed opening in the complete event history.
  // A cohort is eligible only after its target Moscow calendar day has ended.
  const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'});
  const ordinal=(time:string)=>Date.parse(dayFormat.format(new Date(time))+'T00:00:00Z')/86_400_000;
  const todayOrdinal=ordinal(now), nowMs=Date.parse(now);
  const openingDays=new Map<string,Set<number>>();
  for(const e of clean) {
    if(e.event_name!=='app_opened'||!e.player_id)continue;
    const time=Date.parse(e.timestamp);
    if(!Number.isFinite(time)||time>nowMs)continue;
    const dates=openingDays.get(e.player_id)??new Set<number>();
    dates.add(ordinal(e.timestamp));
    openingDays.set(e.player_id,dates);
  }
  const retentionFor=(offset:number)=>{
    let eligible=0,returned=0;
    for(const dates of openingDays.values()){
      const target=Math.min(...dates)+offset;
      if(target>=todayOrdinal)continue;
      eligible++;
      if(dates.has(target))returned++;
    }
    return {eligible,returned,rate:eligible?Math.round(returned/eligible*1000)/10:null};
  };
  const paymentsLive=payments.filter(p=>live(p.player_id)&&p.paid_at!==null);
  const summarize = (rows:Event[],p:Payment[]) => ({
    opened:count(rows,e=>e.event_name==='app_opened'),
    startedFirst:count(rows,e=>started(e)&&FIRST.has(e.episode_id??'')),
    finishedFirst:count(rows,e=>finished(e)&&FIRST.has(e.episode_id??'')),
    payingReaders:new Set(p.map(x=>x.player_id)).size,
    purchases:p.length,
    stars:p.reduce((sum,x)=>sum+x.amount,0),
  });
  const readerMap=new Map<string,{code:string;lastActivity:string;started:Set<string>;finished:Set<string>}>();
  for(const e of clean) {
    if(!e.player_id) continue;
    const r=readerMap.get(e.player_id)??{code:e.player_id.replace(/-/g,'').slice(0,12),lastActivity:e.timestamp,started:new Set(),finished:new Set()};
    if(Date.parse(e.timestamp)>Date.parse(r.lastActivity))r.lastActivity=e.timestamp;
    if(e.episode_id&&KNOWN.has(e.episode_id)&&started(e))r.started.add(e.episode_id);
    if(e.episode_id&&KNOWN.has(e.episode_id)&&finished(e))r.finished.add(e.episode_id);
    readerMap.set(e.player_id,r);
  }
  const episodeStats=EPISODES.map(episodeId=>({
    episodeId,
    started:count(clean,e=>e.episode_id===episodeId&&started(e)),
    finished:count(clean,e=>e.episode_id===episodeId&&finished(e)),
    todayStarted:count(clean,e=>today(e)&&e.episode_id===episodeId&&started(e)),
    todayFinished:count(clean,e=>today(e)&&e.episode_id===episodeId&&finished(e)),
  }));
  return {
    updatedAt:now, registered:players.filter(p=>!testIds.has(p.id)).length,
    registeredToday:players.filter(p=>!testIds.has(p.id)&&fromToday(p.created_at)).length,
    excludedTests:players.filter(p=>testIds.has(p.id)).length,
    today:summarize(clean.filter(today),paymentsLive.filter(p=>fromToday(p.paid_at!))),
    total:summarize(clean,paymentsLive), episodes:episodeStats,
    retention:{d1:retentionFor(1),d7:retentionFor(7)},
    readers:[...readerMap.values()].sort((a,b)=>Date.parse(b.lastActivity)-Date.parse(a.lastActivity)).slice(0,100)
      .map(r=>({code:r.code,lastActivity:r.lastActivity,started:[...r.started],finished:[...r.finished]})),
    readerCount:readerMap.size,
  };
}
export type AnalyticsReport=ReturnType<typeof summarizeAnalytics>;

// Read only necessary fields. No Telegram identifiers or event metadata leave the server.
// shortcut: paginated REST read is suitable for the pilot; switch to aggregate RPC at >50k events.
export async function fetchAnalyticsReport(
  supabaseUrl:string,secretKey:string,now:string,fetcher:typeof fetch=fetch
):Promise<AnalyticsReport> {
  const root=supabaseUrl.replace(/\/$/,'')+'/rest/v1/';
  const headers={apikey:secretKey,'Content-Type':'application/json'};
  const size=500, maxRows=50_000;
  async function rows<T>(table:string,select:string,filters:Record<string,string>):Promise<T[]> {
    const data:T[]=[];
    for(let offset=0;offset<=maxRows;offset+=size) {
      const query=new URLSearchParams({select,order:'id.asc',limit:String(size),offset:String(offset),...filters});
      const response=await fetcher(root+table+'?'+query,{headers});
      if(!response.ok)throw new Error('ANALYTICS_READ_FAILED');
      const chunk=await response.json();
      if(!Array.isArray(chunk)||chunk.length>size)throw new Error('ANALYTICS_READ_FAILED');
      data.push(...chunk as T[]);
      if(data.length>maxRows)throw new Error('ANALYTICS_LIMIT');
      if(chunk.length<size)return data;
    }
    throw new Error('ANALYTICS_LIMIT');
  }
  const excluded=[...new Set((await rows<{telegram_user_id:string|number}>('lumi_analytics_admins','telegram_user_id',{exclude_from_metrics:'eq.true',order:'telegram_user_id.asc'})).map(t=>String(t.telegram_user_id)).filter(s=>VALID_ID.test(s)&&Number.isSafeInteger(Number(s))))];
  const [players,events,payments,tests]=await Promise.all([
    rows<Player>('players','id,created_at',{created_at:'lte.'+now}),
    rows<Event>('analytics_events','player_id,event_name,episode_id,timestamp',{event_name:'in.(app_opened,episode_started,episode_finished)',timestamp:'lte.'+now}),
    rows<Payment>('star_payments','player_id,amount,paid_at',{status:'eq.paid',paid_at:'lte.'+now}),
    excluded.length?rows<{id:string}>('players','id',{telegram_user_id:'in.('+excluded.join(',')+')'}):Promise.resolve([]),
  ]);
  return summarizeAnalytics({players,events,payments,testIds:new Set(tests.map(t=>t.id)),now});
}

export async function handleAdminAnalytics(request:Request,dependencies:{
  botToken:string;nowSeconds:number;authorize:(id:number)=>Promise<boolean>;readReport:()=>Promise<AnalyticsReport>;
}):Promise<Response>{
  if(request.method!=='GET')return jsonResponse({error:'METHOD_NOT_ALLOWED'},405);
  let id:number;
  try {id=(await verifyTelegramInitData(request.headers.get('X-Telegram-Init-Data')??'',dependencies.botToken,dependencies.nowSeconds)).id;}
  catch{return jsonResponse({error:'UNAUTHORIZED'},401);}
  try {if(!await dependencies.authorize(id))return jsonResponse({error:'FORBIDDEN'},403);}catch{return jsonResponse({error:'FORBIDDEN'},403);}
  try{
    const report=await dependencies.readReport();
    return new Response(JSON.stringify(report),{status:200,headers:{...corsHeaders,'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
  }catch{return jsonResponse({error:'ANALYTICS_UNAVAILABLE'},503);}
}
