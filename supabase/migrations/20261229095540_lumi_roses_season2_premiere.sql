-- Additive signed-reader state. Does not alter existing progress or payments.
create table public.lumi_roses_s2_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 source_updated_at timestamptz not null,
 source_terminal text not null check(source_terminal in ('gothic_ep5_end_adrian','gothic_ep5_end_lucian','gothic_ep5_end_self','gothic_ep5_end_house')),
 origin jsonb not null,
 current_state jsonb not null,
 revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_roses_s2_reader_state enable row level security;
revoke all on public.lumi_roses_s2_reader_state from public,anon,authenticated;
grant select,insert,update on public.lumi_roses_s2_reader_state to service_role;
create function public.lumi_roses_s2_read(p_player_id uuid) returns jsonb language sql security invoker set search_path='' as $$
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision) from public.lumi_roses_s2_reader_state where player_id=p_player_id;
$$;
create function public.lumi_roses_s2_start(p_player_id uuid,p_source jsonb,p_origin jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; existing jsonb; ending text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('house-of-black-roses:season-2:'||p_player_id::text,0));
 existing:=public.lumi_roses_s2_read(p_player_id);if existing is not null then return existing;end if;
 -- A generic legacy S2 record may not be repurposed or erased.
 if exists(select 1 from public.progress where player_id=p_player_id and story_id='house-of-black-roses' and season_id='season-2') then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='house-of-black-roses' and season_id='season-1' for update;
 if not found or src.episode_id<>'house-of-black-roses-s1-e5' or src.scene_id not in ('gothic_ep5_end_adrian','gothic_ep5_end_lucian','gothic_ep5_end_self','gothic_ep5_end_house') then return null;end if;
 if p_source->>'playerId' is distinct from p_player_id::text or p_source->>'storyId' is distinct from src.story_id or p_source->>'seasonId' is distinct from src.season_id or p_source->>'episodeId' is distinct from src.episode_id or p_source->>'sceneId' is distinct from src.scene_id or (p_source->>'updatedAt')::timestamptz is distinct from src.updated_at or p_source->'flags' is distinct from src.flags or (p_source->>'junhoScore')::integer is distinct from src.junho_score or (p_source->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_source->>'truthScore')::integer is distinct from src.truth_score or (p_source->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 ending:=replace(src.scene_id,'gothic_ep5_end_','');
 if src.flags->>'gothic_ending' is distinct from ending or p_origin->>'storyId' is distinct from 'house-of-black-roses' or p_origin->>'seasonId' is distinct from 'season-2' or p_origin->>'episodeId' is distinct from 'house-of-black-roses-s2-e1' or p_origin->>'sceneId' is distinct from 'br2e1_dispatch' or p_origin->'flags' is distinct from pg_catalog.jsonb_build_object('br2e1_s1_final',ending) or p_origin->'junhoScore' is distinct from '0'::jsonb or p_origin->'taeyunScore' is distinct from '0'::jsonb or p_origin->'truthScore' is distinct from '0'::jsonb or p_origin->'riskScore' is distinct from '0'::jsonb then return null;end if;
 insert into public.lumi_roses_s2_reader_state(player_id,source_updated_at,source_terminal,origin,current_state) values(p_player_id,src.updated_at,src.scene_id,p_origin,p_origin);
 return public.lumi_roses_s2_read(p_player_id);
end $$;
-- The signed Edge route computes the exact legal next state from the canonical graph; the store additionally guards immutable origin, monotone decision flags and scores, revision and current scene.
create function public.lumi_roses_s2_commit(p_player_id uuid,p_revision integer,p_scene text,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_next->>'storyId' is distinct from 'house-of-black-roses' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'house-of-black-roses-s2-e1' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or pg_catalog.jsonb_typeof(p_next->'junhoScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'taeyunScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'truthScore') is distinct from 'number' or pg_catalog.jsonb_typeof(p_next->'riskScore') is distinct from 'number' then return null;end if;
 update public.lumi_roses_s2_reader_state set current_state=p_next,revision=revision+1,updated_at=now()
 where player_id=p_player_id and revision=p_revision and current_state->>'sceneId'=p_scene and (p_next->'flags') @> (current_state->'flags')
 and (p_next->>'junhoScore')::integer between (current_state->>'junhoScore')::integer and (current_state->>'junhoScore')::integer+1
 and (p_next->>'taeyunScore')::integer between (current_state->>'taeyunScore')::integer and (current_state->>'taeyunScore')::integer+1
 and (p_next->>'truthScore')::integer between (current_state->>'truthScore')::integer and (current_state->>'truthScore')::integer+1
 and (p_next->>'riskScore')::integer between (current_state->>'riskScore')::integer and (current_state->>'riskScore')::integer+1
 and ((p_next->>'junhoScore')::integer-(current_state->>'junhoScore')::integer)+((p_next->>'taeyunScore')::integer-(current_state->>'taeyunScore')::integer)+((p_next->>'truthScore')::integer-(current_state->>'truthScore')::integer)+((p_next->>'riskScore')::integer-(current_state->>'riskScore')::integer)<=1;
 if not found then return null;end if;return public.lumi_roses_s2_read(p_player_id);
end $$;
revoke all on function public.lumi_roses_s2_read(uuid) from public,anon,authenticated;
revoke all on function public.lumi_roses_s2_start(uuid,jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.lumi_roses_s2_commit(uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_roses_s2_read(uuid) to service_role;
grant execute on function public.lumi_roses_s2_start(uuid,jsonb,jsonb) to service_role;
grant execute on function public.lumi_roses_s2_commit(uuid,integer,text,jsonb) to service_role;

-- Keep every existing pricing row unchanged. New season is not sale-ready and
-- receives no price until the owner sets it through the audited admin RPC.
alter table public.lumi_season_prices drop constraint lumi_season_prices_check;
alter table public.lumi_season_prices add constraint lumi_season_prices_story_season_check
 check ((season_id='season-1' and story_id in ('last-online','house-of-black-roses','memory-for-two','midnight-pulse')) or
 (season_id='season-2' and story_id in ('last-online','house-of-black-roses')));
insert into public.lumi_season_prices(story_id,season_id,price_stars) values ('house-of-black-roses','season-2',null);
