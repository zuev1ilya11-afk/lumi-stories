-- Additive Roses S2 E2; existing WN, Memory, E1, season prices and other records unchanged.
begin;
create function public.lumi_roses_s2_e2_lock_entitlement(p_player_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare personal_free boolean;
begin
 select free_access into personal_free from public.players where id=p_player_id for share;
 if not found then return false;end if;
 if personal_free is true then return true;end if;
 perform 1 from public.star_payments where player_id=p_player_id and product_id='season:house-of-black-roses:season-2' and status='paid' for share;
 return found;
end $$;
create table public.lumi_roses_s2_e2_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 preview jsonb not null,graph_sha text not null check(graph_sha ~ '^[0-9a-f]{64}$'),
 origin jsonb not null,current_state jsonb not null,revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_roses_s2_e2_reader_state enable row level security;
revoke all on public.lumi_roses_s2_e2_reader_state from public,anon,authenticated;
grant select,insert,update on public.lumi_roses_s2_e2_reader_state to service_role;
create function public.lumi_roses_s2_e2_read(p_player_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'preview',preview,'graphSha',graph_sha) into result from public.lumi_roses_s2_e2_reader_state where player_id=p_player_id;
 return result;
end $$;
create function public.lumi_roses_s2_e2_start(p_player_id uuid,p_preview jsonb,p_origin jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb; src public.lumi_roses_s2_reader_state%rowtype;
begin
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('roses-s2-e2:'||p_player_id::text,0));
 existing:=public.lumi_roses_s2_e2_read(p_player_id);if existing is not null then return existing;end if;
 select * into src from public.lumi_roses_s2_reader_state where player_id=p_player_id for share;
 if not found or p_preview is distinct from pg_catalog.jsonb_build_object('origin',src.origin,'current',src.current_state,'revision',src.revision) or src.current_state->>'sceneId' is distinct from 'br2e1_end' or src.current_state->>'storyId' is distinct from 'house-of-black-roses' or src.current_state->>'seasonId' is distinct from 'season-2' or src.current_state->>'episodeId' is distinct from 'house-of-black-roses-s2-e1' then return null;end if;
 if p_origin->>'episodeId' is distinct from 'house-of-black-roses-s2-e2' or p_origin->>'sceneId' is distinct from 'br2e2_morning' or (p_origin-'sceneId'-'episodeId') is distinct from (src.current_state-'sceneId'-'episodeId') or p_graph_sha is null or p_graph_sha !~ '^[0-9a-f]{64}$' then return null;end if;
 insert into public.lumi_roses_s2_e2_reader_state(player_id,preview,origin,current_state,graph_sha) values(p_player_id,p_preview,p_origin,p_origin,p_graph_sha);
 return public.lumi_roses_s2_e2_read(p_player_id);
end $$;
create function public.lumi_roses_s2_e2_commit(p_player_id uuid,p_revision integer,p_current jsonb,p_next jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 if p_next->>'storyId' is distinct from 'house-of-black-roses' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'house-of-black-roses-s2-e2' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or pg_catalog.jsonb_typeof(p_next->'junhoScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'taeyunScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'truthScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'riskScore') is distinct from 'number' then return null;end if;
 update public.lumi_roses_s2_e2_reader_state set current_state=p_next,revision=revision+1,updated_at=pg_catalog.clock_timestamp()
 where player_id=p_player_id and revision=p_revision and graph_sha=p_graph_sha and current_state=p_current and current_state->>'sceneId'<>'br2e2_end' and (p_next->'flags') @> (current_state->'flags') and (p_next->'flags') @> (origin->'flags')
 and (p_next->>'junhoScore')::integer between (current_state->>'junhoScore')::integer and (current_state->>'junhoScore')::integer+1
 and (p_next->>'taeyunScore')::integer between (current_state->>'taeyunScore')::integer and (current_state->>'taeyunScore')::integer+1
 and (p_next->>'truthScore')::integer between (current_state->>'truthScore')::integer and (current_state->>'truthScore')::integer+1
 and (p_next->>'riskScore')::integer between (current_state->>'riskScore')::integer and (current_state->>'riskScore')::integer+1
 and ((p_next->>'junhoScore')::integer-(current_state->>'junhoScore')::integer)+((p_next->>'taeyunScore')::integer-(current_state->>'taeyunScore')::integer)+((p_next->>'truthScore')::integer-(current_state->>'truthScore')::integer)+((p_next->>'riskScore')::integer-(current_state->>'riskScore')::integer)<=1;
 if not found then return null;end if;
 return public.lumi_roses_s2_e2_read(p_player_id);
end $$;
-- Locking a row requires UPDATE permission: service_role deliberately has only
-- SELECT on owner prices, so use one narrowly scoped, non-exposed read-only lock
-- helper. No general price mutation privilege is granted.
create schema lumi_roses_s2_e2_private;
revoke all on schema lumi_roses_s2_e2_private from public,anon,authenticated;
grant usage on schema lumi_roses_s2_e2_private to service_role;
create function lumi_roses_s2_e2_private.lock_price() returns integer
language sql security definer set search_path='' as $$
 select price_stars from public.lumi_season_prices where story_id='house-of-black-roses' and season_id='season-2' for share;
$$;
revoke all on function lumi_roses_s2_e2_private.lock_price() from public,anon,authenticated;
grant execute on function lumi_roses_s2_e2_private.lock_price() to service_role;
create function public.lumi_roses_s2_e2_preapprove(p_payment_id uuid,p_player_id uuid,p_query_id text,p_preview jsonb,p_expected_price integer) returns boolean language plpgsql security invoker set search_path='' as $$
declare src public.lumi_roses_s2_reader_state%rowtype; pay public.star_payments%rowtype; personal_free boolean; actual_price integer;
begin
 if p_query_id is null or p_query_id='' or length(p_query_id)>1000 or p_expected_price is null or p_expected_price<1 or p_expected_price>10000 then return false;end if;
 select free_access into personal_free from public.players where id=p_player_id for update;
 if not found or personal_free is true then return false;end if;
 select * into src from public.lumi_roses_s2_reader_state where player_id=p_player_id for share;
 if not found or p_preview is distinct from pg_catalog.jsonb_build_object('origin',src.origin,'current',src.current_state,'revision',src.revision) or src.current_state->>'sceneId' is distinct from 'br2e1_end' or src.current_state->>'storyId' is distinct from 'house-of-black-roses' or src.current_state->>'seasonId' is distinct from 'season-2' or src.current_state->>'episodeId' is distinct from 'house-of-black-roses-s2-e1' then return false;end if;
 actual_price:=lumi_roses_s2_e2_private.lock_price();
 if actual_price is null or actual_price is distinct from p_expected_price then return false;end if;
 select * into pay from public.star_payments where id=p_payment_id and player_id=p_player_id for update;
 if not found or pay.product_id<>'season:house-of-black-roses:season-2' or pay.amount<>actual_price or pay.currency<>'XTR' then return false;end if;
 if pay.status='approved' and pay.pre_checkout_query_id=p_query_id then return true;end if;
 if pay.status<>'pending' or exists(select 1 from public.star_payments where player_id=p_player_id and id<>p_payment_id and product_id='season:house-of-black-roses:season-2' and status in ('approved','paid')) then return false;end if;
 update public.star_payments set status='approved',pre_checkout_query_id=p_query_id where id=p_payment_id and status='pending';
 return found;
end $$;
create function public.lumi_roses_s2_e2_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-roses-s2-e2-v1'::text;$$;
revoke all on function public.lumi_roses_s2_e2_lock_entitlement(uuid),public.lumi_roses_s2_e2_read(uuid),public.lumi_roses_s2_e2_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e2_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e2_preapprove(uuid,uuid,text,jsonb,integer),public.lumi_roses_s2_e2_readiness() from public,anon,authenticated;
grant execute on function public.lumi_roses_s2_e2_lock_entitlement(uuid),public.lumi_roses_s2_e2_read(uuid),public.lumi_roses_s2_e2_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e2_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e2_preapprove(uuid,uuid,text,jsonb,integer),public.lumi_roses_s2_e2_readiness() to service_role;
commit;
