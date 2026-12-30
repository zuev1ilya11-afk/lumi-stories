-- Additive, service-only E3 continuation. Existing E1/E2, price, entitlements, payments untouched.
begin;
create table public.lumi_roses_s2_e3_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 previous jsonb not null,graph_sha text not null check(graph_sha='8ac854ec0597da5f30837f47c1c147a573706867450d5b3859da90a63f098a96'),
 origin jsonb not null,current_state jsonb not null,revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_roses_s2_e3_reader_state enable row level security;
revoke all on public.lumi_roses_s2_e3_reader_state from public,anon,authenticated,service_role;
grant select,insert on public.lumi_roses_s2_e3_reader_state to service_role;
grant update(current_state,revision,updated_at) on public.lumi_roses_s2_e3_reader_state to service_role;
-- Reuse exact S2 entitlement lock; no additional financial product or price.
create function public.lumi_roses_s2_e3_read(p_player_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; source jsonb;
begin
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'previous',previous,'graphSha',graph_sha) into result from public.lumi_roses_s2_e3_reader_state where player_id=p_player_id;
 if result is null then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'preview',preview,'graphSha',graph_sha) into source from public.lumi_roses_s2_e2_reader_state where player_id=p_player_id for share;
 -- Corruption must never be treated as a fresh start or a replacement for the frozen history.
 if source is distinct from result->'previous' then raise exception 'INVALID_E3_FROZEN_ANCESTRY';end if;
 return result;
end $$;
create function public.lumi_roses_s2_e3_start(p_player_id uuid,p_previous jsonb,p_origin jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb; src public.lumi_roses_s2_e2_reader_state%rowtype;
begin
 if p_graph_sha is distinct from '8ac854ec0597da5f30837f47c1c147a573706867450d5b3859da90a63f098a96' then return null;end if;
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('roses-s2-e3:'||p_player_id::text,0));
 existing:=public.lumi_roses_s2_e3_read(p_player_id);if existing is not null then return existing;end if;
 select * into src from public.lumi_roses_s2_e2_reader_state where player_id=p_player_id for share;
 if not found or p_previous is distinct from pg_catalog.jsonb_build_object('origin',src.origin,'current',src.current_state,'revision',src.revision,'preview',src.preview,'graphSha',src.graph_sha) or src.graph_sha is distinct from '7c7572b441d465ff69ea3f731c738177c34b182ecbd075c891effbfb8b37c0de' or src.current_state->>'sceneId' is distinct from 'br2e2_end' or src.current_state->>'storyId' is distinct from 'house-of-black-roses' or src.current_state->>'seasonId' is distinct from 'season-2' or src.current_state->>'episodeId' is distinct from 'house-of-black-roses-s2-e2' then return null;end if;
 if p_origin->>'episodeId' is distinct from 'house-of-black-roses-s2-e3' or p_origin->>'sceneId' is distinct from 'br2e3_morning' or (p_origin-'sceneId'-'episodeId') is distinct from (src.current_state-'sceneId'-'episodeId') then return null;end if;
 insert into public.lumi_roses_s2_e3_reader_state(player_id,previous,origin,current_state,graph_sha) values(p_player_id,p_previous,p_origin,p_origin,p_graph_sha);
 return public.lumi_roses_s2_e3_read(p_player_id);
end $$;
create function public.lumi_roses_s2_e3_commit(p_player_id uuid,p_revision integer,p_current jsonb,p_next jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;
begin
 -- This read locks entitlement and actual source E2 row for the transaction.
 existing:=public.lumi_roses_s2_e3_read(p_player_id);
 if existing is null or p_graph_sha is distinct from existing->>'graphSha' or p_revision is null or p_revision<0 or p_revision>=2147483647 then return null;end if;
 if p_next->>'storyId' is distinct from 'house-of-black-roses' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'house-of-black-roses-s2-e3' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or pg_catalog.jsonb_typeof(p_next->'junhoScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'taeyunScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'truthScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'riskScore') is distinct from 'number' then return null;end if;
 update public.lumi_roses_s2_e3_reader_state set current_state=p_next,revision=revision+1,updated_at=pg_catalog.clock_timestamp()
 where player_id=p_player_id and revision=p_revision and graph_sha=p_graph_sha and current_state=p_current and current_state->>'sceneId'<>'br2e3_end'
 and (p_next->'flags') @> (current_state->'flags') and (p_next->'flags') @> (origin->'flags')
 and (p_next->>'junhoScore')::integer between (current_state->>'junhoScore')::integer and (current_state->>'junhoScore')::integer+1
 and (p_next->>'taeyunScore')::integer between (current_state->>'taeyunScore')::integer and (current_state->>'taeyunScore')::integer+1
 and (p_next->>'truthScore')::integer between (current_state->>'truthScore')::integer and (current_state->>'truthScore')::integer+1
 and (p_next->>'riskScore')::integer between (current_state->>'riskScore')::integer and (current_state->>'riskScore')::integer+1
 and ((p_next->>'junhoScore')::integer-(current_state->>'junhoScore')::integer)+((p_next->>'taeyunScore')::integer-(current_state->>'taeyunScore')::integer)+((p_next->>'truthScore')::integer-(current_state->>'truthScore')::integer)+((p_next->>'riskScore')::integer-(current_state->>'riskScore')::integer)<=1;
 if not found then return null;end if;
 return public.lumi_roses_s2_e3_read(p_player_id);
end $$;
create function public.lumi_roses_s2_e3_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-roses-s2-e3-v1'::text;$$;
revoke all on function public.lumi_roses_s2_e3_read(uuid),public.lumi_roses_s2_e3_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e3_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e3_readiness() from public,anon,authenticated;
grant execute on function public.lumi_roses_s2_e3_read(uuid),public.lumi_roses_s2_e3_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e3_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e3_readiness() to service_role;
commit;
