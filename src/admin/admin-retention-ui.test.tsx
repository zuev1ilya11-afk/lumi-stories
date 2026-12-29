import {render,screen,within,cleanup,fireEvent} from '@testing-library/react';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {AdminAnalyticsScreen} from '../features/shell/AdminAnalyticsScreen';
import {setLanguage,type Language} from '../i18n/language';
import {getAdminAnalytics} from '../api/client';
vi.mock('../api/client',()=>({getAdminAnalytics:vi.fn()}));

const metrics={opened:0,startedFirst:0,finishedFirst:0,payingReaders:0,purchases:0,stars:0};
const base={updatedAt:'2026-12-28T19:00:00Z',registered:0,registeredToday:0,excludedTests:1,today:metrics,total:metrics,episodes:[],readers:[],readerCount:0};
afterEach(()=>{cleanup();setLanguage('ru');vi.resetAllMocks();});
describe('cohort retention display',()=>{
 it.each([
  ['ru','Возвращаемость читателей','D1 · На следующий день','D7 · На седьмой день','3 из 4 вернулись','Нет завершённых когорт'],
  ['en','Reader retention','D1 · Next day','D7 · Seventh day','3 of 4 returned','No mature cohorts yet'],
  ['ko','독자 재방문율','D1 · 다음 날','D7 · 7일째','4명 중 3명 재방문','아직 집계 가능한 코호트 없음'],
  ['de','Leserbindung','D1 · Am nächsten Tag','D7 · Am siebten Tag','3 von 4 zurückgekehrt','Noch keine abgeschlossenen Kohorten'],
 ] as const)('shows exact D1 and unavailable D7 in %s',async(lang,title,d1,d7,counts,noCohort)=>{
  setLanguage(lang as Language);
  vi.mocked(getAdminAnalytics).mockResolvedValue({...base,retention:{d1:{eligible:4,returned:3,rate:75},d7:{eligible:0,returned:0,rate:null}}});
  render(<AdminAnalyticsScreen initData="mock" onBack={()=>{}}/>);
  const section=await screen.findByRole('region',{name:title});
  expect(within(section).getByText(d1)).toBeInTheDocument();
  expect(within(section).getByText(d7)).toBeInTheDocument();
  expect(within(section).getByText('75%')).toBeInTheDocument();
  expect(within(section).getByText(counts)).toBeInTheDocument();
  expect(within(section).getByText('—')).toBeInTheDocument();
  expect(within(section).getByText(noCohort)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Сегодня'}));
  expect(within(section).getByText('75%')).toBeInTheDocument();
 });
 it('shows 0% when a closed cohort exists and no one returned',async()=>{
  vi.mocked(getAdminAnalytics).mockResolvedValue({...base,retention:{d1:{eligible:4,returned:0,rate:0},d7:{eligible:0,returned:0,rate:null}}});
  render(<AdminAnalyticsScreen initData="mock" onBack={()=>{}}/>);
  const section=await screen.findByRole('region',{name:'Возвращаемость читателей'});
  expect(within(section).getByText('0%')).toBeInTheDocument();
 });
});
