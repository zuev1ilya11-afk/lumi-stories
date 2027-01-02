-- Additive service-only Last Online S2 E5; held for authorized staged release.
-- E4 terminal ancestry, same existing S2 entitlement; no prices/payments and no historical changes.
begin;
create table public.lumi_last_online_s2_e5_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 previous jsonb not null,graph_sha text not null check(graph_sha='565fd3795b94e092235cf61b19944df146d700d4e335ca639619c3ebfd257d9d'),
 origin jsonb not null,current_state jsonb not null,revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_last_online_s2_e5_reader_state enable row level security;
revoke all on public.lumi_last_online_s2_e5_reader_state from public,anon,authenticated,service_role;
grant select,insert on public.lumi_last_online_s2_e5_reader_state to service_role;
grant update(current_state,revision,updated_at) on public.lumi_last_online_s2_e5_reader_state to service_role;
create function public.lumi_last_online_s2_e5_read(p_player_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; source jsonb;
begin
 if not public.lumi_last_online_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'previous',previous,'graphSha',graph_sha) into result from public.lumi_last_online_s2_e5_reader_state where player_id=p_player_id;
 if result is null then return null;end if;
 -- Prior read validates frozen chain, acquires entitlement and older ancestor share locks. Then lock exact immediate prior snapshot.
 source:=public.lumi_last_online_s2_e4_read(p_player_id);
 if source is null then raise exception 'INVALID_E5_FROZEN_ANCESTRY';end if;
 perform 1 from public.lumi_last_online_s2_e4_reader_state where player_id=p_player_id for share;
 if source is distinct from result->'previous' or public.lumi_last_online_s2_e4_read(p_player_id) is distinct from source then raise exception 'INVALID_E5_FROZEN_ANCESTRY';end if;
 return result;
end $$;
create function public.lumi_last_online_s2_e5_start(p_player_id uuid,p_previous jsonb,p_origin jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;src jsonb;
begin
 if p_graph_sha is distinct from '565fd3795b94e092235cf61b19944df146d700d4e335ca639619c3ebfd257d9d' or not public.lumi_last_online_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('last-online-s2-e5:'||p_player_id::text,0));
 existing:=public.lumi_last_online_s2_e5_read(p_player_id);if existing is not null then return existing;end if;
 src:=public.lumi_last_online_s2_e4_read(p_player_id);
 if src is null then return null;end if;
 perform 1 from public.lumi_last_online_s2_e4_reader_state where player_id=p_player_id for share;
 if src is distinct from public.lumi_last_online_s2_e4_read(p_player_id) or p_previous is distinct from src or src->>'graphSha' is distinct from '45322e0926760ca014a4a922c49098a8c33f40a32cc054ad0879c7617aeed4e5' or src->'current'->>'sceneId' is distinct from 's2e4_14' or src->'current'->>'storyId' is distinct from 'last-online' or src->'current'->>'seasonId' is distinct from 'season-2' or src->'current'->>'episodeId' is distinct from 'last-online-s2-e4' then return null;end if;
 if p_origin->>'episodeId' is distinct from 'last-online-s2-e5' or p_origin->>'sceneId' is distinct from 's2e5_01' or (p_origin-'sceneId'-'episodeId') is distinct from ((src->'current')-'sceneId'-'episodeId') then return null;end if;
 insert into public.lumi_last_online_s2_e5_reader_state(player_id,previous,origin,current_state,graph_sha) values(p_player_id,p_previous,p_origin,p_origin,p_graph_sha);
 return public.lumi_last_online_s2_e5_read(p_player_id);
