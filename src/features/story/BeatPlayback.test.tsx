import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { StoryScreen } from './StoryScreen';
import { parseEpisode, type Episode } from '../../story/schema';

const state = { junhoScore: 0, taeyunScore: 0, truthScore: 0, riskScore: 0, flags: {} };
const raw = {
  id: 'another-story', title: 'Another story', startSceneId: 'a', scenes: [{
    id: 'a', kind: 'narrative', text: 'First line. Second line.',
    presentation: { mode: 'cinematic', camera: 'wide', motion: 'slow-zoom', transition: 'crossfade', characters: [] },
    beats: [{ text: 'First line.' }, { text: 'Second line.', speaker: 'Mina',
      presentation: { camera: 'close', motion: 'push-in', characters: [{ id: 'mina', src: 'art/mina.webp', emotion: 'surprised', pose: 'recoil', position: 'left', framing: 'medium', depth: 'foreground' }] } }],
    nextSceneId: 'b',
  }, { id: 'b', kind: 'terminal', text: 'End' }],
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
function play(episode = raw as unknown as Episode, onAdvance = vi.fn()) {
  return { onAdvance, ...render(<StoryScreen episode={episode} sceneId="a" state={state} onChoose={vi.fn()} onAdvance={onAdvance} />) };
}
function tap() { fireEvent.click(screen.getByRole('button', { name: 'Продолжить' })); }

it('first tap completes typewriter, next tap advances only the local beat, final tap saves', () => {
  const { onAdvance } = play();
  expect(screen.queryByText('First line.')).not.toBeInTheDocument();
  tap();
  expect(screen.getByText('First line.')).toBeVisible();
  expect(onAdvance).not.toHaveBeenCalled();
  tap();
  expect(screen.queryByText('First line.')).not.toBeInTheDocument();
  tap();
  expect(screen.getByText('Second line.')).toBeVisible();
  expect(onAdvance).not.toHaveBeenCalled();
  tap();
  expect(onAdvance).toHaveBeenCalledTimes(1);
});

it('choices appear only after the last beat finishes', () => {
  const e = structuredClone(raw) as unknown as Episode;
  e.scenes[0].choices = [{ id: 'yes', text: 'Yes', nextSceneId: 'b' }];
  play(e);
  expect(screen.queryByRole('button', { name: 'Yes' })).not.toBeInTheDocument();
  tap(); tap();
  expect(screen.queryByRole('button', { name: 'Yes' })).not.toBeInTheDocument();
  tap();
  expect(screen.getByRole('button', { name: 'Yes' })).toBeVisible();
});

it('uses metadata for any episode and updates camera and character at beat boundary', () => {
  play();
  expect(screen.getByTestId('story-stage')).toHaveAttribute('data-camera', 'wide');
  expect(screen.queryByTestId('stage-character')).not.toBeInTheDocument();
  tap(); tap();
  expect(screen.getByTestId('story-stage')).toHaveAttribute('data-camera', 'close');
  expect(screen.getByTestId('stage-character')).toHaveAttribute('data-emotion', 'surprised');
  expect(screen.getByTestId('stage-character')).toHaveAttribute('data-position', 'left');
});

it('ignores a browser double-click second event instead of skipping the completed line', () => {
  play(); tap();
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }), { detail: 2 });
  expect(screen.getByText('First line.')).toBeVisible();
});

it('locks advance synchronously while saving and preserves the final beat', async () => {
  let release!: () => void;
  const onAdvance = vi.fn(() => new Promise<void>(resolve => { release = resolve; }));
  play(raw as unknown as Episode, onAdvance);
  tap(); tap(); tap(); tap(); tap();
  expect(onAdvance).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Second line.')).toBeVisible();
  await act(async () => release());
});

