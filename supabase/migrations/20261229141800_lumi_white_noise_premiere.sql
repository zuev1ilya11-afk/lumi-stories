-- Add new premiere inventory and subscription scope; existing prices, owners,
-- purchases and progress are untouched. No release-outbox row or notice.
begin;
alter table public.lumi_season_prices drop constraint lumi_season_prices_story_season_check;
alter table public.lumi_season_prices add constraint lumi_season_prices_story_season_check
 check ((season_id='season-1' and story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse','white-noise'))
     or (season_id='season-2' and story_id in ('last-online','house-of-black-roses')));
insert into public.lumi_season_prices(story_id,season_id,price_stars)
 values ('white-noise','season-1',null) on conflict (story_id,season_id) do nothing;
alter table public.lumi_chapter_subscriptions drop constraint lumi_chapter_subscriptions_story_id_check;
alter table public.lumi_chapter_subscriptions add constraint lumi_chapter_subscriptions_story_id_check
 check (story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse','white-noise'));
alter table public.lumi_chapter_releases drop constraint lumi_chapter_releases_story_id_check;
alter table public.lumi_chapter_releases add constraint lumi_chapter_releases_story_id_check
 check (story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse','white-noise'));
create or replace function public.lumi_set_chapter_subscription(p_telegram_id bigint, p_story text, p_subscribed boolean, p_language text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_telegram_id is null or p_telegram_id <= 0 or p_story is null or p_story not in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse','white-noise') or p_language is null or p_language not in ('ru','en','ko','de') or p_subscribed is null then
    raise exception 'INVALID_PREFERENCE';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_telegram_id::text || ':' || p_story, 0));
  if p_subscribed then
    insert into public.lumi_chapter_subscriptions(telegram_user_id,story_id,language)
      values(p_telegram_id,p_story,p_language)
      on conflict (telegram_user_id,story_id) do update set language=excluded.language;
  else
    delete from public.lumi_chapter_subscriptions where telegram_user_id=p_telegram_id and story_id=p_story;
  end if;
  return p_subscribed;
end;
$$;
revoke all on function public.lumi_set_chapter_subscription(bigint,text,boolean,text) from public, anon, authenticated;
grant execute on function public.lumi_set_chapter_subscription(bigint,text,boolean,text) to service_role;
commit;
