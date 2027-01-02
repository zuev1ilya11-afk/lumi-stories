-- Additive, service-only pricing. Existing purchased entitlements and invoices stay untouched.
create table public.lumi_season_prices (
  story_id text not null,
  season_id text not null,
  price_stars integer check (price_stars between 1 and 10000),
  version integer not null default 1 check(version>0),
  updated_at timestamptz not null default now(),
  primary key(story_id,season_id),
  check ((season_id='season-1' and story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse')) or (story_id='last-online' and season_id='season-2')),
  check (season_id<>'season-1' or story_id not in ('last-online','house-of-black-roses') or price_stars is not null)
);
insert into public.lumi_season_prices(story_id,season_id,price_stars) values
 ('last-online','season-1',149), ('last-online','season-2',null), ('house-of-black-roses','season-1',249),
 ('memory-for-two','season-1',null), ('midnight-pulse','season-1',null);
create table public.lumi_season_price_history (
  id uuid primary key default gen_random_uuid(),
  story_id text not null,
  season_id text not null,
  old_price_stars integer,
  new_price_stars integer not null,
  version integer not null,
  actor_telegram_user_id bigint not null check(actor_telegram_user_id>0),
  changed_at timestamptz not null default now()
);
alter table public.lumi_season_prices enable row level security;
alter table public.lumi_season_price_history enable row level security;
revoke all on public.lumi_season_prices,public.lumi_season_price_history from public,anon,authenticated,service_role;
grant select on public.lumi_season_prices,public.lumi_season_price_history to service_role;
-- Compare-and-swap and audit in one transaction. Only the authenticated Edge server
-- may supply the already verified owner identity; SQL rechecks the owner allowlist.
create function public.set_lumi_season_price(p_story_id text,p_season_id text,p_price_stars integer,p_expected_version integer,p_actor bigint)
returns table(story_id text,season_id text,price_stars integer,version integer)
language plpgsql security definer set search_path='' as $$
declare old_row public.lumi_season_prices%rowtype;
begin
 if p_actor is null or not exists(select 1 from public.lumi_analytics_admins a where a.telegram_user_id=p_actor) then
  raise exception 'FORBIDDEN' using errcode='42501';
 end if;
 if p_price_stars is null or p_price_stars not between 1 and 10000 or p_expected_version is null or p_expected_version<1 then
  raise exception 'INVALID_PRICE' using errcode='22023';
 end if;
 select p.* into old_row from public.lumi_season_prices p
 where p.story_id=p_story_id and p.season_id=p_season_id and p.version=p_expected_version for update;
 if not found then return; end if;
 if old_row.price_stars is distinct from p_price_stars then
  update public.lumi_season_prices p set price_stars=p_price_stars,version=p.version+1,updated_at=now()
  where p.story_id=p_story_id and p.season_id=p_season_id and p.version=p_expected_version;
  insert into public.lumi_season_price_history(story_id,season_id,old_price_stars,new_price_stars,version,actor_telegram_user_id)
  values(p_story_id,p_season_id,old_row.price_stars,p_price_stars,p_expected_version+1,p_actor);
 end if;
 return query select p.story_id,p.season_id,p.price_stars,p.version from public.lumi_season_prices p where p.story_id=p_story_id and p.season_id=p_season_id;
end;
$$;
revoke all on function public.set_lumi_season_price(text,text,integer,integer,bigint) from public,anon,authenticated;
grant execute on function public.set_lumi_season_price(text,text,integer,integer,bigint) to service_role;

-- Preserve E2 only for readers already using the previous free pilot. No
-- membership/season purchase is created, and no new grants are issued later.
create table public.lumi_pilot_legacy_access (
 player_id uuid not null references public.players(id) on delete cascade,
 story_id text not null check(story_id in ('memory-for-two','midnight-pulse')),
 primary key(player_id,story_id)
);
insert into public.lumi_pilot_legacy_access(player_id,story_id)
 select player_id,story_id from public.progress
 where story_id in ('memory-for-two','midnight-pulse') and season_id='season-1'
 and episode_id=story_id||'-s1-e2';
alter table public.lumi_pilot_legacy_access enable row level security;
revoke all on public.lumi_pilot_legacy_access from public,anon,authenticated,service_role;
grant select on public.lumi_pilot_legacy_access to service_role;
