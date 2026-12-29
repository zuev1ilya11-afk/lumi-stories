import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Episode, StoryState } from '../../story/schema';
import { StoryScreen } from './StoryScreen';
import { StartScreen } from '../shell/StartScreen';
import { CinematicStage } from './CinematicStage';
import { getStoryRuntime } from '../../story/stories';
import { getScenePresentation } from './presentation';

const state: StoryState = {
  junhoScore: 0,
  taeyunScore: 0,
  truthScore: 0,
  riskScore: 0,
  flags: {},
};

it('reveals the Ravenhall mirror writing only after the apparition has disappeared', () => {
  const scenes = getStoryRuntime('house-of-black-roses').episodes[1].scenes;
  const mirror = scenes.find(s => s.id === 'gothic_ep2_mirror')!;
  const end = scenes.find(s => s.id === 'gothic_ep2_end')!;
  const stage = (scene: typeof mirror, index: number) => <CinematicStage scene={scene} beat={scene.beats![index]} presentation={getScenePresentation(scene, scene.beats![index])} beatIndex={index} />;
  const { container, rerender } = render(stage(mirror, 0));
  expect(container.querySelector('.lumi-rose-mirror-fog')).not.toBeInTheDocument();
  rerender(stage(mirror, 1));
  expect(container.querySelector('.lumi-rose-mirror-fog')).toBeInTheDocument();
  expect(container.querySelector('.lumi-rose-mirror-warning')).not.toBeInTheDocument();
  rerender(stage(mirror, 2));
  expect(container.querySelector('.lumi-story__backdrop:last-of-type')).toHaveAttribute('src', '/assets/house-of-black-roses/ep2/mirror-reflection.webp');
  rerender(stage(mirror, 3));
  expect(container.querySelector('.lumi-rose-mirror-warning')).not.toBeInTheDocument();
  rerender(stage(end, 0));
  expect(container.querySelector('.lumi-rose-mirror-warning')).not.toBeInTheDocument();
  rerender(stage(end, 1));
  expect(container.querySelector('.lumi-rose-mirror-warning')).toHaveAttribute('data-revealed', 'true');
});

const episode: Episode = {
  id: 'episode-test',
  title: 'Тестовый эпизод',
  startSceneId: 'dialogue',
  scenes: [
    {
      id: 'dialogue',
      kind: 'dialogue',
      speaker: 'Кан Джунхо',
      text: 'Ты ведь что-то от меня скрываешь?',
      background: 'apartment_hall_night',
      character: 'junho-guarded',
      nextSceneId: 'choice',
    },
    {
      id: 'choice',
      kind: 'dialogue',
      speaker: 'Лера',
      text: 'Что ответить?',
      background: 'apartment_hall_night',
      choices: [
        { id: 'open', text: 'Рассказать правду', nextSceneId: 'dialogue' },
        {
          id: 'locked',
          text: 'Показать улику',
          nextSceneId: 'dialogue',
          conditions: [{ kind: 'flagEquals', flag: 'has_clue', value: true }],
        },
      ],
    },
  ],
};

