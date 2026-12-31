-- Additive Memory E4 guard, exact E3 stored predecessor and existing paid rewind race safety. No data migration.
begin;
create function public.lumi_memory_e4_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.story_id='memory-for-two' and new.season_id='season-1' and new.episode_id='memory-for-two-s1-e4') or (tg_op='UPDATE' and old.story_id='memory-for-two' and old.season_id='season-1' and old.episode_id='memory-for-two-s1-e4') then
 if pg_catalog.current_setting('lumi.memory_e4_cas',true) is distinct from 'on' then raise exception 'MEMORY_E4_CAS_REQUIRED' using errcode='42501';end if;end if;
 return new;
end $$;
create trigger lumi_memory_e4_guard before insert or update on public.progress for each row execute function public.lumi_memory_e4_guard();
create function public.lumi_memory_e4_next_allowed(p_scene text,p_flags jsonb,p_next_scene text,p_next_flags jsonb,p_scores jsonb,p_next_scores jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare graph jsonb:=$graph$[{"id":"mem_ep4_01_case1","kind":"narrative","nextSceneId":"mem_ep4_01_after"},{"id":"mem_ep4_01_case2","kind":"narrative","nextSceneId":"mem_ep4_01_after"},{"id":"mem_ep4_01_case3","kind":"narrative","nextSceneId":"mem_ep4_01_after"},{"id":"mem_ep4_01","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"mem3_limit","value":"catalog"}],"nextSceneId":"mem_ep4_01_case1"},{"conditions":[{"kind":"flagEquals","flag":"mem3_limit","value":"statement"}],"nextSceneId":"mem_ep4_01_case2"},{"conditions":[{"kind":"flagEquals","flag":"mem3_limit","value":"sealed"}],"nextSceneId":"mem_ep4_01_case3"}],"nextSceneId":"mem_ep4_01_after"},{"id":"mem_ep4_01_after","kind":"narrative","nextSceneId":"mem_ep4_02"},{"id":"mem_ep4_02","kind":"narrative","nextSceneId":"mem_ep4_03"},{"id":"mem_ep4_03","kind":"narrative","choices":[{"id":"mem_ep4_04","nextSceneId":"mem_ep4_04","effects":[{"kind":"setFlag","flag":"mem4_protect","value":"nora"},{"kind":"inc","score":"truthScore","by":1}]},{"id":"mem_ep4_05","nextSceneId":"mem_ep4_05","effects":[{"kind":"setFlag","flag":"mem4_protect","value":"rey"},{"kind":"inc","score":"taeyunScore","by":2}]},{"id":"mem_ep4_06","nextSceneId":"mem_ep4_06","effects":[{"kind":"setFlag","flag":"mem4_protect","value":"kael"},{"kind":"inc","score":"junhoScore","by":2}]}]},{"id":"mem_ep4_04","kind":"narrative","nextSceneId":"mem_ep4_07"},{"id":"mem_ep4_05_case1","kind":"narrative","nextSceneId":"mem_ep4_05_after"},{"id":"mem_ep4_05_otherwise","kind":"narrative","nextSceneId":"mem_ep4_05_after"},{"id":"mem_ep4_05","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"mem2_registry","value":"witness"}],"nextSceneId":"mem_ep4_05_case1"},{"conditions":[{"kind":"flagEquals","flag":"mem3_custody","value":"rey"}],"nextSceneId":"mem_ep4_05_case1"}],"nextSceneId":"mem_ep4_05_otherwise"},{"id":"mem_ep4_05_after","kind":"narrative","nextSceneId":"mem_ep4_07"},{"id":"mem_ep4_06","kind":"narrative","nextSceneId":"mem_ep4_07"},{"id":"mem_ep4_07","kind":"narrative","nextSceneId":"mem_ep4_08"},{"id":"mem_ep4_08","kind":"narrative","nextSceneId":"mem_ep4_09"},{"id":"mem_ep4_09_case1","kind":"narrative","nextSceneId":"mem_ep4_09_after"},{"id":"mem_ep4_09_case2","kind":"narrative","nextSceneId":"mem_ep4_09_after"},{"id":"mem_ep4_09_case3","kind":"narrative","nextSceneId":"mem_ep4_09_after"},{"id":"mem_ep4_09","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"mem2_meeting","value":"story"}],"nextSceneId":"mem_ep4_09_case1"},{"conditions":[{"kind":"flagEquals","flag":"mem2_meeting","value":"dates"}],"nextSceneId":"mem_ep4_09_case2"},{"conditions":[{"kind":"flagEquals","flag":"mem2_meeting","value":"limits"}],"nextSceneId":"mem_ep4_09_case3"}],"nextSceneId":"mem_ep4_09_after"},{"id":"mem_ep4_09_after","kind":"narrative","nextSceneId":"mem_ep4_10"},{"id":"mem_ep4_10","kind":"narrative","nextSceneId":"mem_ep4_11"},{"id":"mem_ep4_11","kind":"narrative","choices":[{"id":"mem_ep4_12","nextSceneId":"mem_ep4_12","effects":[{"kind":"setFlag","flag":"mem4_memory","value":"bounded"},{"kind":"inc","score":"truthScore","by":1}]},{"id":"mem_ep4_13","nextSceneId":"mem_ep4_13","effects":[{"kind":"setFlag","flag":"mem4_memory","value":"text"},{"kind":"inc","score":"truthScore","by":1}]},{"id":"mem_ep4_14","nextSceneId":"mem_ep4_14","effects":[{"kind":"setFlag","flag":"mem4_memory","value":"closed"}]}]},{"id":"mem_ep4_12","kind":"narrative","nextSceneId":"mem_ep4_15"},{"id":"mem_ep4_13","kind":"narrative","nextSceneId":"mem_ep4_15"},{"id":"mem_ep4_14","kind":"narrative","nextSceneId":"mem_ep4_15"},{"id":"mem_ep4_15_case1","kind":"narrative","nextSceneId":"mem_ep4_15_after"},{"id":"mem_ep4_15_case2","kind":"narrative","nextSceneId":"mem_ep4_15_after"},{"id":"mem_ep4_15_case3","kind":"narrative","nextSceneId":"mem_ep4_15_after"},{"id":"mem_ep4_15","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"mem3_source","value":"contract"}],"nextSceneId":"mem_ep4_15_case1"},{"conditions":[{"kind":"flagEquals","flag":"mem3_source","value":"nora"}],"nextSceneId":"mem_ep4_15_case2"},{"conditions":[{"kind":"flagEquals","flag":"mem3_source","value":"hardware"}],"nextSceneId":"mem_ep4_15_case3"}],"nextSceneId":"mem_ep4_15_after"},{"id":"mem_ep4_15_after","kind":"narrative","nextSceneId":"mem_ep4_16"},{"id":"mem_ep4_16","kind":"narrative","nextSceneId":"mem_ep4_17"},{"id":"mem_ep4_17_case1","kind":"narrative","nextSceneId":"mem_ep4_17_after"},{"id":"mem_ep4_17_case2","kind":"narrative","nextSceneId":"mem_ep4_17_after"},{"id":"mem_ep4_17_case3","kind":"narrative","nextSceneId":"mem_ep4_17_after"},{"id":"mem_ep4_17","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"mem2_rey","value":"joint"}],"nextSceneId":"mem_ep4_17_case1"},{"conditions":[{"kind":"flagEquals","flag":"mem2_rey","value":"alone"}],"nextSceneId":"mem_ep4_17_case2"},{"conditions":[{"kind":"flagEquals","flag":"mem2_rey","value":"statement"}],"nextSceneId":"mem_ep4_17_case3"}],"nextSceneId":"mem_ep4_17_after"},{"id":"mem_ep4_17_after","kind":"narrative","nextSceneId":"mem_ep4_18"},{"id":"mem_ep4_18","kind":"narrative","choices":[{"id":"mem_ep4_19","nextSceneId":"mem_ep4_19","effects":[{"kind":"setFlag","flag":"mem4_rey","value":"accountable"},{"kind":"inc","score":"taeyunScore","by":2},{"kind":"inc","score":"truthScore","by":1}]},{"id":"mem_ep4_20","nextSceneId":"mem_ep4_20","effects":[{"kind":"setFlag","flag":"mem4_rey","value":"evidence"},{"kind":"inc","score":"truthScore","by":2}]},{"id":"mem_ep4_21","nextSceneId":"mem_ep4_21","effects":[{"kind":"setFlag","flag":"mem4_rey","value":"distance"},{"kind":"inc","score":"truthScore","by":1}]}]},{"id":"mem_ep4_19","kind":"narrative","nextSceneId":"mem_ep4_22"},{"id":"mem_ep4_20","kind":"narrative","nextSceneId":"mem_ep4_22"},{"id":"mem_ep4_21","kind":"narrative","nextSceneId":"mem_ep4_22"},{"id":"mem_ep4_22","kind":"narrative","nextSceneId":"mem_ep4_23"},{"id":"mem_ep4_23","kind":"narrative","choices":[{"id":"mem_ep4_24","nextSceneId":"mem_ep4_24","effects":[{"kind":"setFlag","flag":"mem4_disclose","value":"public"},{"kind":"inc","score":"truthScore","by":2},{"kind":"inc","score":"riskScore","by":1}]},{"id":"mem_ep4_25","nextSceneId":"mem_ep4_25","effects":[{"kind":"setFlag","flag":"mem4_disclose","value":"review"},{"kind":"inc","score":"truthScore","by":1}]},{"id":"mem_ep4_26","nextSceneId":"mem_ep4_26","effects":[{"kind":"setFlag","flag":"mem4_disclose","value":"sealed"}]}]},{"id":"mem_ep4_24","kind":"narrative","nextSceneId":"mem_ep4_27"},{"id":"mem_ep4_25","kind":"narrative","nextSceneId":"mem_ep4_27"},{"id":"mem_ep4_26","kind":"narrative","nextSceneId":"mem_ep4_27"},{"id":"mem_ep4_27","kind":"narrative","nextSceneId":"mem_ep4_28"},{"id":"mem_ep4_28","kind":"narrative","nextSceneId":"mem_ep4_29"},{"id":"mem_ep4_29","kind":"terminal"}]$graph$::jsonb; scene jsonb; candidate jsonb; effect jsonb; flags jsonb; target text; scores jsonb;
begin
 select value into scene from pg_catalog.jsonb_array_elements(graph) where value->>'id'=p_scene;
 if not found or scene->>'kind'='terminal' then return false;end if;
 if pg_catalog.jsonb_array_length(coalesce(scene->'choices','[]'::jsonb))>0 then
  for candidate in select value from pg_catalog.jsonb_array_elements(scene->'choices') loop
   if not exists(select 1 from pg_catalog.jsonb_array_elements(coalesce(candidate->'conditions','[]'::jsonb)) c where (p_flags->(c->>'flag')) is distinct from c->'value') then
    flags:=p_flags;scores:=p_scores;
    for effect in select value from pg_catalog.jsonb_array_elements(coalesce(candidate->'effects','[]'::jsonb)) loop
     if effect->>'kind'='setFlag' then flags:=pg_catalog.jsonb_set(flags,array[effect->>'flag'],effect->'value',true);
     elsif effect->>'kind'='inc' then scores:=pg_catalog.jsonb_set(scores,array[effect->>'score'],pg_catalog.to_jsonb((scores->>(effect->>'score'))::integer+(effect->>'by')::integer),false);
     else return false;end if;
    end loop;
    if candidate->>'nextSceneId'=p_next_scene and flags=p_next_flags and scores=p_next_scores then return true;end if;
   end if;
  end loop;
  return false;
 end if;
 target:=scene->>'nextSceneId';
 for candidate in select value from pg_catalog.jsonb_array_elements(coalesce(scene->'transitions','[]'::jsonb)) loop
  if not exists(select 1 from pg_catalog.jsonb_array_elements(coalesce(candidate->'conditions','[]'::jsonb)) c where (p_flags->(c->>'flag')) is distinct from c->'value') then
   target:=candidate->>'nextSceneId';exit;
  end if;
 end loop;
 return target is not null and target=p_next_scene and p_flags=p_next_flags and p_scores=p_next_scores;
end $$;
create function public.lumi_memory_e4_lock_entitlement(p_player uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare personal_free boolean;
begin
 select free_access into personal_free from public.players where id=p_player for share;
 if not found then return false;end if;
 if personal_free is true then return true;end if;
 -- Existing reward schema permits only Last Online/Roses, not Memory.
 perform 1 from public.star_payments where player_id=p_player and product_id='season:memory-for-two:season-1' and status='paid' for share;
 return found;
end $$;
create function public.lumi_memory_e4_commit(p_player_id uuid,p_previous jsonb,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; checkpoint public.episode_checkpoints%rowtype; is_start boolean; old_setting text; src_scores jsonb; next_scores jsonb;
begin
 if not public.lumi_memory_e4_lock_entitlement(p_player_id) then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='memory-for-two' and season_id='season-1' for update;
 if not found then return null;end if;
 if p_previous->>'playerId' is distinct from p_player_id::text or p_previous->>'storyId' is distinct from src.story_id or p_previous->>'seasonId' is distinct from src.season_id or p_previous->>'episodeId' is distinct from src.episode_id or p_previous->>'sceneId' is distinct from src.scene_id or (p_previous->>'updatedAt')::timestamptz is distinct from src.updated_at or p_previous->'flags' is distinct from src.flags or (p_previous->>'junhoScore')::integer is distinct from src.junho_score or (p_previous->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_previous->>'truthScore')::integer is distinct from src.truth_score or (p_previous->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 if pg_catalog.jsonb_typeof(p_next) is distinct from 'object' or (select count(*) from pg_catalog.jsonb_object_keys(p_next))<>9 or (p_next - array['storyId','seasonId','episodeId','sceneId','junhoScore','taeyunScore','truthScore','riskScore','flags']) <> '{}'::jsonb then return null;end if;
 if p_next->>'storyId' is distinct from 'memory-for-two' or p_next->>'seasonId' is distinct from 'season-1' or p_next->>'episodeId' is distinct from 'memory-for-two-s1-e4' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object'  then return null;end if;
 src_scores:=pg_catalog.jsonb_build_object('junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score);
 next_scores:=pg_catalog.jsonb_build_object('junhoScore',p_next->'junhoScore','taeyunScore',p_next->'taeyunScore','truthScore',p_next->'truthScore','riskScore',p_next->'riskScore');
 if exists(select 1 from pg_catalog.jsonb_each(next_scores) e where pg_catalog.jsonb_typeof(e.value)<>'number' or e.value::text !~ '^-?[0-9]+$' or (e.value::text)::numeric not between -2147483648 and 2147483647) then return null;end if;
 is_start:=src.episode_id='memory-for-two-s1-e3';
 if is_start then
 if src_scores is distinct from next_scores or src.scene_id<>'mem_ep3_29' or p_next->>'sceneId'<>'mem_ep4_01' or p_next->'flags' is distinct from src.flags or src.flags ?| array['mem4_disclose','mem4_memory','mem4_protect','mem4_rey'] then return null;end if;
 if exists(select 1 from public.star_payments where player_id=p_player_id and product_id in ('episode-rewind:memory-for-two-s1-e1','episode-rewind:memory-for-two-s1-e2','episode-rewind:memory-for-two-s1-e3') and (status='approved' or (status='paid' and fulfilled_at is null))) then raise exception 'MEMORY_E4_REWIND_PENDING' using errcode='P0001';end if;
 insert into public.episode_checkpoints(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags) values(p_player_id,'memory-for-two','season-1','memory-for-two-s1-e4','mem_ep4_01',src.junho_score,src.taeyun_score,src.truth_score,src.risk_score,src.flags) on conflict(player_id,story_id,season_id,episode_id) do nothing;
 select * into checkpoint from public.episode_checkpoints where player_id=p_player_id and story_id='memory-for-two' and season_id='season-1' and episode_id='memory-for-two-s1-e4' for share;
 if not found or checkpoint.scene_id<>'mem_ep4_01' or checkpoint.flags is distinct from src.flags or checkpoint.junho_score is distinct from src.junho_score or checkpoint.taeyun_score is distinct from src.taeyun_score or checkpoint.truth_score is distinct from src.truth_score or checkpoint.risk_score is distinct from src.risk_score then return null;end if;
 elsif src.episode_id<>'memory-for-two-s1-e4' or src.scene_id='mem_ep4_29' then return null;
 elsif not public.lumi_memory_e4_next_allowed(src.scene_id,src.flags,p_next->>'sceneId',p_next->'flags',src_scores,next_scores) then return null;
 end if;
 old_setting:=pg_catalog.current_setting('lumi.memory_e4_cas',true);
 perform pg_catalog.set_config('lumi.memory_e4_cas','on',true);
 update public.progress set episode_id='memory-for-two-s1-e4',scene_id=p_next->>'sceneId',junho_score=(p_next->>'junhoScore')::integer,taeyun_score=(p_next->>'taeyunScore')::integer,truth_score=(p_next->>'truthScore')::integer,risk_score=(p_next->>'riskScore')::integer,flags=p_next->'flags',updated_at=pg_catalog.clock_timestamp() where id=src.id returning * into src;
 perform pg_catalog.set_config('lumi.memory_e4_cas',coalesce(old_setting,''),true);
 return pg_catalog.jsonb_build_object('playerId',src.player_id,'storyId',src.story_id,'seasonId',src.season_id,'episodeId',src.episode_id,'sceneId',src.scene_id,'junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score,'flags',src.flags,'updatedAt',src.updated_at);
end $$;

create function public.lumi_memory_e4_rewind_preapprove(p_payment_id uuid,p_player_id uuid,p_query_id text) returns boolean language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; pay public.star_payments%rowtype; personal_free boolean; target integer; current_episode integer;
begin
 if p_query_id is null or p_query_id='' or length(p_query_id)>1000 then return false;end if;
 select free_access into personal_free from public.players where id=p_player_id for share;
 if not found then return false;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='memory-for-two' and season_id='season-1' for update;
 if not found then return false;end if;
 select * into pay from public.star_payments where id=p_payment_id and player_id=p_player_id for update;
 if not found or pay.product_id not in ('episode-rewind:memory-for-two-s1-e1','episode-rewind:memory-for-two-s1-e2','episode-rewind:memory-for-two-s1-e3') or pay.amount<>49 or pay.currency<>'XTR' then return false;end if;
 if pay.status='approved' and pay.pre_checkout_query_id=p_query_id then return true;end if;
 if pay.status<>'pending' or personal_free is true then return false;end if;
 target:=right(pay.product_id,1)::integer;
 current_episode:=case src.episode_id when 'memory-for-two-s1-e1' then 1 when 'memory-for-two-s1-e2' then 2 when 'memory-for-two-s1-e3' then 3 else 0 end;
 if current_episode<target or (current_episode=target and src.scene_id is distinct from (case target when 1 then 'mem_ep1_end' when 2 then 'mem_ep2_29' when 3 then 'mem_ep3_29' end)) then return false;end if;
 if target>1 and not exists(select 1 from public.episode_checkpoints where player_id=p_player_id and story_id='memory-for-two' and season_id='season-1' and episode_id='memory-for-two-s1-e'||target) then return false;end if;
 if exists(select 1 from public.star_payments where player_id=p_player_id and id<>p_payment_id and product_id in ('episode-rewind:memory-for-two-s1-e1','episode-rewind:memory-for-two-s1-e2','episode-rewind:memory-for-two-s1-e3') and (status='approved' or (status='paid' and fulfilled_at is null))) then return false;end if;
 update public.star_payments set status='approved',pre_checkout_query_id=p_query_id where id=p_payment_id and status='pending';
 return found;
end $$;
create function public.lumi_memory_e4_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-memory-e4-canonical-v1'::text;$$;
revoke all on function public.lumi_memory_e4_guard(),public.lumi_memory_e4_lock_entitlement(uuid),public.lumi_memory_e4_rewind_preapprove(uuid,uuid,text),public.lumi_memory_e4_commit(uuid,jsonb,jsonb),public.lumi_memory_e4_readiness(),public.lumi_memory_e4_next_allowed(text,jsonb,text,jsonb,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_memory_e4_guard(),public.lumi_memory_e4_lock_entitlement(uuid),public.lumi_memory_e4_rewind_preapprove(uuid,uuid,text),public.lumi_memory_e4_commit(uuid,jsonb,jsonb),public.lumi_memory_e4_readiness(),public.lumi_memory_e4_next_allowed(text,jsonb,text,jsonb,jsonb,jsonb) to service_role;
commit;
