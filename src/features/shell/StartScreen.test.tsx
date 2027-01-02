import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { StartScreen } from './StartScreen';
import { STORY_CATALOG } from '../../story/catalog';

beforeEach(() => sessionStorage.clear());

it('keeps interface settings after leaving and reopening the menu', () => {
  const first = render(<StartScreen onStart={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
  fireEvent.click(screen.getByRole('button', { name: /Анимации интерфейса/ }));
  fireEvent.click(screen.getByRole('button', { name: /Тактильная отдача/ }));
  first.unmount();
  render(<StartScreen onStart={vi.fn()} />);
  expect(screen.getByRole('main')).toHaveClass('is-calm');
  fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
  expect(screen.getByRole('button', { name: /Анимации интерфейса/ })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('button', { name: /Тактильная отдача/ })).toHaveAttribute('aria-pressed', 'false');
});

it.each([true, false])('keeps settings when session writes fail (reads also blocked: %s)', (blockReads) => {
  const read = blockReads ? vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); }) : undefined;
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  try {
    const first = render(<StartScreen onStart={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
    fireEvent.click(screen.getByRole('button', { name: /Анимации интерфейса/ }));
    fireEvent.click(screen.getByRole('button', { name: /Тактильная отдача/ }));
    first.unmount();
    render(<StartScreen onStart={vi.fn()} />);
    expect(screen.getByRole('main')).toHaveClass('is-calm');
    fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
    expect(screen.getByRole('button', { name: /Тактильная отдача/ })).toHaveAttribute('aria-pressed', 'false');
  } finally {
    read?.mockRestore(); write.mockRestore();
    for (const name of [/Анимации интерфейса/, /Тактильная отдача/]) {
      const button = screen.queryByRole('button', { name });
      if (button?.getAttribute('aria-pressed') === 'false') fireEvent.click(button);
    }
  }
});

it('returns from each tab to the home CTA without starting a story', () => {
  const onStart = vi.fn();
  render(<StartScreen onStart={onStart} />);
  for (const name of ['Истории', 'Профиль', 'Настройки']) {
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('button', { name })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'На главный экран' }));
    expect(screen.getByRole('button', { name: 'Начать историю' })).toBeVisible();
  }
  expect(onStart).not.toHaveBeenCalled();
});

it('passes the selected story identity and blocks unavailable stories', () => {
  sessionStorage.setItem('lumi:interface:motion', 'off');
  const onOpenStory = vi.fn();
  const onStart = vi.fn();
  const roses = STORY_CATALOG[1];
  const { rerender } = render(<StartScreen onStart={onStart} onOpenStory={onOpenStory} />);
  fireEvent.click(screen.getByRole('button', { name: 'Истории' }));
  fireEvent.click(screen.getByRole('button', { name: 'Открыть историю «Последний онлайн»' }));
  fireEvent.click(screen.getByRole('button', { name: 'Открыть историю «Дом чёрных роз»' }));
  expect(onOpenStory.mock.calls).toEqual([['last-online'], ['house-of-black-roses']]);
  try {
    roses.available = false;
    rerender(<StartScreen onStart={onStart} onOpenStory={onOpenStory} />);
    const coming = screen.getByRole('button', { name: 'История «Дом чёрных роз» скоро' });
    expect(coming).toBeDisabled();
    fireEvent.click(coming);
    expect(onOpenStory).toHaveBeenCalledTimes(2);
    expect(onStart).not.toHaveBeenCalled();
  } finally { roses.available = true; }
});

