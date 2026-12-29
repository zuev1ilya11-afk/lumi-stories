import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {getAdminAnalytics} from '../api/client';
import type {AdminAnalyticsReport} from '../api/types';
import {AdminAnalyticsScreen} from '../features/shell/AdminAnalyticsScreen';
import {setLanguage} from '../i18n/language';

vi.mock('../api/client',()=>({getAdminAnalytics:vi.fn()}));
const metrics={opened:18,startedFirst:12,finishedFirst:7,payingReaders:2,purchases:2,stars:198};
const report:AdminAnalyticsReport={
  updatedAt:'2026-12-28T19:00:00Z',registered:24,registeredToday:3,excludedTests:1,
  total:metrics,today:{opened:5,startedFirst:3,finishedFirst:4,payingReaders:1,purchases:1,stars:49},
  retention:{d1:{eligible:4,returned:3,rate:75},d7:{eligible:0,returned:0,rate:null}},
  episodes:[
    {episodeId:'last-online-s1-e1',started:10,finished:7,todayStarted:2,todayFinished:3},
    {episodeId:'last-online-s1-e2',started:5,finished:2,todayStarted:1,todayFinished:0},
    {episodeId:'last-online-s2-e1',started:3,finished:1,todayStarted:1,todayFinished:1},
    {episodeId:'house-of-black-roses-s1-e1',started:7,finished:3,todayStarted:1,todayFinished:1},
    {episodeId:'memory-for-two-s1-e1',started:4,finished:2,todayStarted:0,todayFinished:0},
  ],
  readers:[
    {code:'demo001',lastActivity:'2026-12-28T18:45:00Z',started:['last-online-s1-e1','last-online-s2-e1','house-of-black-roses-s1-e1'],finished:['last-online-s1-e1','last-online-s2-e1']},
    {code:'demo002',lastActivity:'2026-12-28T17:00:00Z',started:[],finished:[]},
  ],
  readerCount:102,
};

beforeEach(()=>{setLanguage('ru');vi.mocked(getAdminAnalytics).mockResolvedValue(report);});
afterEach(()=>{cleanup();vi.resetAllMocks();});

async function open(){
  render(<AdminAnalyticsScreen initData="signed" onBack={()=>{}}/>);
  return screen.findByRole('region',{name:'Статистика по историям'});
}

it('keeps one collapsed first-chapter row per story, expands exact chapters and switches range without false daily rates',async()=>{
  const section=await open();
  expect(within(section).getByText('Глава 1 · уникальные читатели.')).toBeVisible();
  const stories=within(section).getAllByRole('button');
  expect(stories).toHaveLength(5);
  for(const story of stories)expect(story).toHaveAttribute('aria-expanded','false');
  expect(section.querySelectorAll('.lumi-admin__episode')).toHaveLength(0);
  const lastOnline=within(section).getByRole('button',{name:/Последний онлайн/});
  expect(lastOnline).toHaveTextContent('10 начали · 7 дочитали');
  expect(lastOnline).toHaveTextContent('70%');
  expect(screen.getByText('198 ⭐')).toBeVisible();
  fireEvent.click(lastOnline);
  expect(lastOnline).toHaveAttribute('aria-expanded','true');
  const chapters=document.getElementById(lastOnline.getAttribute('aria-controls')!);
  expect(chapters).toBeVisible();
  expect(within(chapters!).getByText('Глава 2').closest('.lumi-admin__episode')).toHaveTextContent('5 → 2');
  expect(within(chapters!).getByText('Сезон 2 · Глава 1').closest('.lumi-admin__episode')).toHaveTextContent('3 → 1');
  fireEvent.click(screen.getByRole('button',{name:'Сегодня'}));
  expect(lastOnline).toHaveAttribute('aria-expanded','true');
  expect(lastOnline).toHaveTextContent('2 начали · 3 дочитали');
  expect(lastOnline).not.toHaveTextContent('70%');
  expect(within(chapters!).getByText('Глава 2').closest('.lumi-admin__episode')).toHaveTextContent('1 → 0');
  // Retention remains a mature all-time cohort, independent of the daily view.
  expect(screen.getByText('75%')).toBeVisible();
  const roses=within(section).getByRole('button',{name:/Дом чёрных роз/});
  fireEvent.click(roses);
  expect(lastOnline).toHaveAttribute('aria-expanded','false');
  expect(chapters).not.toBeVisible();
  expect(roses).toHaveAttribute('aria-expanded','true');
  expect(getAdminAnalytics).toHaveBeenCalledExactlyOnceWith('signed');
});

it('keeps each reader collapsed with a summary and preserves the full story-by-story report on demand',async()=>{
  await open();
  const readers=screen.getByRole('region',{name:'Читатели'});
  const one=within(readers).getByRole('button',{name:/#demo001/});
  const two=within(readers).getByRole('button',{name:/#demo002/});
  expect(one).toHaveTextContent('Историй: 2 · глав завершено: 2');
  expect(one).toHaveAttribute('aria-expanded','false');
  expect(two).toHaveTextContent('Историй: 0 · глав завершено: 0');
  expect(within(readers).queryByText('Последний онлайн')).not.toBeInTheDocument();
  expect(within(readers).getByText('Показаны 100 последних активных читателей.')).toBeVisible();
  fireEvent.click(one);
  const details=document.getElementById(one.getAttribute('aria-controls')!);
  expect(details).toBeVisible();
  expect(within(details!).getByText('Последний онлайн').closest('p')).toHaveTextContent('✓ 2 гл.');
  expect(within(details!).getByText('Дом чёрных роз').closest('p')).toHaveTextContent('Начата');
  expect(within(details!).getByText('Белый шум').closest('p')).toHaveTextContent('—');
  fireEvent.click(two);
  expect(one).toHaveAttribute('aria-expanded','false');
  expect(two).toHaveAttribute('aria-expanded','true');
});

it('keeps new stories reported by the server, no guessed values for missing first chapters',async()=>{
  vi.mocked(getAdminAnalytics).mockResolvedValue({...report,episodes:[...report.episodes,{episodeId:'future-story-s3-e10',started:2,finished:1,todayStarted:0,todayFinished:1}]});
  const section=await open();
  const future=within(section).getByRole('button',{name:/future-story/});
  expect(future).toHaveTextContent('Нет данных о первой главе');
  fireEvent.click(future);
  expect(within(section).getByText('Сезон 3 · Глава 10').closest('.lumi-admin__episode')).toHaveTextContent('2 → 1');
});