it('resets local beats when the saved scene changes and handles terminal without hook-order errors', () => {
  const view = play(); tap(); tap(); tap();
  view.rerender(<StoryScreen episode={raw as unknown as Episode} sceneId="b" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
  view.rerender(<StoryScreen episode={raw as unknown as Episode} sceneId="a" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
  tap();
  expect(screen.getByText('First line.')).toBeVisible();
});

it('shows text immediately with reduced motion while preserving beat progression', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const { onAdvance } = play();
  expect(screen.getByText('First line.')).toBeVisible();
  tap();
  expect(screen.getByText('Second line.')).toBeVisible();
  expect(onAdvance).not.toHaveBeenCalled();
});

it('parses beat overrides and rejects malformed presentation rather than silently dropping it', () => {
  const parsed = parseEpisode(raw) as unknown as typeof raw;
  expect(parsed.scenes[0].beats?.[1].presentation?.camera).toBe('close');
  expect(() => parseEpisode({ ...raw, scenes: [{ ...raw.scenes[0], beats: [] }] })).toThrow();
  expect(() => parseEpisode({ ...raw, scenes: [{ ...raw.scenes[0], presentation: { camera: 'wrong' } }] })).toThrow();
});

it('plays terminal beats before the offer without advancing or saving another logical scene', () => {
  const onAdvance = vi.fn();
  render(<StoryScreen episode={raw as unknown as Episode} sceneId="b" state={state} onChoose={vi.fn()} onAdvance={onAdvance} nextEpisode={{ ...raw, id: 'last-online-s1-e2' } as unknown as Episode} onNextEpisode={vi.fn()} season1Owned />);
  expect(screen.queryByText('История только начинается')).not.toBeInTheDocument();
  tap();
  expect(screen.getByText('End')).toBeVisible();
  tap();
  expect(screen.getByText('История только начинается')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Продолжить — Эпизод 2' })).toBeVisible();
  expect(onAdvance).not.toHaveBeenCalled();
});

it('retires the previous transparent pose after crossfade even with reduced motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const e = structuredClone(raw) as unknown as Episode;
  const actor = e.scenes[0].beats![1].presentation!.characters![0];
  e.scenes[0].presentation!.characters = [{ ...actor, src: 'art/old.webp' }];
  play(e);
  fireEvent.load(document.querySelector('img[src="/art/old.webp"]')!);
  act(() => vi.advanceTimersByTime(400));
  tap();
  fireEvent.load(document.querySelector('img[src="/art/mina.webp"]')!);
  act(() => vi.advanceTimersByTime(400));
  expect(document.querySelector('img[src="/art/old.webp"]')).not.toBeInTheDocument();
});

it('optional auto reading advances a completed beat without saving and advances the logical scene once', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const {onAdvance}=play();
  const auto=screen.getByRole('button',{name:'Автопродолжение'});
  expect(auto).toHaveAttribute('aria-pressed','false');
  act(()=>vi.advanceTimersByTime(6000));expect(onAdvance).not.toHaveBeenCalled();
  fireEvent.click(auto);
  await act(async()=>{vi.advanceTimersByTime(2000)});
  expect(screen.getByText('Second line.')).toBeVisible();expect(onAdvance).not.toHaveBeenCalled();
  await act(async()=>{vi.advanceTimersByTime(2000)});
  expect(onAdvance).toHaveBeenCalledTimes(1);
});

it('auto reading stops at choices and never chooses for the player', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const e=structuredClone(raw) as unknown as Episode;e.scenes[0].choices=[{id:'yes',text:'Yes',nextSceneId:'b'}];
  const onChoose=vi.fn(),onAdvance=vi.fn();render(<StoryScreen episode={e} sceneId="a" state={state} onChoose={onChoose} onAdvance={onAdvance}/>);
  fireEvent.click(screen.getByRole('button',{name:'Автопродолжение'}));
  await act(async()=>{vi.advanceTimersByTime(2000)});expect(screen.getByRole('button',{name:'Yes'})).toBeVisible();
  await act(async()=>{vi.advanceTimersByTime(20000)});expect(onChoose).not.toHaveBeenCalled();expect(onAdvance).not.toHaveBeenCalled();
});

