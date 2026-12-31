-- HOLD: additive private E5 only; no production action authorized.
-- E4 terminal ancestry, same existing S2 entitlement; no prices/payments and no historical changes.
begin;
create table public.lumi_roses_s2_e5_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 previous jsonb not null,graph_sha text not null check(graph_sha='d40624ca569f76ecd83be811c73d25e8b82964a13b43353686f943153fe620b8'),
 origin jsonb not null,current_state jsonb not null,revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_roses_s2_e5_reader_state enable row level security;
revoke all on public.lumi_roses_s2_e5_reader_state from public,anon,authenticated,service_role;
grant select,insert on public.lumi_roses_s2_e5_reader_state to service_role;
grant update(current_state,revision,updated_at) on public.lumi_roses_s2_e5_reader_state to service_role;
create function public.lumi_roses_s2_e5_read(p_player_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; source jsonb;
begin
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'previous',previous,'graphSha',graph_sha) into result from public.lumi_roses_s2_e5_reader_state where player_id=p_player_id;
 if result is null then return null;end if;
 -- Prior read validates frozen chain, acquires entitlement and older ancestor share locks. Then lock exact immediate prior snapshot.
 source:=public.lumi_roses_s2_e4_read(p_player_id);
 if source is null then raise exception 'INVALID_E5_FROZEN_ANCESTRY';end if;
 perform 1 from public.lumi_roses_s2_e4_reader_state where player_id=p_player_id for share;
 if source is distinct from result->'previous' or public.lumi_roses_s2_e4_read(p_player_id) is distinct from source then raise exception 'INVALID_E5_FROZEN_ANCESTRY';end if;
 return result;
end $$;
create function public.lumi_roses_s2_e5_start(p_player_id uuid,p_previous jsonb,p_origin jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;src jsonb;
begin
 if p_graph_sha is distinct from 'd40624ca569f76ecd83be811c73d25e8b82964a13b43353686f943153fe620b8' or not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('roses-s2-e5:'||p_player_id::text,0));
 existing:=public.lumi_roses_s2_e5_read(p_player_id);if existing is not null then return existing;end if;
 src:=public.lumi_roses_s2_e4_read(p_player_id);
 if src is null then return null;end if;
 perform 1 from public.lumi_roses_s2_e4_reader_state where player_id=p_player_id for share;
 if src is distinct from public.lumi_roses_s2_e4_read(p_player_id) or p_previous is distinct from src or src->>'graphSha' is distinct from '3de02d6445f6062bec37654bd2994c47fd096287d377748f58a18d395c62fe9a' or src->'current'->>'sceneId' is distinct from 'br2e4_end' or src->'current'->>'storyId' is distinct from 'house-of-black-roses' or src->'current'->>'seasonId' is distinct from 'season-2' or src->'current'->>'episodeId' is distinct from 'house-of-black-roses-s2-e4' then return null;end if;
 if p_origin->>'episodeId' is distinct from 'house-of-black-roses-s2-e5' or p_origin->>'sceneId' is distinct from 'br2e5_start' or (p_origin-'sceneId'-'episodeId') is distinct from ((src->'current')-'sceneId'-'episodeId') then return null;end if;
 insert into public.lumi_roses_s2_e5_reader_state(player_id,previous,origin,current_state,graph_sha) values(p_player_id,p_previous,p_origin,p_origin,p_graph_sha);
 return public.lumi_roses_s2_e5_read(p_player_id);
