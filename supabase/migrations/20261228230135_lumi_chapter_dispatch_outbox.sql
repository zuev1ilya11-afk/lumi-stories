-- Prepared only. No cron, no default releases, no outbound calls.
-- Operators explicitly approve one released chapter and a small notice cap.
create table public.lumi_chapter_releases (
 chapter_id text primary key,
 story_id text not null check (story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse')),
 release_sha text not null check (release_sha ~ '^[0-9a-f]{40}$'),
 asset_path text not null check (asset_path ~ '^assets/index-[A-Za-z0-9_-]+[.]js$'),
 asset_sha256 text not null check (asset_sha256 ~ '^[0-9a-f]{64}$'),
 released_at timestamptz not null,
 approved boolean not null default false,
 approved_at timestamptz,
 approval_reference text,
 max_notices integer not null default 1 check(max_notices between 1 and 20),
 claimed_count integer not null default 0 check(claimed_count between 0 and 20),
 last_verified_at timestamptz,
 check(chapter_id ~ ('^'||story_id||'-s[1-9][0-9]*-e[1-9][0-9]*$')),
 check(not approved or (approved_at is not null and approval_reference is not null and length(trim(approval_reference))>0))
);
create table public.lumi_chapter_outbox (
 claim_id uuid primary key default gen_random_uuid(),
 chapter_id text not null references public.lumi_chapter_releases(chapter_id),
 telegram_user_id bigint not null references public.players(telegram_user_id) on delete cascade,
 release_sha text not null,
 asset_sha256 text not null,
 state text not null default 'claimed' check(state in ('claimed','sending','sent','failed','uncertain','cancelled')),
 reason text check(reason is null or reason ~ '^[a-z0-9_]{1,64}$'),
 claimed_at timestamptz not null default now(),
 sending_at timestamptz,
 completed_at timestamptz,
 unique(chapter_id,telegram_user_id)
);
alter table public.lumi_chapter_releases enable row level security;
alter table public.lumi_chapter_outbox enable row level security;
revoke all on public.lumi_chapter_releases,public.lumi_chapter_outbox from public,anon,authenticated;
grant select,insert,update on public.lumi_chapter_releases,public.lumi_chapter_outbox to service_role;

-- Called only after the Edge route verifies the public index and exact artifact.
-- A chapter row lock serializes cap accounting and allocation across concurrent workers.
create function public.lumi_claim_chapter_notice(p_chapter_id text,p_release_sha text,p_asset_sha256 text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare rel public.lumi_chapter_releases%rowtype;
        reader_id bigint;
        claim uuid;
begin
 select * into rel from public.lumi_chapter_releases where chapter_id=p_chapter_id for update;
 if not found or not rel.approved or rel.approved_at>now() or rel.released_at>now()
   or rel.release_sha is distinct from p_release_sha or rel.asset_sha256 is distinct from p_asset_sha256 then
   return null;
 end if;
 if rel.claimed_count>=rel.max_notices then return null;end if;
 select s.telegram_user_id into reader_id from public.lumi_chapter_subscriptions s
 where s.story_id=rel.story_id and s.subscribed_at<=rel.released_at
 and not exists(select 1 from public.lumi_chapter_outbox o where o.chapter_id=rel.chapter_id and o.telegram_user_id=s.telegram_user_id)
 order by s.subscribed_at,s.telegram_user_id limit 1;
 if not found then return null;end if;
 insert into public.lumi_chapter_outbox(chapter_id,telegram_user_id,release_sha,asset_sha256)
 values(rel.chapter_id,reader_id,rel.release_sha,rel.asset_sha256)
 returning claim_id into claim;
 update public.lumi_chapter_releases set last_verified_at=now(),claimed_count=claimed_count+1 where chapter_id=p_chapter_id;
 return claim;
end
$$;

-- Aggregate status only: no reader identifiers. Eligible readers above the pilot
-- cap are never silently counted as delivered.
create function public.lumi_chapter_dispatch_status(p_chapter_id text)
returns jsonb language sql security invoker set search_path='' as $$
 select pg_catalog.jsonb_build_object(
   'remaining_capacity',greatest(0,r.max_notices-r.claimed_count),
   'claimed_total',r.claimed_count,
   'eligible_waiting',(select count(*) from public.lumi_chapter_subscriptions s
     where s.story_id=r.story_id and s.subscribed_at<=r.released_at and
     not exists(select 1 from public.lumi_chapter_outbox o where o.chapter_id=r.chapter_id and o.telegram_user_id=s.telegram_user_id)),
   'needs_review',(select count(*) from public.lumi_chapter_outbox o where o.chapter_id=r.chapter_id and o.state in ('claimed','sending','uncertain'))
 ) from public.lumi_chapter_releases r where r.chapter_id=p_chapter_id;
$$;

-- Exactly one transition to 'sending'. Never reclaim claimed/sending/uncertain rows.
-- Recheck consent under the same advisory lock as opt-in/cancellation.
-- Once the transaction commits there is the unavoidable tiny gap before Telegram HTTP.
create function public.lumi_begin_chapter_notice(p_claim_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare row_item public.lumi_chapter_outbox%rowtype;
        rel public.lumi_chapter_releases%rowtype;
        current_language text;
begin
 select * into row_item from public.lumi_chapter_outbox where claim_id=p_claim_id for update;
 if not found or row_item.state<>'claimed' then return null;end if;
 select * into rel from public.lumi_chapter_releases where chapter_id=row_item.chapter_id for share;
 if not found or not rel.approved or rel.approved_at>now() or rel.released_at>now() or
 rel.release_sha<>row_item.release_sha or rel.asset_sha256<>row_item.asset_sha256 then
   update public.lumi_chapter_outbox set state='cancelled',reason='release_revoked',completed_at=now() where claim_id=p_claim_id;
   return null;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(row_item.telegram_user_id::text||':'||rel.story_id,0));
 select language into current_language from public.lumi_chapter_subscriptions
 where telegram_user_id=row_item.telegram_user_id and story_id=rel.story_id and subscribed_at<=rel.released_at;
 if not found then
   update public.lumi_chapter_outbox set state='cancelled',reason='consent_revoked',completed_at=now() where claim_id=p_claim_id;
   return null;
 end if;
 update public.lumi_chapter_outbox set state='sending',sending_at=now() where claim_id=p_claim_id;
 return pg_catalog.jsonb_build_object('telegram_user_id',row_item.telegram_user_id,'language',current_language);
end
$$;
create function public.lumi_finish_chapter_notice(p_claim_id uuid,p_outcome text,p_reason text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_outcome is null or p_outcome not in ('sent','failed','uncertain') or
 (p_reason is not null and p_reason !~ '^[a-z0-9_]{1,64}$') then raise exception 'INVALID_OUTCOME';end if;
 update public.lumi_chapter_outbox set state=p_outcome,reason=p_reason,completed_at=now()
 where claim_id=p_claim_id and state='sending';
 return found;
end
$$;
revoke all on function public.lumi_claim_chapter_notice(text,text,text) from public,anon,authenticated;
revoke all on function public.lumi_begin_chapter_notice(uuid) from public,anon,authenticated;
revoke all on function public.lumi_finish_chapter_notice(uuid,text,text) from public,anon,authenticated;
grant execute on function public.lumi_claim_chapter_notice(text,text,text) to service_role;
grant execute on function public.lumi_begin_chapter_notice(uuid) to service_role;
grant execute on function public.lumi_finish_chapter_notice(uuid,text,text) to service_role;

revoke all on function public.lumi_chapter_dispatch_status(text) from public,anon,authenticated;
grant execute on function public.lumi_chapter_dispatch_status(text) to service_role;
