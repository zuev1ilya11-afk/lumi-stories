export type StoryEpisodeCatalogEntry = {
  number: string;
  id?: string;
  title: string;
};

export type StoryCatalogEntry = {
  id: string;
  order: number;
  title: string;
  description: string;
  genre?: string;
  contentRating?: '18+';
  coverAsset?: string;
  seasonLabel: string;
  available: boolean;
  theme?: 'default' | 'gothic';
  pilot?: boolean;
  additionalPublishedEpisodes?: number;
  episodes: readonly StoryEpisodeCatalogEntry[];
};

export const STORY_CATALOG: StoryCatalogEntry[] = [
  {
    id: 'last-online',
    order: 1,
    additionalPublishedEpisodes: 5,
    title: 'Последний онлайн',
    genre: 'Романтика и тайна',
    description: 'Новый город. Загадочный сосед. И сообщения с аккаунта девушки, исчезнувшей три года назад.',
    coverAsset: 'assets/last-online/cover.webp',
    seasonLabel: 'Сезон 1',
    available: true,
    episodes: [
      { number: '01', id: 'last-online-s1-e1', title: 'Номер, который не должен отвечать' },
      { number: '02', id: 'last-online-s1-e2', title: 'Тот, кого все знают' },
      { number: '03', id: 'last-online-s1-e3', title: 'Все лгут' },
      { number: '04', id: 'last-online-s1-e4', title: 'Ночь исчезновения' },
      { number: '05', id: 'last-online-s1-e5', title: 'Последний онлайн' },
    ],
  },
  {
    id: 'house-of-black-roses',
    order: 2,
    additionalPublishedEpisodes: 5,
    title: 'Дом чёрных роз',
    genre: 'Готическая мистика',
    contentRating: '18+',
    coverAsset: 'assets/house-of-black-roses/v1/ravenhall-exterior.webp',
    description: 'Старинное поместье. Три запрета. И портрет женщины, умершей 125 лет назад с твоим лицом.',
    seasonLabel: 'Сезон 1',
    available: true,
    theme: 'gothic',
    episodes: [
      { number: '01', id: 'house-of-black-roses-s1-e1', title: 'Наследница' },
      { number: '02', id: 'house-of-black-roses-s1-e2', title: 'Западное крыло' },
      { number: '03', id: 'house-of-black-roses-s1-e3', title: 'Чёрная роза' },
      { number: '04', id: 'house-of-black-roses-s1-e4', title: 'Бал мёртвых' },
      { number: '05', id: 'house-of-black-roses-s1-e5', title: 'Хозяйка Рейвенхолла' },
    ],
  },
  {
    id: 'memory-for-two',
    order: 3,
    title: 'Память на двоих',
    genre: 'Научная фантастика',
    description: 'Астера, 2086. Чужой архив хранит воспоминание о свадьбе, которой не было.',
    coverAsset: 'assets/memory-for-two/ep1/wedding.webp',
    seasonLabel: 'Сезон 1',
    available: true,
    pilot: true,
    episodes: [
      { number: '01', id: 'memory-for-two-s1-e1', title: 'Чужое воспоминание' },
      { number: '02', id: 'memory-for-two-s1-e2', title: 'Ошибка прошлого' },
      { number: '03', id: 'memory-for-two-s1-e3', title: 'Архив 2086' },
      { number: '04', id: 'memory-for-two-s1-e4', title: 'Цена правды' },
      { number: '05', id: 'memory-for-two-s1-e5', title: 'Помнить тебя' },
    ],
  },
  {
    id: 'midnight-pulse',
    order: 4,
    title: 'Пульс полуночи',
    genre: 'Городское фэнтези',
    description: 'Клуб без адреса, исчезнувшая подруга и договор, который забирает следующий рассвет.',
    coverAsset: 'assets/midnight-pulse/ep1/cover.webp',
    seasonLabel: 'Сезон 1',
    available: true,
    pilot: true,
    episodes: [
      { number: '01', id: 'midnight-pulse-s1-e1', title: 'Приглашение без адреса' },
      { number: '02', id: 'midnight-pulse-s1-e2', title: 'Танец до рассвета' },
      { number: '03', id: 'midnight-pulse-s1-e3', title: 'Те, кто не отражаются в зеркалах' },
      { number: '04', id: 'midnight-pulse-s1-e4', title: 'Цена желания' },
      { number: '05', id: 'midnight-pulse-s1-e5', title: 'Последний рассвет' },
    ],
  },
  {
    id: 'white-noise',
    order: 5,
    title: 'Белый шум',
    genre: 'Психологическая драма',
    contentRating: '18+',
    description: 'Ника мечтала быть нужной. На восемнадцатилетие она встречает Марка, и ей предстоит понять, где заканчивается любовь и начинается зависимость.',
    coverAsset: 'assets/white-noise/ep1/cover.webp',
    seasonLabel: 'Сезон 1',
    available: true,
    pilot: true,
    episodes: [
      { number: '01', id: 'white-noise-s1-e1', title: 'Никто не ждёт' },
      { number: '02', id: 'white-noise-s1-e2', title: 'Только мы' },
      { number: '03', id: 'white-noise-s1-e3', title: 'Не говори никому' },
      { number: '04', id: 'white-noise-s1-e4', title: 'Цена молчания' },
      { number: '05', id: 'white-noise-s1-e5', title: 'Точка невозврата' },
      { number: '06', id: 'white-noise-s1-e6', title: 'Пока не поздно' },
      { number: '07', id: 'white-noise-s1-e7', title: 'Кем я стала' },
    ],
  },
];

export function getStoryCatalogEntry(storyId: string): StoryCatalogEntry {
  const story = STORY_CATALOG.find(candidate => candidate.id === storyId);
  if (!story) throw new Error(`Story not available: ${storyId}`);
  return story;
}