it('applies the haptics setting to real story impacts and restores them when enabled', () => {
  const previousTelegram = window.Telegram;
  const impactOccurred = vi.fn();
  window.Telegram = { WebApp: { HapticFeedback: { impactOccurred } } };
  sessionStorage.clear();
  const withImpact: Episode = { ...episode, scenes: episode.scenes.map(scene => ({ ...scene, presentation: { haptic: 'light' } })) };
  try {
    const menu = render(<StartScreen onStart={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
    fireEvent.click(screen.getByRole('button', { name: /Тактильная отдача/ }));
    menu.unmount();
    const story = render(<StoryScreen episode={withImpact} sceneId="dialogue" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
    expect(impactOccurred).not.toHaveBeenCalled();
    story.unmount();
    const menuAgain = render(<StartScreen onStart={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
    fireEvent.click(screen.getByRole('button', { name: /Тактильная отдача/ }));
    menuAgain.unmount();
    render(<StoryScreen episode={withImpact} sceneId="dialogue" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
    expect(impactOccurred).toHaveBeenCalledWith('light');
  } finally { window.Telegram = previousTelegram; sessionStorage.clear(); }
});

describe('StoryScreen', () => {
  it('renders dialogue speaker, text and background asset', () => {
    render(
      <StoryScreen episode={episode} sceneId="dialogue" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
    expect(screen.getByText('Кан Джунхо')).toBeInTheDocument();
    expect(screen.getByText('Ты ведь что-то от меня скрываешь?')).toBeInTheDocument();
    expect(screen.getByTestId('story-stage').querySelector('.lumi-story__backdrop')).toHaveAttribute('src', '/assets/last-online/backgrounds/apartment_hall_night.webp');
  });

  it('renders only available choices', () => {
    render(<StoryScreen episode={episode} sceneId="choice" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
    expect(screen.getByRole('button', { name: 'Рассказать правду' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Показать улику' })).not.toBeInTheDocument();
  });

  it('disables choice buttons while async choose is pending and ignores repeated click', async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    const onChoose = vi.fn(() => pending);
    render(<StoryScreen episode={episode} sceneId="choice" state={state} onChoose={onChoose} onAdvance={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
    const button = screen.getByRole('button', { name: 'Рассказать правду' });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
    release();
  });
});

it('continues a completed episode only once while its save is pending', async () => {
  const terminal: Episode = { id: 'last-online-s1-e1', title: 'One', startSceneId: 'end', scenes: [{ id: 'end', kind: 'terminal', text: 'Конец' }] };
  const second: Episode = { ...terminal, id: 'last-online-s1-e2', title: 'Two' };
  let release!: () => void;
  const onNextEpisode = vi.fn(() => new Promise<void>(resolve => { release = resolve; }));
  const onAdvance = vi.fn();
  render(<StoryScreen episode={terminal} nextEpisode={second} sceneId="end" state={state} onChoose={vi.fn()} onAdvance={onAdvance} onNextEpisode={onNextEpisode} season1Owned />);
  expect(screen.queryByRole('button', { name: 'Продолжить — Эпизод 2' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  const next = screen.getByRole('button', { name: 'Продолжить — Эпизод 2' });
  fireEvent.click(next);
  fireEvent.click(next);
  expect(next).toBeDisabled();
  expect(onNextEpisode).toHaveBeenCalledTimes(1);
  expect(onAdvance).not.toHaveBeenCalled();
  await act(async () => release());
});

it('shows the Stars paywall instead of entering episode 2 for an unpaid player', () => {
  const terminal: Episode = { id: 'last-online-s1-e1', title: 'One', startSceneId: 'end', scenes: [{ id: 'end', kind: 'terminal', text: 'Конец' }] };
  const second: Episode = { ...terminal, id: 'last-online-s1-e2', title: 'Two' };
  render(<StoryScreen episode={terminal} nextEpisode={second} sceneId="end" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} onNextEpisode={vi.fn()} season1PriceStars={149} />);
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  expect(screen.getByRole('button', { name: 'Купить за 149 ⭐' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Продолжить — Эпизод 2' })).not.toBeInTheDocument();
});

it('finishes episode 2 with development notice and a return to season', () => {
  const terminal: Episode = { id: 'last-online-s1-e2', title: 'Two', startSceneId: 'ep2_end', scenes: [{ id: 'ep2_end', kind: 'terminal', text: 'Конец' }] };
  const onMenu = vi.fn();
  render(<StoryScreen episode={terminal} sceneId="ep2_end" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} onMenu={onMenu} />);
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  expect(screen.getByText('Эпизод 2 завершён')).toBeVisible();
  expect(screen.getByText('Эпизод 3 в разработке')).toBeVisible();
  expect(screen.queryByText('149 ₽')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'К сезону' }));
  expect(onMenu).toHaveBeenCalledTimes(1);
});

it('labels episode 2 chat without the episode 1 night time or photograph name', () => {
  const chatEpisode: Episode = { id: 'last-online-s1-e2', title: 'Two', startSceneId: 'ep2_chat', scenes: [{ id: 'ep2_chat', kind: 'message', text: 'Посмотри.', attachment: 'assets/last-online/episode-2/cg/cafe-photo.webp', nextSceneId: 'end' }] };
  render(<StoryScreen episode={chatEpisode} sceneId="ep2_chat" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
  expect(screen.getByText('Сегодня')).toBeVisible();
  expect(screen.queryByText('Сегодня · 23:46')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Показать сообщения' }));
  expect(screen.getByRole('button', { name: 'Открыть cafe-photo.webp' })).toBeVisible();
});

it('preserves the original episode 1 attachment filename for its current artwork', () => {
  const chatEpisode: Episode = { id: 'last-online-s1-e1', title: 'One', startSceneId: 'ep1_photo', scenes: [{ id: 'ep1_photo', kind: 'message', text: 'Посмотри.', attachment: 'assets/last-online/v2/cg/old-photo.webp', nextSceneId: 'end' }] };
  render(<StoryScreen episode={chatEpisode} sceneId="ep1_photo" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Показать сообщения' }));
  expect(screen.getByRole('button', { name: 'Открыть IMG_0317_old.jpg' })).toBeVisible();
});


it('renders message scenes as a dedicated full-screen chat stage', () => {
  const chatEpisode: Episode = {
    id: 'chat-episode',
    title: 'Chat',
    startSceneId: 'ep1_soa_first_message',
    scenes: [{
      id: 'ep1_soa_first_message',
      kind: 'message',
      text: 'Ты живёшь напротив него?',
      nextSceneId: 'end',
    }, {
      id: 'end',
      kind: 'terminal',
      text: 'end',
    }],
  };

  const { container } = render(
    <StoryScreen
      episode={chatEpisode}
      sceneId="ep1_soa_first_message"
      state={state}
      onChoose={vi.fn()}
      onAdvance={vi.fn()}
    />,
  );

  expect(container.querySelector('.lumi-chat-stage')).toBeInTheDocument();
  expect(container.querySelector('.lumi-story')).not.toBeInTheDocument();
});

it('marks key scenes as cinematic and exposes motion variant', () => {
  const cinematicEpisode: Episode = {
    id: 'cinematic',
    title: 'Cinematic',
    startSceneId: 'ep1_noise_hall',
    scenes: [{
      id: 'ep1_noise_hall',
      kind: 'narrative',
      text: 'Джунхо увидел подвеску и остановился.',
      presentation: { mode: 'cinematic', motion: 'tension' },
      background: 'apartment_hall_night',
      character: 'junho-guarded',
      nextSceneId: 'end',
    }, {
      id: 'end',
      kind: 'terminal',
      text: 'end',
    }],
  };

  render(
    <StoryScreen
      episode={cinematicEpisode}
      sceneId="ep1_noise_hall"
      state={state}
      onChoose={vi.fn()}
      onAdvance={vi.fn()}
    />,
  );

  const stage = screen.getByTestId('story-stage');
  expect(stage).toHaveAttribute('data-presentation', 'cinematic');
  expect(stage).toHaveAttribute('data-motion', 'tension');
  expect(stage.querySelector('.lumi-story__backdrop')).toBeInTheDocument();
});


it('shows the completed season state after Episode 5', () => {
  const terminal: Episode = {
    id: 'last-online-s1-e5',
    title: 'Последний онлайн',
    startSceneId: 'ep5_end_self',
    scenes: [{ id: 'ep5_end_self', kind: 'terminal', text: 'Конец сезона' }],
  };
  render(<StoryScreen episode={terminal} sceneId="ep5_end_self" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} onMenu={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  expect(screen.getByText('Эпизод 5 завершён')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Сезон 1 завершён' })).toBeVisible();
  expect(screen.getByText(/Финал сезона сохранён/)).toBeVisible();
  expect(screen.queryByText('Эпизод 6 в разработке')).not.toBeInTheDocument();
});

it('labels the transition from episode 4 to the finale as the final chapter, not the beginning', () => {
  const fourth: Episode = { id: 'last-online-s1-e4', title: 'Ночь исчезновения', startSceneId: 'end', scenes: [{ id: 'end', kind: 'terminal', text: 'Конец' }] };
  const fifth: Episode = { ...fourth, id: 'last-online-s1-e5', title: 'Последний онлайн' };
  render(<StoryScreen episode={fourth} nextEpisode={fifth} sceneId="end" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} onNextEpisode={vi.fn()} season1Owned />);
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }));
  expect(screen.getByRole('heading', { name: 'Впереди финальная глава' })).toBeVisible();
  expect(screen.getByRole('button', {name:'Продолжить — Эпизод 5'})).toBeVisible();
});

it('uses an authored three-person testimony CG for Han, Lera and Mina, without overlaid sprites', () => {
  const scene=getStoryRuntime('last-online').episodes[4].scenes.find(s=>s.id==='ep5_sender_reveal')!;
  const b=scene.beats![0], presentation=getScenePresentation(scene,b);
  expect(presentation.cg).toContain('e5-archive-han');
  const {container}=render(<CinematicStage scene={scene} beat={b} presentation={presentation} />);
  expect(container.querySelector('.lumi-stage-layers')).toHaveAttribute('data-cg','true');
  expect(container.querySelectorAll('.lumi-actor')).toHaveLength(0);
});
it('retains the three-person layered renderer fallback when a scene actually needs separate actors', () => {
  const scene=getStoryRuntime('last-online').episodes[4].scenes.find(s=>s.id==='ep5_sender_reveal')!;
  const b=scene.beats![0];
  const presentation=getScenePresentation(scene, {...b,presentation:{cg:'none'}});
  const {container}=render(<CinematicStage scene={scene} beat={b} presentation={presentation} />);
  expect(container.querySelector('.lumi-stage-layers')).toHaveAttribute('data-three-person-frame','true');
  expect(container.querySelectorAll('.lumi-actor')).toHaveLength(3);
});

it.each(['memory-for-two','midnight-pulse'])('owner access to published E2 for %s does not show a season paywall',async storyId=>{
  const terminal: Episode = {id:storyId+'-s1-e1',title:'One',startSceneId:'end',scenes:[{id:'end',kind:'terminal',text:'Конец'}]};
  const next = getStoryRuntime(storyId).episodes[1];
  const advance=vi.fn(async()=>{});
  render(<StoryScreen storyId={storyId} episode={terminal} nextEpisode={next} sceneId="end" state={state} onChoose={vi.fn()} onAdvance={vi.fn()} onNextEpisode={advance} season1Owned={true} season1PriceStars={0}/>);
  fireEvent.click(screen.getByRole('button',{name:'Продолжить'}));fireEvent.click(screen.getByRole('button',{name:'Продолжить'}));
  expect(screen.queryByRole('button',{name:/Купить за/})).not.toBeInTheDocument();
  await act(async()=>fireEvent.click(screen.getByRole('button',{name:'Продолжить — Эпизод 2'})));
  expect(advance).toHaveBeenCalledOnce();
});
it('does not advertise season-one chapter two as the next chapter of season two',()=>{
  const terminal:Episode={id:'last-online-s2-e1',title:'Премьера',startSceneId:'end',scenes:[{id:'end',kind:'terminal',text:'Конец'}]};
  render(<StoryScreen storyId="last-online" seasonId="season-2" episode={terminal} sceneId="end" state={state} onChoose={vi.fn()} onAdvance={vi.fn()}/>);
  fireEvent.click(screen.getByRole('button',{name:'Продолжить'}));fireEvent.click(screen.getByRole('button',{name:'Продолжить'}));
  expect(screen.getByText('Эпизод 2 в разработке')).toBeVisible();
  expect(screen.queryByText('Тот, кого все знают')).not.toBeInTheDocument();
});

it.each(['memory-for-two','midnight-pulse'])('paid pilot %s requires payment after E1, unassigned price closes continuation',async storyId=>{
 const terminal:Episode={id:storyId+'-s1-e1',title:'One',startSceneId:'end',scenes:[{id:'end',kind:'terminal',text:'Конец'}]};
 const next=getStoryRuntime(storyId).episodes[1];const advance=vi.fn(async()=>{});
 const props={storyId,episode:terminal,nextEpisode:next,sceneId:"end",state,onChoose:vi.fn(),onAdvance:vi.fn(),onNextEpisode:advance};
 const {rerender}=render(<StoryScreen {...props} season1Owned={false} season1PriceStars={0} seasonSaleAvailable={false}/>);
 fireEvent.click(screen.getByRole('button',{name:'Продолжить'}));fireEvent.click(screen.getByRole('button',{name:'Продолжить'}));
 expect(screen.queryByRole('button',{name:/Купить за/})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Продолжить — Эпизод 2'})).not.toBeInTheDocument();
 expect(advance).not.toHaveBeenCalled();
 rerender(<StoryScreen {...props} season1Owned={false} season1PriceStars={149} seasonSaleAvailable={true}/>);
 expect(screen.getByRole('button',{name:'Купить за 149 ⭐'})).toBeVisible();
});