it('starts or continues from home and profile using the supplied progress', () => {
  const onStart = vi.fn();
  const { rerender } = render(<StartScreen onStart={onStart} />);
  fireEvent.click(screen.getByRole('button', { name: 'Начать историю' }));
  rerender(<StartScreen onStart={onStart} hasProgress currentStoryId="house-of-black-roses" currentEpisodeId="house-of-black-roses-s1-e1" season1PriceStars={0} />);
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить историю' }));
  fireEvent.click(screen.getByRole('button', { name: 'Профиль' }));
  expect(screen.getByText('Дом чёрных роз')).toBeVisible();
  expect(screen.getByText('Эпизод 1 · в процессе')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить историю' }));
  expect(onStart).toHaveBeenCalledTimes(3);
});

it('describes the free first season without claiming a purchase', () => {
  render(<StartScreen onStart={vi.fn()} season1Owned season1PriceStars={0} />);
  fireEvent.click(screen.getByRole('button', { name: 'Профиль' }));
  expect(screen.getByText('Эпизоды 1–5 бесплатно')).toBeVisible();
  expect(screen.queryByText('Покупка подтверждена')).not.toBeInTheDocument();
});

it('opens the story catalog, profile and settings from the bottom navigation', () => {
  const onStart = vi.fn();
  render(<StartScreen onStart={onStart} userDisplayName="Илья" hasProgress currentEpisodeId="last-online-s1-e2" season1PriceStars={149} />);

  expect(screen.getByRole('button', { name: 'Продолжить историю' })).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Истории' }));
  expect(screen.getByRole('region', { name: 'Истории' })).toBeVisible();
  expect(screen.getByText('Последний онлайн')).toBeVisible();
  const currentStory = screen.getByRole('button', { name: 'Открыть историю «Последний онлайн»' });
  expect(currentStory).toBeVisible();
  vi.useFakeTimers();
  try { fireEvent.click(currentStory); act(() => vi.advanceTimersByTime(600)); } finally { vi.useRealTimers(); }
  expect(onStart).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Профиль' }));
  expect(screen.getByRole('region', { name: 'Профиль' })).toBeVisible();
  expect(screen.getByText('Илья')).toBeVisible();
  expect(screen.getByText(/Эпизод 2/)).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
  expect(screen.getByRole('region', { name: 'Настройки' })).toBeVisible();
  const motion = screen.getByRole('button', { name: /Анимации интерфейса/ });
  expect(motion).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(motion);
  expect(motion).toHaveAttribute('aria-pressed', 'false');

  fireEvent.click(screen.getByRole('button', { name: 'Истории' }));
  expect(screen.getByRole('region', { name: 'Истории' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Открыть историю «Последний онлайн»' })).toBeVisible();
});

it('shows published episode counts, genres and only the active story progress in the library', () => {
  render(<StartScreen onStart={vi.fn()} onOpenStory={vi.fn()} hasProgress currentStoryId="house-of-black-roses" currentEpisodeId="house-of-black-roses-s1-e3" />);
  fireEvent.click(screen.getByRole('button', { name: 'Истории' }));
  const library = screen.getByRole('region', { name: 'Истории' });
  expect(library).toHaveTextContent('5 историй · 25 эпизодов');
  const whiteNoise = screen.getByRole('button', { name: 'Открыть историю «Белый шум»' });
  expect(whiteNoise.closest('.lumi-bookshelf')).toHaveTextContent('18+');
  expect(whiteNoise).toHaveTextContent('2 эпизода');
  const current = screen.getByRole('button', { name: 'Открыть историю «Дом чёрных роз»' });
  expect(current.closest('.lumi-bookshelf')).toHaveTextContent('Готическая мистика');
  expect(current.closest('.lumi-bookshelf')).toHaveTextContent('18+');
  expect(library.querySelectorAll('.lumi-content-rating')).toHaveLength(2);
  expect(current).toHaveTextContent('Эпизод 3');
  expect(current).toHaveTextContent('Продолжить');
  expect(current.closest('.lumi-bookshelf')).toHaveTextContent('10 эпизодов');
  expect(current).toHaveTextContent('5 эпизодов');
  expect(current).toHaveAttribute('data-reading','true');
  const pilot = screen.getByRole('button', {name:'Открыть историю «Память на двоих»'});
  expect(pilot).toHaveTextContent('3 эпизода');
  expect(pilot).toHaveTextContent('Сезон 1');
  expect(pilot).not.toHaveTextContent('5 эпизодов');
  expect(pilot).not.toHaveTextContent('Продолжить');
  expect(library.querySelectorAll('img')).toHaveLength(5);
  expect(library.querySelectorAll('.lumi-bookshelf')).toHaveLength(5);
  expect(library.querySelectorAll('[data-season-two="0"]')).toHaveLength(3);
});

it('does not describe a completed pilot as an unfinished episode in the profile', () => {
  render(<StartScreen onStart={vi.fn()} hasProgress currentStoryId="memory-for-two" currentEpisodeId="memory-for-two-s1-e1" currentEpisodeCompleted season1PriceStars={0} />);
  fireEvent.click(screen.getByRole('button', { name: 'Профиль' }));
  expect(screen.getByText('Эпизод 1 · завершён')).toBeVisible();
  expect(screen.queryByText('Эпизод 1 · в процессе')).not.toBeInTheDocument();
});

it.each([['🥷','🥷'], ['👩🏽‍💻','👩🏽‍💻'], ['🇰🇷','🇰🇷'], ['  Илья','И'], ['e\u0301','E\u0301'], ['  ','L']])(
  'renders a complete profile avatar for %s', (name, initial) => {
    const {container} = render(<StartScreen onStart={vi.fn()} userDisplayName={name} />);
    fireEvent.click(screen.getByRole('button', { name: 'Профиль' }));
    expect(container.querySelector('.lumi-profile__avatar')?.textContent).toBe(initial);
  },
);

it('mounts the paired sky and water decoration only when home animations are enabled', () => {
  render(<StartScreen onStart={vi.fn()} />);
  const atmosphere = () => document.querySelector('.lumi-start__water-atmosphere');
  expect(atmosphere()).toHaveAttribute('aria-hidden', 'true');
  expect(atmosphere()?.querySelector('.lumi-start__meteor')).not.toBeNull();
  expect(atmosphere()?.querySelector('.lumi-start__meteor-reflection')).not.toBeNull();
  const water = () => document.querySelector('.lumi-start__water-surface');
  expect(water()).toHaveAttribute('aria-hidden', 'true');
  expect(atmosphere()?.querySelectorAll('.lumi-start__bank-fog')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Настройки' }));
  expect(atmosphere()).toBeNull();
  expect(water()).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: /Анимации интерфейса/}));
  fireEvent.click(screen.getByRole('button', {name: 'На главный экран'}));
  expect(atmosphere()).toBeNull();
  expect(water()).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: 'Настройки'}));
  fireEvent.click(screen.getByRole('button', {name: /Анимации интерфейса/}));
  fireEvent.click(screen.getByRole('button', {name: 'На главный экран'}));
  expect(atmosphere()).not.toBeNull();
});

