-- Additive service-only Last Online S2 E4; held for authorized staged release.
-- E3 terminal ancestry, same existing S2 entitlement; no prices/payments and no historical changes.
begin;
create table public.lumi_last_online_s2_e4_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 previous jsonb not null,graph_sha text not null check(graph_sha='45322e0926760ca014a4a922c49098a8c33f40a32cc054ad0879c7617aeed4e5'),
 origin jsonb not null,current_state jsonb not null,revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_last_online_s2_e4_reader_state enable row level security;
revoke all on public.lumi_last_online_s2_e4_reader_state from public,anon,authenticated,service_role;
grant select,insert on public.lumi_last_online_s2_e4_reader_state to service_role;
grant update(current_state,revision,updated_at) on public.lumi_last_online_s2_e4_reader_state to service_role;
create function public.lumi_last_online_s2_e4_read(p_player_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; source jsonb;
begin
 if not public.lumi_last_online_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'previous',previous,'graphSha',graph_sha) into result from public.lumi_last_online_s2_e4_reader_state where player_id=p_player_id;
 if result is null then return null;end if;
 -- Prior read validates frozen chain, acquires entitlement and older ancestor share locks. Then lock exact immediate prior snapshot.
 source:=public.lumi_last_online_s2_e3_read(p_player_id);
 if source is null then raise exception 'INVALID_E4_FROZEN_ANCESTRY';end if;
 perform 1 from public.lumi_last_online_s2_e3_reader_state where player_id=p_player_id for share;
 if source is distinct from result->'previous' or public.lumi_last_online_s2_e3_read(p_player_id) is distinct from source then raise exception 'INVALID_E4_FROZEN_ANCESTRY';end if;
 return result;
end $$;
create function public.lumi_last_online_s2_e4_start(p_player_id uuid,p_previous jsonb,p_origin jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;src jsonb;
begin
 if p_graph_sha is distinct from '45322e0926760ca014a4a922c49098a8c33f40a32cc054ad0879c7617aeed4e5' or not public.lumi_last_online_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('last-online-s2-e4:'||p_player_id::text,0));
 existing:=public.lumi_last_online_s2_e4_read(p_player_id);if existing is not null then return existing;end if;
 src:=public.lumi_last_online_s2_e3_read(p_player_id);
 if src is null then return null;end if;
 perform 1 from public.lumi_last_online_s2_e3_reader_state where player_id=p_player_id for share;
 if src is distinct from public.lumi_last_online_s2_e3_read(p_player_id) or p_previous is distinct from src or src->>'graphSha' is distinct from '5abca99cbadfbaf51090650d13e4b05def46f4400e1798385ff6167865d16e4b' or src->'current'->>'sceneId' is distinct from 's2e3_30' or src->'current'->>'storyId' is distinct from 'last-online' or src->'current'->>'seasonId' is distinct from 'season-2' or src->'current'->>'episodeId' is distinct from 'last-online-s2-e3' then return null;end if;
 if p_origin->>'episodeId' is distinct from 'last-online-s2-e4' or p_origin->>'sceneId' is distinct from 's2e4_01' or (p_origin-'sceneId'-'episodeId') is distinct from ((src->'current')-'sceneId'-'episodeId') then return null;end if;
 insert into public.lumi_last_online_s2_e4_reader_state(player_id,previous,origin,current_state,graph_sha) values(p_player_id,p_previous,p_origin,p_origin,p_graph_sha);
 return public.lumi_last_online_s2_e4_read(p_player_id);
