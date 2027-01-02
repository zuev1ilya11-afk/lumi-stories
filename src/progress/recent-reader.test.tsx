import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ProgressDto } from '../api/types';
import { App } from '../App';
import { getStoryRuntime } from '../story/stories';
import { getStoryCatalogEntry } from '../story/catalog';

const { bootstrap, loadProgress, saveProgress, getPaymentStatus } = vi.hoisted(() => ({ bootstrap: vi.fn(), loadProgress: vi.fn(), saveProgress: vi.fn(), getPaymentStatus: vi.fn() }));
vi.mock('../api/client', async () => ({ ...await vi.importActual('../api/client'), bootstrap, loadProgress, saveProgress, getPaymentStatus, sendAnalytics: vi.fn().mockResolvedValue(undefined) }));
const ids = ['last-online','house-of-black-roses','memory-for-two','midnight-pulse'];
function checkpoint(storyId: string, date: string, completed = false): ProgressDto {
  const episode = getStoryRuntime(storyId).firstEpisode;
  const scene = completed ? episode.scenes.find(s => s.kind === 'terminal')! : episode.scenes.find(s => s.id !== episode.startSceneId && s.kind !== 'terminal')!;
  return { storyId, seasonId: 'season-1', episodeId: episode.id, sceneId: scene.id, junhoScore: 0, taeyunScore: 0, truthScore: 0, riskScore: 0, flags: {}, updatedAt: date };
}
const rows = ids.map((id,i)=>checkpoint(id,`2026-12-2${i}T09:00:00Z`));
function connect(progresses?: ProgressDto[], startParam?: string) {
  window.Telegram = { WebApp: { initData: startParam ? 'signed=1&start_param='+startParam : 'signed=1' } };
  bootstrap.mockResolvedValue({ playerId:'p1', telegramUserId:42, season1Owned:false, season1PriceStars:149, progress: progresses?.find(p=>p.storyId==='last-online') ?? null, ...(progresses ? {storyProgress:progresses}: {}) });
  loadProgress.mockImplementation(async (_: string,id: string)=>progresses?.find(p=>p.storyId===id) ?? null);
}
beforeEach(()=>{ vi.clearAllMocks(); getPaymentStatus.mockResolvedValue({season1Owned:false,priceStars:149,episodeRewindPriceStars:49}); });
afterEach(()=>{delete window.Telegram; vi.resetAllMocks();});

