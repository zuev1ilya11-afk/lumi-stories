import {render,screen,within,cleanup,fireEvent,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,it,expect,vi} from 'vitest';
import {AdminAnalyticsScreen} from '../features/shell/AdminAnalyticsScreen';
import {setLanguage} from '../i18n/language';
const mocks=vi.hoisted(()=>({getAdminAnalytics:vi.fn(),getAdminPrices:vi.fn(),setAdminPrice:vi.fn()}));
vi.mock('../api/client',()=>mocks);
const metrics={opened:0,startedFirst:0,finishedFirst:0,payingReaders:0,purchases:0,stars:0};
const rows=[
 {storyId:'last-online',seasonId:'season-1',priceStars:149,version:1,publishedEpisodes:5,totalEpisodes:5,saleReady:true},
 {storyId:'house-of-black-roses',seasonId:'season-1',priceStars:249,version:1,publishedEpisodes:5,totalEpisodes:5,saleReady:true},
 {storyId:'memory-for-two',seasonId:'season-1',priceStars:null,version:1,publishedEpisodes:3,totalEpisodes:5,saleReady:false},
 {storyId:'midnight-pulse',seasonId:'season-1',priceStars:null,version:1,publishedEpisodes:3,totalEpisodes:5,saleReady:false},
 {storyId:'last-online',seasonId:'season-2',priceStars:null,version:1,publishedEpisodes:2,totalEpisodes:5,saleReady:false},
];
beforeEach(()=>{setLanguage('ru');vi.resetAllMocks();mocks.getAdminAnalytics.mockResolvedValue({updatedAt:'2026-12-29T00:00:00Z',registered:0,registeredToday:0,excludedTests:1,today:metrics,total:metrics,episodes:[],readers:[],readerCount:0});mocks.getAdminPrices.mockResolvedValue({seasons:rows});});
afterEach(cleanup);
it('shows per-season prices and saves a draft only after explicit confirmation',async()=>{
 render(<AdminAnalyticsScreen initData="signed" onBack={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'Цены'}));
 const draft=await screen.findByRole('region',{name:'Память на двоих · Сезон 1'});
 fireEvent.click(within(draft).getByRole('button',{name:/Изменить цену/}));
 expect(within(draft).getByText(/3 из 5/)).toBeVisible();
 expect(within(draft).getByText(/Продажа ещё закрыта/)).toBeVisible();
 fireEvent.change(within(draft).getByRole('spinbutton',{name:'Цена в Stars'}),{target:{value:'199'}});
 fireEvent.click(within(draft).getByRole('button',{name:'Сохранить цену'}));
 expect(mocks.setAdminPrice).not.toHaveBeenCalled();
 mocks.setAdminPrice.mockResolvedValue({season:{...rows[2],priceStars:199,version:2,saleReady:true}});
 fireEvent.click(within(draft).getByRole('button',{name:'Подтвердить'}));
 await waitFor(()=>expect(mocks.setAdminPrice).toHaveBeenCalledWith('signed',{storyId:'memory-for-two',seasonId:'season-1',priceStars:199,version:1}));
 expect(await within(draft).findByText(/Цена сохранена/)).toBeVisible();
 expect(within(draft).getByText(/Продажа открыта/)).toBeVisible();
 const second=screen.getByRole('region',{name:'Последний онлайн · Сезон 2'});
 expect(within(second).getByText(/Продажа ещё закрыта/)).toBeVisible();
});
it('does not save zero or fractional input, or present the owner free access as list price',async()=>{
 render(<AdminAnalyticsScreen initData="signed" onBack={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'Цены'}));
 const live=await screen.findByRole('region',{name:'Последний онлайн · Сезон 1'});
 fireEvent.click(within(live).getByRole('button',{name:/Изменить цену/}));
 const field=within(live).getByRole('spinbutton',{name:'Цена в Stars'});
 expect(field).toHaveValue(149);
 for(const value of ['0','1.5','-1','10001']){
  fireEvent.change(field,{target:{value}});
  expect(within(live).getByRole('button',{name:'Сохранить цену'})).toBeDisabled();
 }
 expect(mocks.setAdminPrice).not.toHaveBeenCalled();
});