it('performs one short book-opening animation, cancels navigation on tab change, and never opens planned books', () => {
  const onOpenStory = vi.fn();
  vi.useFakeTimers();
  try {
    const {container} = render(<StartScreen initialTab="stories" onStart={vi.fn()} onOpenStory={onOpenStory} />);
    const first = screen.getByRole('button', {name:'Открыть историю «Последний онлайн»'});
    const second = screen.getByRole('button', {name:'Открыть историю «Дом чёрных роз»'});
    expect(screen.queryByRole('button',{name:'Память на двоих · Сезон 2'})).toBeNull();
    expect(container.querySelector('[data-shelf-id=memory-for-two]')).toHaveAttribute('data-season-two','0');
    expect(onOpenStory).not.toHaveBeenCalled();
    fireEvent.click(first);
    expect(container.querySelector('.lumi-book-opening')).not.toBeNull();
    fireEvent.click(second);
    act(()=>vi.advanceTimersByTime(580));
    expect(onOpenStory.mock.calls).toEqual([['last-online']]);
    expect(container.querySelector('.lumi-book-opening')).toBeNull();
    fireEvent.click(second);
    fireEvent.click(screen.getByRole('button',{name:'Настройки'}));
    act(()=>vi.advanceTimersByTime(600));
    expect(onOpenStory).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button',{name:'Истории'}));
    fireEvent.click(screen.getByRole('button',{name:'Открыть историю «Дом чёрных роз»'}));
    act(()=>vi.advanceTimersByTime(580));
    expect(onOpenStory.mock.calls).toEqual([['last-online'],['house-of-black-roses']]);
  } finally {vi.useRealTimers();}
});