end $$;
-- Independent immutable native graph guard: strict one-hop transition and exact flag effect.
-- The signed API still verifies full recursively frozen E3 ancestry and E4 revision/path.
create function public.lumi_last_online_s2_e4_edge_allowed(p_current jsonb,p_next jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare contract constant jsonb := $graph${"id":"last-online-s2-e4","startSceneId":"s2e4_01","scenes":[{"id":"s2e4_01","kind":"narrative","nextSceneId":"s2e4_02"},{"id":"s2e4_02","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e3_witness","value":"legal"}],"nextSceneId":"s2e4_02_legal"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_witness","value":"director"}],"nextSceneId":"s2e4_02_director"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_witness","value":"consent"}],"nextSceneId":"s2e4_02_consent"}],"nextSceneId":"s2e4_02_consent"},{"id":"s2e4_02_legal","kind":"narrative","nextSceneId":"s2e4_03"},{"id":"s2e4_02_director","kind":"narrative","nextSceneId":"s2e4_03"},{"id":"s2e4_02_consent","kind":"narrative","nextSceneId":"s2e4_03"},{"id":"s2e4_03","kind":"narrative","nextSceneId":"s2e4_04"},{"id":"s2e4_04","kind":"narrative","nextSceneId":"s2e4_05"},{"id":"s2e4_05","kind":"narrative","choices":[{"id":"s2e4_05_chain","nextSceneId":"s2e4_05_chain","effects":[{"kind":"setFlag","flag":"s2e4_record","value":"chain"}]},{"id":"s2e4_05_compare","nextSceneId":"s2e4_05_compare","effects":[{"kind":"setFlag","flag":"s2e4_record","value":"compare"}]},{"id":"s2e4_05_request","nextSceneId":"s2e4_05_request","effects":[{"kind":"setFlag","flag":"s2e4_record","value":"request"}]}]},{"id":"s2e4_05_chain","kind":"narrative","nextSceneId":"s2e4_06"},{"id":"s2e4_05_compare","kind":"narrative","nextSceneId":"s2e4_06"},{"id":"s2e4_05_request","kind":"narrative","nextSceneId":"s2e4_06"},{"id":"s2e4_06","kind":"narrative","nextSceneId":"s2e4_07"},{"id":"s2e4_07","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e3_reply","value":"article"}],"nextSceneId":"s2e4_07_article"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_reply","value":"brief"}],"nextSceneId":"s2e4_07_brief"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_reply","value":"sealed"}],"nextSceneId":"s2e4_07_sealed"}],"nextSceneId":"s2e4_07_sealed"},{"id":"s2e4_07_article","kind":"narrative","nextSceneId":"s2e4_08"},{"id":"s2e4_07_brief","kind":"narrative","nextSceneId":"s2e4_08"},{"id":"s2e4_07_sealed","kind":"narrative","nextSceneId":"s2e4_08"},{"id":"s2e4_08","kind":"narrative","nextSceneId":"s2e4_09"},{"id":"s2e4_09","kind":"narrative","choices":[{"id":"s2e4_09_rights","nextSceneId":"s2e4_09_rights","effects":[{"kind":"setFlag","flag":"s2e4_account","value":"rights"}]},{"id":"s2e4_09_versions","nextSceneId":"s2e4_09_versions","effects":[{"kind":"setFlag","flag":"s2e4_account","value":"versions"}]},{"id":"s2e4_09_record","nextSceneId":"s2e4_09_record","effects":[{"kind":"setFlag","flag":"s2e4_account","value":"record"}]}]},{"id":"s2e4_09_rights","kind":"narrative","nextSceneId":"s2e4_10"},{"id":"s2e4_09_versions","kind":"narrative","nextSceneId":"s2e4_10"},{"id":"s2e4_09_record","kind":"narrative","nextSceneId":"s2e4_10"},{"id":"s2e4_10","kind":"narrative","nextSceneId":"s2e4_11"},{"id":"s2e4_11","kind":"narrative","nextSceneId":"s2e4_12"},{"id":"s2e4_12","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"ep5_ending","value":"junho"}],"nextSceneId":"s2e4_12_junho"},{"conditions":[{"kind":"flagEquals","flag":"ep5_ending","value":"taeyun"}],"nextSceneId":"s2e4_12_taeyun"},{"conditions":[{"kind":"flagEquals","flag":"ep5_ending","value":"self"}],"nextSceneId":"s2e4_12_self"},{"conditions":[{"kind":"flagEquals","flag":"s2_context_restored","value":"junho"}],"nextSceneId":"s2e4_12_junho"},{"conditions":[{"kind":"flagEquals","flag":"s2_context_restored","value":"taeyun"}],"nextSceneId":"s2e4_12_taeyun"},{"conditions":[{"kind":"flagEquals","flag":"s2_context_restored","value":"self"}],"nextSceneId":"s2e4_12_self"}],"nextSceneId":"s2e4_12_restore"},{"id":"s2e4_12_restore","kind":"narrative","choices":[{"id":"s2e4_12_restore_junho","nextSceneId":"s2e4_12_junho","effects":[{"kind":"setFlag","flag":"s2_context_restored","value":"junho"}]},{"id":"s2e4_12_restore_taeyun","nextSceneId":"s2e4_12_taeyun","effects":[{"kind":"setFlag","flag":"s2_context_restored","value":"taeyun"}]},{"id":"s2e4_12_restore_self","nextSceneId":"s2e4_12_self","effects":[{"kind":"setFlag","flag":"s2_context_restored","value":"self"}]}]},{"id":"s2e4_12_junho","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"shared"}],"nextSceneId":"s2e4_12_junho_shared"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"space"}],"nextSceneId":"s2e4_12_junho_space"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"honest"}],"nextSceneId":"s2e4_12_junho_honest"}],"nextSceneId":"s2e4_13"},{"id":"s2e4_12_taeyun","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"shared"}],"nextSceneId":"s2e4_12_taeyun_shared"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"space"}],"nextSceneId":"s2e4_12_taeyun_space"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"honest"}],"nextSceneId":"s2e4_12_taeyun_honest"}],"nextSceneId":"s2e4_13"},{"id":"s2e4_12_self","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"shared"}],"nextSceneId":"s2e4_12_self_shared"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"space"}],"nextSceneId":"s2e4_12_self_space"},{"conditions":[{"kind":"flagEquals","flag":"s2e3_trust","value":"honest"}],"nextSceneId":"s2e4_12_self_honest"}],"nextSceneId":"s2e4_13"},{"id":"s2e4_13","kind":"narrative","nextSceneId":"s2e4_14"},{"id":"s2e4_14","kind":"terminal"},{"id":"s2e4_12_junho_shared","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_junho_space","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_junho_honest","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_taeyun_shared","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_taeyun_space","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_taeyun_honest","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_self_shared","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_self_space","kind":"narrative","nextSceneId":"s2e4_13"},{"id":"s2e4_12_self_honest","kind":"narrative","nextSceneId":"s2e4_13"}]}$graph$::jsonb; scene jsonb; edge jsonb; condition jsonb; effect jsonb; candidate jsonb; enabled boolean; fallback text;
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
create function public.lumi_last_online_s2_e4_commit(p_player_id uuid,p_revision integer,p_current jsonb,p_next jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;
begin
 existing:=public.lumi_last_online_s2_e4_read(p_player_id);
 if existing is null or p_graph_sha is distinct from existing->>'graphSha' or p_revision is null or p_revision<0 or p_revision>=2147483647 then return null;end if;
 if p_next->>'storyId' is distinct from 'last-online' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'last-online-s2-e4' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' then return null;end if;
 update public.lumi_last_online_s2_e4_reader_state set current_state=p_next,revision=revision+1,updated_at=pg_catalog.clock_timestamp()
 where player_id=p_player_id and revision=p_revision and graph_sha=p_graph_sha and current_state=p_current and current_state->>'sceneId'<>'s2e4_14'
 and (p_next->'flags') @> (current_state->'flags') and (p_next->'flags') @> (origin->'flags')
 and (p_next-'flags'-'sceneId')= (current_state-'flags'-'sceneId')
 and public.lumi_last_online_s2_e4_edge_allowed(current_state,p_next)

 and (select count(*) from pg_catalog.jsonb_object_keys(p_next->'flags') k where not (current_state->'flags') ? k)<=1
 and not exists(select 1 from pg_catalog.jsonb_each_text(p_next->'flags') as x(k,v) where not (current_state->'flags') ? x.k and not ((x.k='s2e4_record' and x.v in ('chain','compare','request')) or (x.k='s2e4_account' and x.v in ('rights','versions','record')) or (x.k='s2_context_restored' and x.v in ('junho','taeyun','self'))));
 if not found then return null;end if;
 return public.lumi_last_online_s2_e4_read(p_player_id);
end $$;
create function public.lumi_last_online_s2_e4_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-last-online-s2-e4-v1'::text;$$;
revoke all on function public.lumi_last_online_s2_e4_read(uuid),public.lumi_last_online_s2_e4_start(uuid,jsonb,jsonb,text),public.lumi_last_online_s2_e4_commit(uuid,integer,jsonb,jsonb,text),public.lumi_last_online_s2_e4_readiness(),public.lumi_last_online_s2_e4_edge_allowed(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_last_online_s2_e4_read(uuid),public.lumi_last_online_s2_e4_start(uuid,jsonb,jsonb,text),public.lumi_last_online_s2_e4_commit(uuid,integer,jsonb,jsonb,text),public.lumi_last_online_s2_e4_readiness(),public.lumi_last_online_s2_e4_edge_allowed(jsonb,jsonb) to service_role;
commit;