end $$;
-- Independent immutable native graph guard: strict one-hop transition and exact flag effect.
-- The signed API still verifies full recursively frozen E4 ancestry and E5 revision/path.
create function public.lumi_last_online_s2_e5_edge_allowed(p_current jsonb,p_next jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare contract constant jsonb := $graph${"id":"last-online-s2-e5","startSceneId":"s2e5_01","scenes":[{"id":"s2e5_01","kind":"narrative","nextSceneId":"s2e5_02"},{"id":"s2e5_02","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e4_record","value":"chain"}],"nextSceneId":"s2e5_02_chain"},{"conditions":[{"kind":"flagEquals","flag":"s2e4_record","value":"compare"}],"nextSceneId":"s2e5_02_compare"},{"conditions":[{"kind":"flagEquals","flag":"s2e4_record","value":"request"}],"nextSceneId":"s2e5_02_request"}],"nextSceneId":"s2e5_02_request"},{"id":"s2e5_02_chain","kind":"narrative","nextSceneId":"s2e5_03"},{"id":"s2e5_02_compare","kind":"narrative","nextSceneId":"s2e5_03"},{"id":"s2e5_02_request","kind":"narrative","nextSceneId":"s2e5_03"},{"id":"s2e5_03","kind":"narrative","nextSceneId":"s2e5_04"},{"id":"s2e5_04","kind":"narrative","nextSceneId":"s2e5_05"},{"id":"s2e5_05","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e4_account","value":"rights"}],"nextSceneId":"s2e5_05_rights"},{"conditions":[{"kind":"flagEquals","flag":"s2e4_account","value":"versions"}],"nextSceneId":"s2e5_05_versions"},{"conditions":[{"kind":"flagEquals","flag":"s2e4_account","value":"record"}],"nextSceneId":"s2e5_05_record"}],"nextSceneId":"s2e5_05_record"},{"id":"s2e5_05_rights","kind":"narrative","nextSceneId":"s2e5_06"},{"id":"s2e5_05_versions","kind":"narrative","nextSceneId":"s2e5_06"},{"id":"s2e5_05_record","kind":"narrative","nextSceneId":"s2e5_06"},{"id":"s2e5_06","kind":"narrative","nextSceneId":"s2e5_07"},{"id":"s2e5_07","kind":"narrative","nextSceneId":"s2e5_08"},{"id":"s2e5_08","kind":"narrative","choices":[{"id":"s2e5_08_statement","nextSceneId":"s2e5_08_statement","effects":[{"kind":"setFlag","flag":"s2e5_correction","value":"statement"}]},{"id":"s2e5_08_comparison","nextSceneId":"s2e5_08_comparison","effects":[{"kind":"setFlag","flag":"s2e5_correction","value":"comparison"}]},{"id":"s2e5_08_minimal","nextSceneId":"s2e5_08_minimal","effects":[{"kind":"setFlag","flag":"s2e5_correction","value":"minimal"}]}]},{"id":"s2e5_08_statement","kind":"narrative","nextSceneId":"s2e5_09"},{"id":"s2e5_08_comparison","kind":"narrative","nextSceneId":"s2e5_09"},{"id":"s2e5_08_minimal","kind":"narrative","nextSceneId":"s2e5_09"},{"id":"s2e5_09","kind":"narrative","nextSceneId":"s2e5_10"},{"id":"s2e5_10","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e3_reply","value":"article"}],"nextSceneId":"s2e5_10_article"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_reply","value":"brief"}],"nextSceneId":"s2e5_10_brief"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_reply","value":"sealed"}],"nextSceneId":"s2e5_10_sealed"}],"nextSceneId":"s2e5_10_sealed"},{"id":"s2e5_10_article","kind":"narrative","nextSceneId":"s2e5_11"},{"id":"s2e5_10_brief","kind":"narrative","nextSceneId":"s2e5_11"},{"id":"s2e5_10_sealed","kind":"narrative","nextSceneId":"s2e5_11"},{"id":"s2e5_11","kind":"narrative","nextSceneId":"s2e5_12"},{"id":"s2e5_12","kind":"narrative","choices":[{"id":"s2e5_12_author","nextSceneId":"s2e5_12_author","effects":[{"kind":"setFlag","flag":"s2e5_future","value":"author"}]},{"id":"s2e5_12_mentor","nextSceneId":"s2e5_12_mentor","effects":[{"kind":"setFlag","flag":"s2e5_future","value":"mentor"}]},{"id":"s2e5_12_pause","nextSceneId":"s2e5_12_pause","effects":[{"kind":"setFlag","flag":"s2e5_future","value":"pause"}]}]},{"id":"s2e5_12_author","kind":"narrative","nextSceneId":"s2e5_13"},{"id":"s2e5_12_mentor","kind":"narrative","nextSceneId":"s2e5_13"},{"id":"s2e5_12_pause","kind":"narrative","nextSceneId":"s2e5_13"},{"id":"s2e5_13","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e2_han","value":"document"}],"nextSceneId":"s2e5_13_han_document"},{"conditions":[{"kind":"flagEquals","flag":"s2e2_han","value":"testimony"}],"nextSceneId":"s2e5_13_han_testimony"},{"conditions":[{"kind":"flagEquals","flag":"s2e2_han","value":"boundary"}],"nextSceneId":"s2e5_13_han_boundary"}],"nextSceneId":"s2e5_14"},{"id":"s2e5_14","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"ep5_ending","value":"junho"}],"nextSceneId":"s2e5_14_junho"},{"conditions":[{"kind":"flagEquals","flag":"ep5_ending","value":"taeyun"}],"nextSceneId":"s2e5_14_taeyun"},{"conditions":[{"kind":"flagEquals","flag":"ep5_ending","value":"self"}],"nextSceneId":"s2e5_14_self"},{"conditions":[{"kind":"flagEquals","flag":"s2_context_restored","value":"junho"}],"nextSceneId":"s2e5_14_junho"},{"conditions":[{"kind":"flagEquals","flag":"s2_context_restored","value":"taeyun"}],"nextSceneId":"s2e5_14_taeyun"},{"conditions":[{"kind":"flagEquals","flag":"s2_context_restored","value":"self"}],"nextSceneId":"s2e5_14_self"}],"nextSceneId":"s2e5_14_restore"},{"id":"s2e5_14_restore","kind":"narrative","choices":[{"id":"s2e5_14_restore_junho","nextSceneId":"s2e5_14_junho","effects":[{"kind":"setFlag","flag":"s2_context_restored","value":"junho"}]},{"id":"s2e5_14_restore_taeyun","nextSceneId":"s2e5_14_taeyun","effects":[{"kind":"setFlag","flag":"s2_context_restored","value":"taeyun"}]},{"id":"s2e5_14_restore_self","nextSceneId":"s2e5_14_self","effects":[{"kind":"setFlag","flag":"s2_context_restored","value":"self"}]}]},{"id":"s2e5_14_junho","kind":"narrative","nextSceneId":"s2e5_15_junho"},{"id":"s2e5_14_taeyun","kind":"narrative","nextSceneId":"s2e5_15_taeyun"},{"id":"s2e5_14_self","kind":"narrative","nextSceneId":"s2e5_15_self"},{"id":"s2e5_15_junho","kind":"terminal"},{"id":"s2e5_15_taeyun","kind":"terminal"},{"id":"s2e5_15_self","kind":"terminal"},{"id":"s2e5_13_han_document","kind":"narrative","nextSceneId":"s2e5_14"},{"id":"s2e5_13_han_testimony","kind":"narrative","nextSceneId":"s2e5_14"},{"id":"s2e5_13_han_boundary","kind":"narrative","nextSceneId":"s2e5_14"}]}$graph$::jsonb; scene jsonb; edge jsonb; condition jsonb; effect jsonb; candidate jsonb; enabled boolean; fallback text;
begin
 select v into scene from pg_catalog.jsonb_array_elements(contract->'scenes') v where v->>'id'=p_current->>'sceneId';
 if not found or scene->>'kind'='terminal' then return false;end if;
 if pg_catalog.jsonb_array_length(coalesce(scene->'choices','[]'::jsonb))>0 then
   for edge in select v from pg_catalog.jsonb_array_elements(scene->'choices') v loop
     enabled:=true;
     for condition in select v from pg_catalog.jsonb_array_elements(coalesce(edge->'conditions','[]'::jsonb)) v loop
       if condition->>'kind'<>'flagEquals' or p_current->'flags'->(condition->>'flag') is distinct from condition->'value' then enabled:=false;exit;end if;
     end loop;
     if enabled and edge->>'nextSceneId'=p_next->>'sceneId' then
       candidate:=p_current->'flags';
       for effect in select v from pg_catalog.jsonb_array_elements(coalesce(edge->'effects','[]'::jsonb)) v loop
         if effect->>'kind'<>'setFlag' or candidate ? (effect->>'flag') then return false;end if;
         candidate:=pg_catalog.jsonb_set(candidate,array[effect->>'flag'],effect->'value',true);
       end loop;
       if candidate=p_next->'flags' then return true;end if;
     end if;
   end loop;
   return false;
 end if;
 for edge in select v from pg_catalog.jsonb_array_elements(coalesce(scene->'transitions','[]'::jsonb)) v loop
   enabled:=true;
   for condition in select v from pg_catalog.jsonb_array_elements(coalesce(edge->'conditions','[]'::jsonb)) v loop
      if condition->>'kind'<>'flagEquals' or p_current->'flags'->(condition->>'flag') is distinct from condition->'value' then enabled:=false;exit;end if;
   end loop;
   if enabled then return edge->>'nextSceneId'=p_next->>'sceneId' and p_current->'flags'=p_next->'flags';end if;
 end loop;
 fallback:=scene->>'nextSceneId';return coalesce(fallback=p_next->>'sceneId' and p_current->'flags'=p_next->'flags',false);
end $$;
create function public.lumi_last_online_s2_e5_commit(p_player_id uuid,p_revision integer,p_current jsonb,p_next jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;
begin
 existing:=public.lumi_last_online_s2_e5_read(p_player_id);
 if existing is null or p_graph_sha is distinct from existing->>'graphSha' or p_revision is null or p_revision<0 or p_revision>=2147483647 then return null;end if;
 if p_next->>'storyId' is distinct from 'last-online' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'last-online-s2-e5' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' then return null;end if;
 update public.lumi_last_online_s2_e5_reader_state set current_state=p_next,revision=revision+1,updated_at=pg_catalog.clock_timestamp()
 where player_id=p_player_id and revision=p_revision and graph_sha=p_graph_sha and current_state=p_current and current_state->>'sceneId' not in ('s2e5_15_junho','s2e5_15_taeyun','s2e5_15_self')
 and (p_next->'flags') @> (current_state->'flags') and (p_next->'flags') @> (origin->'flags')
 and (p_next-'flags'-'sceneId')= (current_state-'flags'-'sceneId')
 and public.lumi_last_online_s2_e5_edge_allowed(current_state,p_next)

 and (select count(*) from pg_catalog.jsonb_object_keys(p_next->'flags') k where not (current_state->'flags') ? k)<=1
 and not exists(select 1 from pg_catalog.jsonb_each_text(p_next->'flags') as x(k,v) where not (current_state->'flags') ? x.k and not ((x.k='s2e5_correction' and x.v in ('statement','comparison','minimal')) or (x.k='s2e5_future' and x.v in ('author','mentor','pause')) or (x.k='s2_context_restored' and x.v in ('junho','taeyun','self'))));
 if not found then return null;end if;
 return public.lumi_last_online_s2_e5_read(p_player_id);
end $$;
create function public.lumi_last_online_s2_e5_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-last-online-s2-e5-v1'::text;$$;
revoke all on function public.lumi_last_online_s2_e5_read(uuid),public.lumi_last_online_s2_e5_start(uuid,jsonb,jsonb,text),public.lumi_last_online_s2_e5_commit(uuid,integer,jsonb,jsonb,text),public.lumi_last_online_s2_e5_readiness(),public.lumi_last_online_s2_e5_edge_allowed(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_last_online_s2_e5_read(uuid),public.lumi_last_online_s2_e5_start(uuid,jsonb,jsonb,text),public.lumi_last_online_s2_e5_commit(uuid,integer,jsonb,jsonb,text),public.lumi_last_online_s2_e5_readiness(),public.lumi_last_online_s2_e5_edge_allowed(jsonb,jsonb) to service_role;
commit;