it('a fresh reader starts at the original default and does not create progress', async()=>{
  connect([]); render(<App production/>);
  const cta = await screen.findByRole('button',{name:'Начать историю'});
  expect(cta).toHaveTextContent('Последний онлайн');
  fireEvent.click(cta);
  await waitFor(()=>expect(document.querySelector('.lumi-season')).toHaveAttribute('data-story-id','last-online'));
  expect(saveProgress).not.toHaveBeenCalled();
});
it.each(ids)('selects the most recent committed checkpoint for %s and directly opens its saved scene', async(storyId)=>{
  const progress = rows.map(row=>row.storyId===storyId?{...row,updatedAt:'2026-12-31T12:00:00Z'}:row);
  connect(progress);render(<App production/>);
  const cta=await screen.findByRole('button',{name:'Продолжить историю'});
  expect(cta).toHaveTextContent(getStoryCatalogEntry(storyId).title);
  fireEvent.click(cta);
  await waitFor(()=>expect(document.querySelector('[data-scene-id]')).toHaveAttribute('data-scene-id',progress.find(row=>row.storyId===storyId)!.sceneId));
  expect(saveProgress).not.toHaveBeenCalled();
});
it('marks all four saved stories in the catalog regardless of last selected story', async()=>{
  connect(rows);render(<App production/>);
  fireEvent.click(await screen.findByRole('button',{name:'Истории'}));
  expect(document.querySelectorAll('.lumi-story-card[data-reading="true"]')).toHaveLength(4);
  for (const id of ids) {
    const card=document.querySelector<HTMLElement>('.lumi-story-card[data-story-id="'+id+'"]')!;
    expect(within(card).getByText(/Эпизод 1/)).toBeVisible();
  }
  expect(saveProgress).not.toHaveBeenCalled();
});
it('explicit shared story has precedence over the most recent checkpoint', async()=>{
  connect(rows,'story_house-of-black-roses'); render(<App production/>);
  await waitFor(()=>expect(document.querySelector('.lumi-season')).toHaveAttribute('data-story-id','house-of-black-roses'));
  expect(saveProgress).not.toHaveBeenCalled();
});
it('a completed pilot is labelled honestly and opens its season rather than its terminal text', async()=>{
  const completed = checkpoint('midnight-pulse','2026-12-31T12:00:00Z',true);
  connect([...rows.filter(row=>row.storyId!==completed.storyId), completed]);render(<App production/>);
  const cta=await screen.findByRole('button',{name:'Открыть историю'});
  expect(cta).toHaveTextContent(/завершён/);
  fireEvent.click(cta);
  await waitFor(()=>expect(document.querySelector('.lumi-season')).toHaveAttribute('data-story-id','midnight-pulse'));
  expect(saveProgress).not.toHaveBeenCalled();
});
it('legacy bootstrap without aggregate opens normally and preserves old story flow', async()=>{
  connect(undefined);render(<App production/>);
  expect(await screen.findByRole('button',{name:'Начать историю'})).toBeVisible();
  expect(saveProgress).not.toHaveBeenCalled();
});
it('retry after a failed selected progress read reloads the committed checkpoint, never saving a blank story', async()=>{
  connect(rows);
  loadProgress.mockRejectedValueOnce(new Error('offline'));
  render(<App production/>);
  expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить историю.');
  expect(saveProgress).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Повторить'}));
  expect(await screen.findByRole('button',{name:'Продолжить историю'})).toHaveTextContent(getStoryCatalogEntry('midnight-pulse').title);
  expect(saveProgress).not.toHaveBeenCalled();
});
it('does not let invalid or unknown newest rows hijack the recent story', async()=>{
  connect([rows[1], {...rows[2],sceneId:'removed-scene',updatedAt:'2026-12-31T12:00:00Z'},{...rows[3],storyId:'unknown',updatedAt:'2027-01-01T10:00:00Z'}]);
  render(<App production/>);
  expect(await screen.findByRole('button',{name:'Продолжить историю'})).toHaveTextContent(getStoryCatalogEntry('house-of-black-roses').title);
  expect(saveProgress).not.toHaveBeenCalled();
});
it('does not reuse progress from a previous signed identity', async()=>{
  connect(rows);
  const {rerender}=render(<App production/>);
  await screen.findByRole('button',{name:'Продолжить историю'});
  window.Telegram={WebApp:{initData:'signed=second'}};
  bootstrap.mockResolvedValue({playerId:'p2',telegramUserId:43,season1Owned:false,progress:null,storyProgress:[]});
  rerender(<App production/>);
  expect(screen.queryByRole('button',{name:'Продолжить историю'})).not.toBeInTheDocument();
  expect(await screen.findByRole('button',{name:'Начать историю'})).toHaveTextContent('Последний онлайн');
  expect(saveProgress).not.toHaveBeenCalled();
});
it('browsing an unread story does not displace the most recently saved story on Home',async()=>{
  connect([rows[3]]);
  render(<App production/>);
  fireEvent.click(await screen.findByRole('button',{name:'Истории'}));
  fireEvent.click(screen.getByRole('button',{name:'Открыть историю «Последний онлайн»'}));
  await waitFor(()=>expect(document.querySelector('.lumi-season')).toHaveAttribute('data-story-id','last-online'));
  fireEvent.click(screen.getByRole('button',{name:'Назад'}));
  fireEvent.click(await screen.findByRole('button',{name:'Главная'}));
  const cta = await screen.findByRole('button',{name:'Продолжить историю'});
  expect(cta).toHaveTextContent(getStoryCatalogEntry('midnight-pulse').title);
  fireEvent.click(cta);
  await waitFor(()=>expect(document.querySelector('[data-scene-id]')).toHaveAttribute('data-scene-id',rows[3].sceneId));
  expect(saveProgress).not.toHaveBeenCalled();
});