it('counts White Noise chapter three only after the explicit release capability',()=>{render(<StartScreen onStart={vi.fn()} whiteNoiseE3Available />);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('region',{name:'Истории'})).toHaveTextContent('5 историй · 26 эпизодов');expect(screen.getByRole('button',{name:'Открыть историю «Белый шум»'})).toHaveTextContent('3 эпизода');});

it('counts Last Online S2 chapter three only after the explicit E3 release capability',()=>{render(<StartScreen onStart={vi.fn()} lastOnlineS2E3Available />);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('region',{name:'Истории'})).toHaveTextContent('5 историй · 26 эпизодов');expect(document.querySelector('[data-shelf-id=last-online]')).toHaveAttribute('data-season-two','3');});

it('counts both independently released chapters without losing the previously published Roses finale',()=>{render(<StartScreen onStart={vi.fn()} lastOnlineS2E3Available whiteNoiseE3Available />);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('region',{name:'Истории'})).toHaveTextContent('5 историй · 27 эпизодов');expect(document.querySelector('[data-shelf-id=last-online]')).toHaveAttribute('data-season-two','3');expect(document.querySelector('[data-shelf-id=house-of-black-roses]')).toHaveAttribute('data-season-two','5');});

it('counts Pulse E4 only with its signed release capability without changing earlier stories',()=>{render(<StartScreen onStart={vi.fn()} lastOnlineS2E3Available whiteNoiseE3Available whiteNoiseE4Available pulseE4Available />);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('region',{name:'Истории'})).toHaveTextContent('5 историй · 29 эпизодов');expect(screen.getByRole('button',{name:'Открыть историю «Пульс полуночи»'})).toHaveTextContent('4 эпизода');});
it('counts LO fourth only with both explicit S2E3 and S2E4 server capabilities',()=>{const {rerender}=render(<StartScreen onStart={vi.fn()} lastOnlineS2E3Available />);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(document.querySelector('[data-shelf-id=last-online]')).toHaveAttribute('data-season-two','3');rerender(<StartScreen onStart={vi.fn()} lastOnlineS2E3Available lastOnlineS2E4Available/>);expect(document.querySelector('[data-shelf-id=last-online]')).toHaveAttribute('data-season-two','4');rerender(<StartScreen onStart={vi.fn()} lastOnlineS2E4Available/>);expect(document.querySelector('[data-shelf-id=last-online]')).toHaveAttribute('data-season-two','2');});
it('counts both Pulse E4 and LO S2 E4 with all signed gates without changing earlier chapters',()=>{render(<StartScreen onStart={vi.fn()} lastOnlineS2E3Available lastOnlineS2E4Available whiteNoiseE3Available whiteNoiseE4Available pulseE4Available/>);fireEvent.click(screen.getByRole('button',{name:'Истории'}));expect(screen.getByRole('region',{name:'Истории'})).toHaveTextContent('5 историй · 30 эпизодов');expect(document.querySelector('[data-shelf-id=last-online]')).toHaveAttribute('data-season-two','4');expect(screen.getByRole('button',{name:'Открыть историю «Пульс полуночи»'})).toHaveTextContent('4 эпизода');});
