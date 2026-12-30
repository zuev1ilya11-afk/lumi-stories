-- HOLD. Proposed additive private canonical E4 only. No production migration timestamp assigned.
-- E3 terminal ancestry, same existing S2 entitlement; no prices/payments and no historical changes.
begin;
create table public.lumi_roses_s2_e4_reader_state (
 player_id uuid primary key references public.players(id) on delete cascade,
 previous jsonb not null,graph_sha text not null check(graph_sha='3de02d6445f6062bec37654bd2994c47fd096287d377748f58a18d395c62fe9a'),
 origin jsonb not null,current_state jsonb not null,revision integer not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.lumi_roses_s2_e4_reader_state enable row level security;
revoke all on public.lumi_roses_s2_e4_reader_state from public,anon,authenticated,service_role;
grant select,insert on public.lumi_roses_s2_e4_reader_state to service_role;
grant update(current_state,revision,updated_at) on public.lumi_roses_s2_e4_reader_state to service_role;
create function public.lumi_roses_s2_e4_read(p_player_id uuid) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; source jsonb;
begin
 if not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 select pg_catalog.jsonb_build_object('origin',origin,'current',current_state,'revision',revision,'previous',previous,'graphSha',graph_sha) into result from public.lumi_roses_s2_e4_reader_state where player_id=p_player_id;
 if result is null then return null;end if;
 -- Prior read validates frozen chain, acquires entitlement and older ancestor share locks. Then lock exact immediate prior snapshot.
 source:=public.lumi_roses_s2_e3_read(p_player_id);
 if source is null then raise exception 'INVALID_E4_FROZEN_ANCESTRY';end if;
 perform 1 from public.lumi_roses_s2_e3_reader_state where player_id=p_player_id for share;
 if source is distinct from result->'previous' or public.lumi_roses_s2_e3_read(p_player_id) is distinct from source then raise exception 'INVALID_E4_FROZEN_ANCESTRY';end if;
 return result;
end $$;
create function public.lumi_roses_s2_e4_start(p_player_id uuid,p_previous jsonb,p_origin jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;src jsonb;
begin
 if p_graph_sha is distinct from '3de02d6445f6062bec37654bd2994c47fd096287d377748f58a18d395c62fe9a' or not public.lumi_roses_s2_e2_lock_entitlement(p_player_id) then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('roses-s2-e4:'||p_player_id::text,0));
 existing:=public.lumi_roses_s2_e4_read(p_player_id);if existing is not null then return existing;end if;
 src:=public.lumi_roses_s2_e3_read(p_player_id);
 if src is null then return null;end if;
 perform 1 from public.lumi_roses_s2_e3_reader_state where player_id=p_player_id for share;
 if src is distinct from public.lumi_roses_s2_e3_read(p_player_id) or p_previous is distinct from src or src->>'graphSha' is distinct from '8ac854ec0597da5f30837f47c1c147a573706867450d5b3859da90a63f098a96' or src->'current'->>'sceneId' is distinct from 'br2e3_end' or src->'current'->>'storyId' is distinct from 'house-of-black-roses' or src->'current'->>'seasonId' is distinct from 'season-2' or src->'current'->>'episodeId' is distinct from 'house-of-black-roses-s2-e3' then return null;end if;
 if p_origin->>'episodeId' is distinct from 'house-of-black-roses-s2-e4' or p_origin->>'sceneId' is distinct from 'br2e4_start' or (p_origin-'sceneId'-'episodeId') is distinct from ((src->'current')-'sceneId'-'episodeId') then return null;end if;
 insert into public.lumi_roses_s2_e4_reader_state(player_id,previous,origin,current_state,graph_sha) values(p_player_id,p_previous,p_origin,p_origin,p_graph_sha);
 return public.lumi_roses_s2_e4_read(p_player_id);
end $$;
-- Independent immutable native graph guard: strict one-hop transition and exact flag effect.
-- The signed API still verifies full recursively frozen E3 ancestry and E4 revision/path.
create function public.lumi_roses_s2_e4_edge_allowed(p_current jsonb,p_next jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare contract constant jsonb := $graph${"id":"house-of-black-roses-s2-e4","startSceneId":"br2e4_start","scenes":[{"id":"br2e4_start","kind":"narrative","nextSceneId":"br2e4_yard"},{"id":"br2e4_yard","kind":"narrative","nextSceneId":"br2e4_outside"},{"id":"br2e4_outside","kind":"narrative","nextSceneId":"br2e4_evidence_gate"},{"id":"br2e4_evidence_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e4_evidence_copy","conditions":[{"kind":"flagEquals","flag":"br2e3_evidence","value":"copy"}]},{"nextSceneId":"br2e4_evidence_remove","conditions":[{"kind":"flagEquals","flag":"br2e3_evidence","value":"remove"}]}],"nextSceneId":"br2e4_evidence_leave"},{"id":"br2e4_evidence_copy","kind":"narrative","nextSceneId":"br2e4_witness_gate"},{"id":"br2e4_evidence_remove","kind":"narrative","nextSceneId":"br2e4_witness_gate"},{"id":"br2e4_evidence_leave","kind":"narrative","nextSceneId":"br2e4_witness_gate"},{"id":"br2e4_witness_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e4_witness_log","conditions":[{"kind":"flagEquals","flag":"br2e3_approach","value":"witness"}]}],"nextSceneId":"br2e4_witness_mark"},{"id":"br2e4_witness_log","kind":"narrative","nextSceneId":"br2e4_clock_room"},{"id":"br2e4_witness_mark","kind":"narrative","nextSceneId":"br2e4_clock_room"},{"id":"br2e4_clock_room","kind":"narrative","nextSceneId":"br2e4_clue_choice"},{"id":"br2e4_clue_choice","kind":"narrative","choices":[{"id":"br2e4_trace_clock","nextSceneId":"br2e4_clock_clue","effects":[{"kind":"setFlag","flag":"br2e4_investigation","value":"clock"}]},{"id":"br2e4_trace_order","nextSceneId":"br2e4_order_clue","effects":[{"kind":"setFlag","flag":"br2e4_investigation","value":"order"}]}]},{"id":"br2e4_clock_clue","kind":"narrative","nextSceneId":"br2e4_invitation"},{"id":"br2e4_order_clue","kind":"narrative","nextSceneId":"br2e4_invitation"},{"id":"br2e4_invitation","kind":"narrative","nextSceneId":"br2e4_choice"},{"id":"br2e4_choice","kind":"narrative","choices":[{"id":"br2e4_relationship_adrian","nextSceneId":"br2e4_adrian_history","effects":[{"kind":"setFlag","flag":"br2e4_relationship","value":"adrian"}]},{"id":"br2e4_relationship_lucian","nextSceneId":"br2e4_lucian_history","effects":[{"kind":"setFlag","flag":"br2e4_relationship","value":"lucian"}]},{"id":"br2e4_relationship_independent","nextSceneId":"br2e4_independent","effects":[{"kind":"setFlag","flag":"br2e4_relationship","value":"independent"}]}]},{"id":"br2e4_adrian_history","kind":"narrative","transitions":[{"nextSceneId":"br2e4_adrian_same","conditions":[{"kind":"flagEquals","flag":"br2e2_night","value":"adrian"}]},{"nextSceneId":"br2e4_adrian_other","conditions":[{"kind":"flagEquals","flag":"br2e2_night","value":"lucian"}]},{"nextSceneId":"br2e4_adrian_prior","conditions":[{"kind":"flagEquals","flag":"br2e1_s1_final","value":"adrian"}]},{"nextSceneId":"br2e4_adrian_other","conditions":[{"kind":"flagEquals","flag":"br2e1_s1_final","value":"lucian"}]}],"nextSceneId":"br2e4_adrian_new"},{"id":"br2e4_adrian_same","kind":"narrative","nextSceneId":"br2e4_adrian_conflict"},{"id":"br2e4_adrian_prior","kind":"narrative","nextSceneId":"br2e4_adrian_conflict"},{"id":"br2e4_adrian_other","kind":"narrative","nextSceneId":"br2e4_adrian_conflict"},{"id":"br2e4_adrian_new","kind":"narrative","nextSceneId":"br2e4_adrian_conflict"},{"id":"br2e4_adrian_conflict","kind":"narrative","nextSceneId":"br2e4_adrian_boundary"},{"id":"br2e4_adrian_boundary","kind":"narrative","choices":[{"id":"br2e4_adrian_accept","nextSceneId":"br2e4_adrian_accept","effects":[{"kind":"setFlag","flag":"br2e4_boundary","value":"romantic"}]},{"id":"br2e4_adrian_friend","nextSceneId":"br2e4_adrian_friend","effects":[{"kind":"setFlag","flag":"br2e4_boundary","value":"friend"}]}]},{"id":"br2e4_adrian_accept","kind":"narrative","nextSceneId":"br2e4_adrian_private"},{"id":"br2e4_adrian_private","kind":"narrative","choices":[{"id":"br2e4_adrian_stay","nextSceneId":"br2e4_adrian_stay","effects":[{"kind":"setFlag","flag":"br2e4_private_time","value":"adrian"}]},{"id":"br2e4_adrian_rest","nextSceneId":"br2e4_adrian_rest","effects":[{"kind":"setFlag","flag":"br2e4_private_time","value":"alone"}]}]},{"id":"br2e4_adrian_stay","kind":"narrative","nextSceneId":"br2e4_adrian_morning"},{"id":"br2e4_adrian_morning","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_adrian_rest","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_adrian_friend","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_lucian_history","kind":"narrative","transitions":[{"nextSceneId":"br2e4_lucian_same","conditions":[{"kind":"flagEquals","flag":"br2e2_night","value":"lucian"}]},{"nextSceneId":"br2e4_lucian_other","conditions":[{"kind":"flagEquals","flag":"br2e2_night","value":"adrian"}]},{"nextSceneId":"br2e4_lucian_prior","conditions":[{"kind":"flagEquals","flag":"br2e1_s1_final","value":"lucian"}]},{"nextSceneId":"br2e4_lucian_other","conditions":[{"kind":"flagEquals","flag":"br2e1_s1_final","value":"adrian"}]}],"nextSceneId":"br2e4_lucian_new"},{"id":"br2e4_lucian_same","kind":"narrative","nextSceneId":"br2e4_lucian_conflict"},{"id":"br2e4_lucian_prior","kind":"narrative","nextSceneId":"br2e4_lucian_conflict"},{"id":"br2e4_lucian_other","kind":"narrative","nextSceneId":"br2e4_lucian_conflict"},{"id":"br2e4_lucian_new","kind":"narrative","nextSceneId":"br2e4_lucian_conflict"},{"id":"br2e4_lucian_conflict","kind":"narrative","nextSceneId":"br2e4_lucian_boundary"},{"id":"br2e4_lucian_boundary","kind":"narrative","choices":[{"id":"br2e4_lucian_accept","nextSceneId":"br2e4_lucian_accept","effects":[{"kind":"setFlag","flag":"br2e4_boundary","value":"romantic"}]},{"id":"br2e4_lucian_friend","nextSceneId":"br2e4_lucian_friend","effects":[{"kind":"setFlag","flag":"br2e4_boundary","value":"friend"}]}]},{"id":"br2e4_lucian_accept","kind":"narrative","nextSceneId":"br2e4_lucian_private"},{"id":"br2e4_lucian_private","kind":"narrative","choices":[{"id":"br2e4_lucian_stay","nextSceneId":"br2e4_lucian_stay","effects":[{"kind":"setFlag","flag":"br2e4_private_time","value":"lucian"}]},{"id":"br2e4_lucian_rest","nextSceneId":"br2e4_lucian_rest","effects":[{"kind":"setFlag","flag":"br2e4_private_time","value":"alone"}]}]},{"id":"br2e4_lucian_stay","kind":"narrative","nextSceneId":"br2e4_lucian_morning"},{"id":"br2e4_lucian_morning","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_lucian_rest","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_lucian_friend","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_independent","kind":"narrative","nextSceneId":"br2e4_morning"},{"id":"br2e4_morning","kind":"narrative","nextSceneId":"br2e4_proof_gate"},{"id":"br2e4_proof_gate","kind":"narrative","transitions":[{"nextSceneId":"br2e4_proof_clock","conditions":[{"kind":"flagEquals","flag":"br2e4_investigation","value":"clock"}]}],"nextSceneId":"br2e4_proof_order"},{"id":"br2e4_proof_clock","kind":"narrative","nextSceneId":"br2e4_proof"},{"id":"br2e4_proof_order","kind":"narrative","nextSceneId":"br2e4_proof"},{"id":"br2e4_proof","kind":"narrative","nextSceneId":"br2e4_end"},{"id":"br2e4_end","kind":"terminal"}]}$graph$::jsonb; scene jsonb; edge jsonb; condition jsonb; effect jsonb; candidate jsonb; enabled boolean; fallback text;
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
create function public.lumi_roses_s2_e4_commit(p_player_id uuid,p_revision integer,p_current jsonb,p_next jsonb,p_graph_sha text) returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing jsonb;
begin
 existing:=public.lumi_roses_s2_e4_read(p_player_id);
 if existing is null or p_graph_sha is distinct from existing->>'graphSha' or p_revision is null or p_revision<0 or p_revision>=2147483647 then return null;end if;
 if p_next->>'storyId' is distinct from 'house-of-black-roses' or p_next->>'seasonId' is distinct from 'season-2' or p_next->>'episodeId' is distinct from 'house-of-black-roses-s2-e4' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' then return null;end if;
 update public.lumi_roses_s2_e4_reader_state set current_state=p_next,revision=revision+1,updated_at=pg_catalog.clock_timestamp()
 where player_id=p_player_id and revision=p_revision and graph_sha=p_graph_sha and current_state=p_current and current_state->>'sceneId'<>'br2e4_end'
 and (p_next->'flags') @> (current_state->'flags') and (p_next->'flags') @> (origin->'flags')
 and (p_next-'flags'-'sceneId')= (current_state-'flags'-'sceneId')
 and public.lumi_roses_s2_e4_edge_allowed(current_state,p_next)

 and (select count(*) from pg_catalog.jsonb_object_keys(p_next->'flags') k where not (current_state->'flags') ? k)<=1
 and not exists(select 1 from pg_catalog.jsonb_each_text(p_next->'flags') as x(k,v) where not (current_state->'flags') ? x.k and not ((x.k='br2e4_boundary' and x.v in ('friend','romantic')) or (x.k='br2e4_investigation' and x.v in ('clock','order')) or (x.k='br2e4_private_time' and x.v in ('adrian','alone','lucian')) or (x.k='br2e4_relationship' and x.v in ('adrian','independent','lucian'))));
 if not found then return null;end if;
 return public.lumi_roses_s2_e4_read(p_player_id);
end $$;
create function public.lumi_roses_s2_e4_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-roses-s2-e4-v1'::text;$$;
revoke all on function public.lumi_roses_s2_e4_read(uuid),public.lumi_roses_s2_e4_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e4_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e4_readiness(),public.lumi_roses_s2_e4_edge_allowed(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_roses_s2_e4_read(uuid),public.lumi_roses_s2_e4_start(uuid,jsonb,jsonb,text),public.lumi_roses_s2_e4_commit(uuid,integer,jsonb,jsonb,text),public.lumi_roses_s2_e4_readiness(),public.lumi_roses_s2_e4_edge_allowed(jsonb,jsonb) to service_role;
commit;