end $$;
-- Independent immutable native graph guard: strict one-hop transition and exact flag effect.
-- The signed API still verifies full recursively frozen E4 ancestry and E5 revision/path.
create function public.lumi_roses_s2_e5_edge_allowed(p_current jsonb,p_next jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare contract constant jsonb := $graph${"id":"house-of-black-roses-s2-e5","startSceneId":"br2e5_start","scenes":[{"id":"br2e5_start","kind":"narrative","nextSceneId":"br2e5_verify"},{"id":"br2e5_verify","kind":"narrative","nextSceneId":"br2e5_evidence_gate"},{"id":"br2e5_evidence_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_evidence_copy","conditions":[{"kind":"flagEquals","flag":"br2e3_evidence","value":"copy"}]},{"nextSceneId":"br2e5_evidence_remove","conditions":[{"kind":"flagEquals","flag":"br2e3_evidence","value":"remove"}]}],"nextSceneId":"br2e5_evidence_leave"},{"id":"br2e5_evidence_copy","kind":"narrative","nextSceneId":"br2e5_proof_gate"},{"id":"br2e5_evidence_remove","kind":"narrative","nextSceneId":"br2e5_proof_gate"},{"id":"br2e5_evidence_leave","kind":"narrative","nextSceneId":"br2e5_proof_gate"},{"id":"br2e5_proof_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_proof_clock","conditions":[{"kind":"flagEquals","flag":"br2e4_investigation","value":"clock"}]}],"nextSceneId":"br2e5_proof_order"},{"id":"br2e5_proof_clock","kind":"narrative","nextSceneId":"br2e5_support_gate"},{"id":"br2e5_proof_order","kind":"narrative","nextSceneId":"br2e5_support_gate"},{"id":"br2e5_support_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_support_adrian_romantic","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"adrian"},{"kind":"flagEquals","flag":"br2e4_boundary","value":"romantic"}]},{"nextSceneId":"br2e5_support_lucian_romantic","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"lucian"},{"kind":"flagEquals","flag":"br2e4_boundary","value":"romantic"}]},{"nextSceneId":"br2e5_support_adrian_friend","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"adrian"}]},{"nextSceneId":"br2e5_support_lucian_friend","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"lucian"}]}],"nextSceneId":"br2e5_support_independent"},{"id":"br2e5_support_adrian_romantic","kind":"narrative","nextSceneId":"br2e5_plan"},{"id":"br2e5_support_adrian_friend","kind":"narrative","nextSceneId":"br2e5_plan"},{"id":"br2e5_support_lucian_romantic","kind":"narrative","nextSceneId":"br2e5_plan"},{"id":"br2e5_support_lucian_friend","kind":"narrative","nextSceneId":"br2e5_plan"},{"id":"br2e5_support_independent","kind":"narrative","nextSceneId":"br2e5_plan"},{"id":"br2e5_plan","kind":"narrative","nextSceneId":"br2e5_witness_choice"},{"id":"br2e5_witness_choice","kind":"narrative","choices":[{"id":"br2e5_witness_inside","nextSceneId":"br2e5_inside","effects":[{"kind":"setFlag","flag":"br2e5_witness_plan","value":"inside"}]},{"id":"br2e5_witness_outside","nextSceneId":"br2e5_outside","effects":[{"kind":"setFlag","flag":"br2e5_witness_plan","value":"outside"}]}]},{"id":"br2e5_inside","kind":"narrative","nextSceneId":"br2e5_enter"},{"id":"br2e5_outside","kind":"narrative","nextSceneId":"br2e5_enter"},{"id":"br2e5_enter","kind":"narrative","nextSceneId":"br2e5_echo"},{"id":"br2e5_echo","kind":"narrative","nextSceneId":"br2e5_clock"},{"id":"br2e5_clock","kind":"narrative","nextSceneId":"br2e5_second"},{"id":"br2e5_second","kind":"narrative","nextSceneId":"br2e5_witness_moment_gate"},{"id":"br2e5_witness_moment_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_witness_close","conditions":[{"kind":"flagEquals","flag":"br2e5_witness_plan","value":"inside"}]}],"nextSceneId":"br2e5_witness_remote"},{"id":"br2e5_witness_close","kind":"narrative","nextSceneId":"br2e5_power_offer"},{"id":"br2e5_witness_remote","kind":"narrative","nextSceneId":"br2e5_power_offer"},{"id":"br2e5_power_offer","kind":"narrative","nextSceneId":"br2e5_options"},{"id":"br2e5_options","kind":"narrative","choices":[{"id":"br2e5_release_all","nextSceneId":"br2e5_release_all","effects":[{"kind":"setFlag","flag":"br2e5_resolution","value":"release"}]},{"id":"br2e5_seal","nextSceneId":"br2e5_seal","effects":[{"kind":"setFlag","flag":"br2e5_resolution","value":"seal"}]},{"id":"br2e5_free_current","nextSceneId":"br2e5_free_current","effects":[{"kind":"setFlag","flag":"br2e5_resolution","value":"current"}]},{"id":"br2e5_take_power","nextSceneId":"br2e5_power_claim","effects":[{"kind":"setFlag","flag":"br2e5_resolution","value":"power"}]}]},{"id":"br2e5_release_all","kind":"narrative","nextSceneId":"br2e5_release_after"},{"id":"br2e5_release_after","kind":"narrative","nextSceneId":"br2e5_public_gate"},{"id":"br2e5_seal","kind":"narrative","nextSceneId":"br2e5_seal_after"},{"id":"br2e5_seal_after","kind":"narrative","nextSceneId":"br2e5_public_gate"},{"id":"br2e5_free_current","kind":"narrative","nextSceneId":"br2e5_current_after"},{"id":"br2e5_current_after","kind":"narrative","nextSceneId":"br2e5_public_gate"},{"id":"br2e5_public_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_public_copies","conditions":[{"kind":"flagEquals","flag":"br2e3_evidence","value":"copy"}]},{"nextSceneId":"br2e5_public_form","conditions":[{"kind":"flagEquals","flag":"br2e3_evidence","value":"remove"}]}],"nextSceneId":"br2e5_public_limited"},{"id":"br2e5_public_copies","kind":"narrative","nextSceneId":"br2e5_relationship_gate"},{"id":"br2e5_public_form","kind":"narrative","nextSceneId":"br2e5_relationship_gate"},{"id":"br2e5_public_limited","kind":"narrative","nextSceneId":"br2e5_relationship_gate"},{"id":"br2e5_relationship_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_epilogue_adrian_romance","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"adrian"},{"kind":"flagEquals","flag":"br2e4_boundary","value":"romantic"}]},{"nextSceneId":"br2e5_epilogue_lucian_romance","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"lucian"},{"kind":"flagEquals","flag":"br2e4_boundary","value":"romantic"}]},{"nextSceneId":"br2e5_epilogue_adrian_friend","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"adrian"}]},{"nextSceneId":"br2e5_epilogue_lucian_friend","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"lucian"}]}],"nextSceneId":"br2e5_epilogue_independent"},{"id":"br2e5_epilogue_adrian_romance","kind":"narrative","choices":[{"id":"br2e5_adrian_continue","nextSceneId":"br2e5_end_adrian","effects":[{"kind":"setFlag","flag":"br2e5_relationship_end","value":"adrian"}]},{"id":"br2e5_adrian_pause","nextSceneId":"br2e5_end_pause","effects":[{"kind":"setFlag","flag":"br2e5_relationship_end","value":"pause"}]}]},{"id":"br2e5_epilogue_lucian_romance","kind":"narrative","choices":[{"id":"br2e5_lucian_continue","nextSceneId":"br2e5_end_lucian","effects":[{"kind":"setFlag","flag":"br2e5_relationship_end","value":"lucian"}]},{"id":"br2e5_lucian_pause","nextSceneId":"br2e5_end_pause","effects":[{"kind":"setFlag","flag":"br2e5_relationship_end","value":"pause"}]}]},{"id":"br2e5_epilogue_adrian_friend","kind":"narrative","nextSceneId":"br2e5_epilogue_independent"},{"id":"br2e5_epilogue_lucian_friend","kind":"narrative","nextSceneId":"br2e5_epilogue_independent"},{"id":"br2e5_end_adrian","kind":"narrative","nextSceneId":"br2e5_final_gate"},{"id":"br2e5_end_lucian","kind":"narrative","nextSceneId":"br2e5_final_gate"},{"id":"br2e5_end_pause","kind":"narrative","nextSceneId":"br2e5_final_gate"},{"id":"br2e5_epilogue_independent","kind":"narrative","nextSceneId":"br2e5_final_gate"},{"id":"br2e5_final_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e5_end_release","conditions":[{"kind":"flagEquals","flag":"br2e5_resolution","value":"release"}]},{"nextSceneId":"br2e5_end_seal","conditions":[{"kind":"flagEquals","flag":"br2e5_resolution","value":"seal"}]}],"nextSceneId":"br2e5_end_current"},{"id":"br2e5_end_release","kind":"narrative","nextSceneId":"br2e5_end"},{"id":"br2e5_end_seal","kind":"narrative","nextSceneId":"br2e5_end"},{"id":"br2e5_end_current","kind":"narrative","nextSceneId":"br2e5_end"},{"id":"br2e5_end","kind":"terminal"},{"id":"br2e5_power_claim","kind":"narrative","transitions":[{"nextSceneId":"br2e5_power_return","conditions":[{"kind":"flagEquals","flag":"br2e1_s1_final","value":"house"}]}],"nextSceneId":"br2e5_power_first"},{"id":"br2e5_power_return","kind":"narrative","nextSceneId":"br2e5_power_cost"},{"id":"br2e5_power_first","kind":"narrative","nextSceneId":"br2e5_power_cost"},{"id":"br2e5_power_cost","kind":"narrative","nextSceneId":"br2e5_power_witness"},{"id":"br2e5_power_witness","kind":"narrative","transitions":[{"nextSceneId":"br2e5_power_adrian","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"adrian"},{"kind":"flagEquals","flag":"br2e4_boundary","value":"romantic"}]},{"nextSceneId":"br2e5_power_lucian","conditions":[{"kind":"flagEquals","flag":"br2e4_relationship","value":"lucian"},{"kind":"flagEquals","flag":"br2e4_boundary","value":"romantic"}]}],"nextSceneId":"br2e5_power_independent"},{"id":"br2e5_power_adrian","kind":"narrative","nextSceneId":"br2e5_end_power"},{"id":"br2e5_power_lucian","kind":"narrative","nextSceneId":"br2e5_end_power"},{"id":"br2e5_power_independent","kind":"narrative","nextSceneId":"br2e5_end_power"},{"id":"br2e5_end_power","kind":"terminal"}]}$graph$::jsonb; scene jsonb; edge jsonb; condition jsonb; effect jsonb; candidate jsonb; enabled boolean; fallback text;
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
create function public.lumi_roses_s2_e5_commit(p_player_id uuid,p_revision integer,p_current jsonb,p_next jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;
begin
 existing:=public.lumi_roses_s2_e5_read(p_player_id);
 if existing is null or p_graph_sha is distinct from existing->>'graphSha' or p_revision is null or p_revision<0 or p_revision>=2147483647 then return null;end if;
 if p_next->>'storyId' is distinct from 'house-of-black-roses' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'house-of-black-roses-s2-e5' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' then return null;end if;
 update public.lumi_roses_s2_e5_reader_state set current_state=p_next,revision=revision+1,updated_at=pg_catalog.clock_timestamp()
 where player_id=p_player_id and revision=p_revision and graph_sha=p_graph_sha and current_state=p_current and current_state->>'sceneId' not in ('br2e5_end','br2e5_end_power')
 and (p_next->'flags') @> (current_state->'flags') and (p_next->'flags') @> (origin->'flags')
 and (p_next-'flags'-'sceneId')= (current_state-'flags'-'sceneId')
 and public.lumi_roses_s2_e5_edge_allowed(current_state,p_next)

 and (select count(*) from pg_catalog.jsonb_object_keys(p_next->'flags') k where not (current_state->'flags') ? k)<=1
 and not exists(select 1 from pg_catalog.jsonb_each_text(p_next->'flags') as x(k,v) where not (current_state->'flags') ? x.k and not ((x.k='br2e5_witness_plan' and x.v in ('inside','outside')) or (x.k='br2e5_resolution' and x.v in ('release','seal','current','power')) or (x.k='br2e5_relationship_end' and x.v in ('adrian','lucian','pause'))));
 if not found then return null;end if;
 return public.lumi_roses_s2_e5_read(p_player_id);
end $$;
create function public.lumi_roses_s2_e5_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-roses-s2-e5-v2'::text;$$;
revoke all on function public.lumi_roses_s2_e5_read(uuid),public.lumi_roses_s2_e5_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e5_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e5_readiness(),public.lumi_roses_s2_e5_edge_allowed(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_roses_s2_e5_read(uuid),public.lumi_roses_s2_e5_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e5_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e5_readiness(),public.lumi_roses_s2_e5_edge_allowed(jsonb,jsonb) to service_role;
commit;
