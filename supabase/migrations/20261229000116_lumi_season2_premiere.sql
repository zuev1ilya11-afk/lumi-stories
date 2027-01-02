-- Separate service-owned S2E1 preview progress. No updates/migrations of S1 or payment data.
create table public.lumi_s2_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 source_updated_at timestamptz not null,
 source_terminal text not null check(source_terminal in ('ep5_end_junho','ep5_end_taeyun','ep5_end_self')),
 origin jsonb not null,
 current_state jsonb not null,
 revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.lumi_s2_reader_state enable row level security;
revoke all on public.lumi_s2_reader_state from public,anon,authenticated;
grant select,insert,update on public.lumi_s2_reader_state to service_role;
create function public.lumi_s2_read(p_player_id uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision)
 from public.lumi_s2_reader_state where player_id=p_player_id;
$$;

-- Serialization covers absence of row; a source snapshot from the server-validated
-- canonical path is compared field-for-field with locked S1 progress.
create function public.lumi_s2_start(p_player_id uuid,p_source jsonb,p_origin jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype;
        existing jsonb;
        ending text;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('last-online:season-2:'||p_player_id::text,0));
 existing:=public.lumi_s2_read(p_player_id);
 if existing is not null then return existing;end if;
 -- Preserve but never trust any old unverified S2 row.
 if exists(select 1 from public.progress where player_id=p_player_id and story_id='last-online' and season_id='season-2') then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='last-online' and season_id='season-1' for update;
 if not found or src.episode_id<>'last-online-s1-e5' or src.scene_id not in ('ep5_end_junho','ep5_end_taeyun','ep5_end_self') then return null;end if;
 if p_source->>'playerId' is distinct from p_player_id::text or p_source->>'storyId' is distinct from src.story_id or p_source->>'seasonId' is distinct from src.season_id or
 p_source->>'episodeId' is distinct from src.episode_id or p_source->>'sceneId' is distinct from src.scene_id or
 (p_source->>'updatedAt')::timestamptz is distinct from src.updated_at or p_source->'flags' is distinct from src.flags or
 (p_source->>'junhoScore')::integer is distinct from src.junho_score or (p_source->>'taeyunScore')::integer is distinct from src.taeyun_score or
 (p_source->>'truthScore')::integer is distinct from src.truth_score or (p_source->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 ending:=replace(src.scene_id,'ep5_end_','');
 if p_origin->>'storyId' is distinct from 'last-online' or p_origin->>'seasonId' is distinct from 'season-2' or p_origin->>'episodeId' is distinct from 'last-online-s2-e1' or p_origin->>'sceneId' is distinct from 's2e1_01' or
 pg_catalog.jsonb_typeof(p_origin->'flags') is distinct from 'object' or p_origin->'flags'->>'ep5_ending' is distinct from ending or
 (src.flags ? 'ep5_ending' and src.flags->>'ep5_ending' is distinct from ending) or
 not (src.flags @> ((p_origin->'flags')-'ep5_ending')) or
 (p_origin->>'junhoScore')::integer is distinct from src.junho_score or (p_origin->>'taeyunScore')::integer is distinct from src.taeyun_score or
 (p_origin->>'truthScore')::integer is distinct from src.truth_score or (p_origin->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 insert into public.lumi_s2_reader_state(player_id,source_updated_at,source_terminal,origin,current_state)
 values(p_player_id,src.updated_at,src.scene_id,p_origin,p_origin);
 return public.lumi_s2_read(p_player_id);
end
$$;

-- Only the signed server route supplies next state, computed from the exact graph.
-- Revision CAS prevents a stale request, duplicate tap or second device replaying a choice.
create function public.lumi_s2_commit(p_player_id uuid,p_revision integer,p_scene text,p_next jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_next->>'storyId' is distinct from 'last-online' or p_next->>'seasonId' is distinct from 'season-2' or
 p_next->>'episodeId' is distinct from 'last-online-s2-e1' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' then return null;end if;
 update public.lumi_s2_reader_state
 set current_state=p_next,revision=revision+1,updated_at=now()
 where player_id=p_player_id and revision=p_revision and current_state->>'sceneId'=p_scene
 and (p_next->'flags') @> (origin->'flags')
 and p_next->'junhoScore'=origin->'junhoScore' and p_next->'taeyunScore'=origin->'taeyunScore'
 and p_next->'truthScore'=origin->'truthScore' and p_next->'riskScore'=origin->'riskScore';
 if not found then return null;end if;
 return public.lumi_s2_read(p_player_id);
end
$$;
revoke all on function public.lumi_s2_read(uuid) from public,anon,authenticated;
revoke all on function public.lumi_s2_start(uuid,jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.lumi_s2_commit(uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_s2_read(uuid) to service_role;
grant execute on function public.lumi_s2_start(uuid,jsonb,jsonb) to service_role;
grant execute on function public.lumi_s2_commit(uuid,integer,text,jsonb) to service_role;
