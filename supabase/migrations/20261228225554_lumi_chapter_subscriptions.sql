-- Opt-in chapter-release notices. Only signed Telegram Edge route accesses this table.
create table public.lumi_chapter_subscriptions (
  telegram_user_id bigint not null references public.players(telegram_user_id) on delete cascade,
  story_id text not null check (story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse')),
  language text not null check (language in ('ru','en','ko','de')),
  subscribed_at timestamptz not null default now(),
  primary key (telegram_user_id, story_id)
);
alter table public.lumi_chapter_subscriptions enable row level security;
revoke all on table public.lumi_chapter_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.lumi_chapter_subscriptions to service_role;
create index lumi_chapter_subscriptions_story_idx on public.lumi_chapter_subscriptions(story_id, subscribed_at);

-- Subscription operations are atomic. Retrying subscribe retains original consent time.
-- Re-subscribing after cancellation creates a new consent time.
create function public.lumi_set_chapter_subscription(p_telegram_id bigint, p_story text, p_subscribed boolean, p_language text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_telegram_id is null or p_telegram_id <= 0 or p_story is null or p_story not in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse') or p_language is null or p_language not in ('ru','en','ko','de') or p_subscribed is null then
    raise exception 'INVALID_PREFERENCE';
  end if;
  -- Serialize opt-in/cancellation for the account/story, including absent rows.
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