it('auto reading pauses when the tab is hidden and when the reader turns it off', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const hidden=vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  try {const {onAdvance}=play();const auto=screen.getByRole('button',{name:'Автопродолжение'});fireEvent.click(auto);
    hidden.mockReturnValue('hidden');act(()=>document.dispatchEvent(new Event('visibilitychange')));
    await act(async()=>{vi.advanceTimersByTime(20000)});expect(screen.getByText('First line.')).toBeVisible();
    hidden.mockReturnValue('visible');act(()=>document.dispatchEvent(new Event('visibilitychange')));
    fireEvent.click(auto);await act(async()=>{vi.advanceTimersByTime(20000)});expect(onAdvance).not.toHaveBeenCalled();expect(screen.getByText('First line.')).toBeVisible();
  }finally{hidden.mockRestore()}
});

it('auto reading never enters a terminal offer automatically', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const onAdvance=vi.fn();render(<StoryScreen episode={raw as unknown as Episode} sceneId="b" state={state} onChoose={vi.fn()} onAdvance={onAdvance}/>);
  expect(screen.queryByRole('button',{name:'Автопродолжение'})).not.toBeInTheDocument();
  await act(async()=>{vi.advanceTimersByTime(20000)});expect(onAdvance).not.toHaveBeenCalled();expect(screen.getByText('End')).toBeVisible();
});

it('first-story reading honours disabling animations without changing scene or choice state',()=>{
  sessionStorage.setItem('lumi:interface:motion','off');
  try{play();expect(screen.getByTestId('story-stage')).toHaveAttribute('data-calm','true');expect(screen.getByText('First line.')).toBeVisible();}finally{sessionStorage.removeItem('lumi:interface:motion')}
});

it('shows the specific ending title only after the terminal words have been read',()=>{
 vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
 const e:Episode={id:'last-online-s1-e5',title:'Последний онлайн',startSceneId:'ep5_end_self',scenes:[{id:'ep5_end_self',kind:'terminal',text:'Конец'}]};
 render(<StoryScreen episode={e} sceneId="ep5_end_self" state={state} onChoose={vi.fn()} onAdvance={vi.fn()}/>);
 expect(screen.queryByText('Твой финал: Своя история')).not.toBeInTheDocument();tap();
 expect(screen.getByText('Твой финал: Своя история')).toBeVisible();expect(screen.getByRole('heading',{name:'Сезон 1 завершён'})).toBeVisible();
});

it('Ravenhall optional automatic reading stops before the choice', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const e=structuredClone(raw) as unknown as Episode;e.scenes[0].choices=[{id:'yes',text:'Yes',nextSceneId:'b'}];
  const onChoose=vi.fn(),onAdvance=vi.fn();
  render(<StoryScreen storyId="house-of-black-roses" episode={e} sceneId="a" state={state} onChoose={onChoose} onAdvance={onAdvance}/>);
  const auto=screen.getByRole('button',{name:'Автопродолжение'});
  expect(auto).toHaveAttribute('aria-pressed','false');
  fireEvent.click(auto);
  await act(async()=>{vi.advanceTimersByTime(2000)});
  expect(screen.getByRole('button',{name:'Yes'})).toBeVisible();
  await act(async()=>{vi.advanceTimersByTime(20000)});
  expect(onChoose).not.toHaveBeenCalled();expect(onAdvance).not.toHaveBeenCalled();
});

it('Ravenhall respects manually disabled animations without modifying progress',()=>{
  sessionStorage.setItem('lumi:interface:motion','off');
  try{
    render(<StoryScreen storyId="house-of-black-roses" episode={raw as unknown as Episode} sceneId="a" state={state} onChoose={vi.fn()} onAdvance={vi.fn()}/>);
    expect(screen.getByTestId('story-stage')).toHaveAttribute('data-calm','true');
    expect(screen.getByText('First line.')).toBeVisible();
  }finally{sessionStorage.removeItem('lumi:interface:motion')}
});
