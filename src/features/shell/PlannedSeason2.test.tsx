import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import * as season2 from '../../api/season2';
import * as roses from '../../api/rosesSeason2Draft';
import {setLanguage, type Language} from '../../i18n/language';
import {SeasonScreen} from './SeasonScreen';

const stories=['memory-for-two','midnight-pulse','white-noise'] as const;
const plannedNote='В разработке. Доступ после выхода и подтверждённого завершения сезона 1.';

afterEach(()=>{
  cleanup();
  vi.restoreAllMocks();
  setLanguage('ru');
});

it.each(stories)('shows a locked planned second season in %s even without a session',storyId=>{
  const onPlay=vi.fn();
  render(<SeasonScreen storyId={storyId} hasProgress={false} onPlay={onPlay} onBack={vi.fn()}/>);
  const tabs=within(screen.getByRole('navigation',{name:'Выбор сезона'}));
  expect(tabs.getByRole('button',{name:'Сезон 1'})).toHaveAttribute('aria-pressed','true');
  const planned=tabs.getByRole('button',{name:'Сезон 2'});
  expect(planned).toBeDisabled();
  expect(planned).toHaveAccessibleDescription(plannedNote);
  expect(screen.getByText(plannedNote)).toBeVisible();
  expect(document.querySelectorAll('.lumi-episode')).toHaveLength(storyId==='white-noise'?7:5);
  fireEvent.click(planned);
  expect(onPlay).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Начать'}));
  expect(onPlay).toHaveBeenCalledOnce();
});

it.each(stories)('never requests or opens unavailable season 2 for %s even with stale local progress and a caller',storyId=>{
  const lastOnlineRequest=vi.spyOn(season2,'season2Request').mockResolvedValue({status:'eligible',episodePreviewFree:true,season2Owned:false});
  const rosesRequest=vi.spyOn(roses,'rosesSeason2Request');
  const onOpenSeason2=vi.fn();
  const onPlay=vi.fn();
  render(<SeasonScreen storyId={storyId} currentEpisodeId={`${storyId}-s1-e5`} episodeCompleted hasProgress season1Owned season2InitData="signed-test" onOpenSeason2={onOpenSeason2} onBack={vi.fn()} onPlay={onPlay}/>);
  const planned=screen.getByRole('button',{name:'Сезон 2'});
  expect(planned).toBeDisabled();
  expect(screen.getByText(plannedNote)).toBeVisible();
  fireEvent.click(planned);
  expect(onOpenSeason2).not.toHaveBeenCalled();
  expect(onPlay).not.toHaveBeenCalled();
  expect(lastOnlineRequest).not.toHaveBeenCalled();
  expect(rosesRequest).not.toHaveBeenCalled();
});

it.each<[Language,string,string]>([
  ['en','Season 2','In development. Access after release and verified completion of season 1.'],
  ['ko','시즌 2','제작 중입니다. 공개 후 시즌 1 완료가 확인되면 이용할 수 있습니다.'],
  ['de','Staffel 2','In Arbeit. Verfügbar nach Veröffentlichung und bestätigtem Abschluss von Staffel 1.'],
])('localizes planned status and tab in %s',(language,label,note)=>{
  setLanguage(language);
  render(<SeasonScreen storyId="white-noise" hasProgress={false} onBack={vi.fn()} onPlay={vi.fn()}/>);
  const planned=screen.getByRole('button',{name:label});
  expect(planned).toBeDisabled();
  expect(planned).toHaveAccessibleDescription(note);
  expect(screen.getByText(note)).toBeVisible();
});

it.each(['last-online','house-of-black-roses'])('does not substitute planned status for released season 2 of %s',storyId=>{
  render(<SeasonScreen storyId={storyId} hasProgress={false} onBack={vi.fn()} onPlay={vi.fn()}/>);
  expect(screen.queryByText(plannedNote)).not.toBeInTheDocument();
});
