-- A limited promotional entitlement, strictly separate from Telegram Stars.
create table public.lumi_first_ten_campaign (
  singleton boolean primary key default true check(singleton),
  active boolean not null default false,
  issued_count integer not null default 0 check(issued_count between 0 and 10)
);
insert into public.lumi_first_ten_campaign(singleton) values(true);
create table public.lumi_first_ten_links (
  token uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.players(id) on delete cascade,
  story_id text not null check(story_id in ('last-online','house-of-black-roses')),
  created_at timestamptz not null default now(),
  unique(inviter_id,story_id)
);
create table public.lumi_first_ten_claims (
  invitee_id uuid primary key references public.players(id) on delete cascade,
  token uuid not null references public.lumi_first_ten_links(token) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.lumi_first_ten_rewards (
  player_id uuid primary key references public.players(id) on delete cascade,
  reward_story_id text not null check(reward_story_id in ('last-online','house-of-black-roses')),
  slot integer not null unique check(slot between 1 and 10),
  granted_at timestamptz not null default now()
);
alter table public.lumi_first_ten_campaign enable row level security;
alter table public.lumi_first_ten_links enable row level security;
alter table public.lumi_first_ten_claims enable row level security;
alter table public.lumi_first_ten_rewards enable row level security;
revoke all on public.lumi_first_ten_campaign,public.lumi_first_ten_links,public.lumi_first_ten_claims,public.lumi_first_ten_rewards from public,anon,authenticated,service_role;
grant select,update on public.lumi_first_ten_campaign to service_role;
grant select,insert on public.lumi_first_ten_links,public.lumi_first_ten_claims,public.lumi_first_ten_rewards to service_role;

create function public.lumi_first_ten_target_available(p_id uuid,p_story text) returns boolean
language sql volatile set search_path='' as $$
 select exists(select 1 from public.players p where p.id=p_id
   and not p.free_access and not exists(select 1 from public.lumi_analytics_admins a where a.telegram_user_id=p.telegram_user_id)
   and not(p_story='last-online' and p.season_1_owned))
 and not exists(select 1 from public.star_payments s where s.player_id=p_id
   and s.status in ('approved','paid')
   and (s.product_id='season:'||p_story||':season-1' or (p_story='last-online' and s.product_id='season-1')))
 and not exists(select 1 from public.lumi_first_ten_rewards r where r.player_id=p_id)
$$;

create function public.lumi_first_ten_offer(p_telegram_id bigint,p_story text) returns jsonb
language plpgsql set search_path='' as $$
declare
  v_id uuid;
  v_reward text;
  v_issued integer;
  v_active boolean;
  v_token uuid;
  v_existing text;
begin
  if p_story is null or p_story not in ('last-online','house-of-black-roses') then return jsonb_build_object('status','ineligible'); end if;
  select id into v_id from public.players where telegram_user_id=p_telegram_id;
  if v_id is null then return jsonb_build_object('status','ineligible'); end if;
  select issued_count,active into v_issued,v_active from public.lumi_first_ten_campaign where singleton;
  select reward_story_id into v_existing from public.lumi_first_ten_rewards where player_id=v_id;
  if v_existing is not null then return jsonb_build_object('status','rewarded','rewardStoryId',v_existing,'remaining',10-v_issued); end if;
  if not v_active then return jsonb_build_object('status','ineligible'); end if;
  v_reward:=case p_story when 'last-online' then 'house-of-black-roses' else 'last-online' end;
  if not public.lumi_first_ten_target_available(v_id,v_reward) then return jsonb_build_object('status','ineligible'); end if;
  if v_issued>=10 then return jsonb_build_object('status','closed','remaining',0); end if;
  insert into public.lumi_first_ten_links(inviter_id,story_id) values(v_id,p_story) on conflict(inviter_id,story_id) do nothing;
  select token into v_token from public.lumi_first_ten_links where inviter_id=v_id and story_id=p_story;
  return jsonb_build_object('status','available','remaining',10-v_issued,'token',v_token,'rewardStoryId',v_reward);
end $$;

-- Runs before getOrCreatePlayer on both signed bootstrap and signed analytics:
-- a single INSERT decides whether this really is a new player.
create function public.lumi_first_ten_bind(p_telegram_id bigint,p_token uuid,p_story text) returns void
language plpgsql set search_path='' as $$
declare v_new_id uuid; v_inviter uuid; v_reward text;
begin
  if p_telegram_id is null or p_telegram_id<=0 then return; end if;
  if not exists(select 1 from public.lumi_first_ten_campaign where singleton and active and issued_count<10) then return; end if;
  if p_story is null or p_story not in ('last-online','house-of-black-roses') then return; end if;
  select l.inviter_id into v_inviter from public.lumi_first_ten_links l join public.players p on p.id=l.inviter_id
    where l.token=p_token and l.story_id=p_story and p.telegram_user_id<>p_telegram_id;
  if v_inviter is null then return; end if;
  v_reward:=case p_story when 'last-online' then 'house-of-black-roses' else 'last-online' end;
  if not public.lumi_first_ten_target_available(v_inviter,v_reward) then return; end if;
  if exists(select 1 from public.lumi_analytics_admins where telegram_user_id=p_telegram_id) then return; end if;
  insert into public.players(telegram_user_id) values(p_telegram_id)
    on conflict(telegram_user_id) do nothing returning id into v_new_id;
  if v_new_id is not null then insert into public.lumi_first_ten_claims(invitee_id,token) values(v_new_id,p_token); end if;
end $$;

-- The only award path: verified backend analytics inserting the canonical
-- first chapter start. A singleton lock serializes issuance across invitations.
create function public.lumi_first_ten_award() returns trigger
language plpgsql set search_path='' as $$
declare v_inviter uuid; v_story text; v_reward text; v_count integer; v_active boolean;
begin
  if new.event_name <> 'episode_started' or new.player_id is null then return new; end if;
  select l.inviter_id,l.story_id into v_inviter,v_story
    from public.lumi_first_ten_claims c join public.lumi_first_ten_links l on l.token=c.token
    join public.players p on p.id=c.invitee_id
    where c.invitee_id=new.player_id and not p.free_access
    and not exists(select 1 from public.lumi_analytics_admins a where a.telegram_user_id=p.telegram_user_id);
  if v_inviter is null or v_inviter=new.player_id then return new; end if;
  if not ((v_story='last-online' and new.episode_id='last-online-s1-e1' and new.scene_id='ep1_arrival')
      or (v_story='house-of-black-roses' and new.episode_id='house-of-black-roses-s1-e1' and new.scene_id='gothic_ep1_arrival')) then return new; end if;
  -- SQL NULL cannot satisfy the eligibility decision.
  if new.episode_id is null or new.scene_id is null then return new; end if;
  v_reward:=case v_story when 'last-online' then 'house-of-black-roses' else 'last-online' end;
  select issued_count,active into v_count,v_active from public.lumi_first_ten_campaign where singleton for update;
  if not v_active or v_count>=10 then return new; end if;
  -- Payment approval uses the same per-player lock: an approved payment wins
  -- before a gift; a gift wins before an approval. Pending invoices aren't paid.
  perform pg_advisory_xact_lock(hashtextextended(v_inviter::text,0));
  if not public.lumi_first_ten_target_available(v_inviter,v_reward) then return new; end if;
  insert into public.lumi_first_ten_rewards(player_id,reward_story_id,slot) values(v_inviter,v_reward,v_count+1);
  update public.lumi_first_ten_campaign set issued_count=v_count+1 where singleton;
  return new;
end $$;
create trigger lumi_first_ten_award_on_start after insert on public.analytics_events
for each row when (new.event_name='episode_started') execute function public.lumi_first_ten_award();

-- Reject only a season pre-checkout transition overlapping a gift; never
-- alter existing paid/refunded rows or rewind approvals.
create function public.lumi_first_ten_guard_approval() returns trigger
language plpgsql set search_path='' as $$
declare v_story text;
begin
  if new.status<>'approved' or old.status='approved' then return new; end if;
  v_story:=case new.product_id when 'season:last-online:season-1' then 'last-online'
    when 'season-1' then 'last-online' when 'season:house-of-black-roses:season-1' then 'house-of-black-roses' else null end;
  if v_story is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.player_id::text,0));
  if exists(select 1 from public.lumi_first_ten_rewards where player_id=new.player_id and reward_story_id=v_story) then
    raise exception 'REFERRAL_REWARD_ALREADY_GRANTED';
  end if;
  return new;
end $$;
create trigger lumi_first_ten_guard_approval before update of status on public.star_payments
for each row execute function public.lumi_first_ten_guard_approval();

revoke all on function public.lumi_first_ten_target_available(uuid,text), public.lumi_first_ten_offer(bigint,text), public.lumi_first_ten_bind(bigint,uuid,text), public.lumi_first_ten_award(), public.lumi_first_ten_guard_approval() from public,anon,authenticated,service_role;
grant execute on function public.lumi_first_ten_target_available(uuid,text),public.lumi_first_ten_offer(bigint,text),public.lumi_first_ten_bind(bigint,uuid,text),public.lumi_first_ten_award(),public.lumi_first_ten_guard_approval() to service_role;
