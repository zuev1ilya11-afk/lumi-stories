-- Additive E7 guard; E2/E3/E4/E5/E6 readiness, rewind, existing entitlement and pricing unchanged. No data migration.
begin;
create function public.lumi_white_noise_e7_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.story_id='white-noise' and new.season_id='season-1' and new.episode_id='white-noise-s1-e7') or (tg_op='UPDATE' and old.story_id='white-noise' and old.season_id='season-1' and old.episode_id='white-noise-s1-e7') then
 if pg_catalog.current_setting('lumi.white_noise_e7_cas',true) is distinct from 'on' then raise exception 'WHITE_NOISE_E7_CAS_REQUIRED' using errcode='42501';end if;end if;
 return new;
end $$;
create trigger lumi_white_noise_e7_guard before insert or update on public.progress for each row execute function public.lumi_white_noise_e7_guard();
create function public.lumi_wn_e7_next_allowed(p_scene text,p_flags jsonb,p_next_scene text,p_next_flags jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare graph jsonb:=$graph$[{"id":"wn7_start","kind":"narrative","nextSceneId":"wn7_markstatus"},{"id":"wn7_markstatus","kind":"narrative","nextSceneId":"wn7_status_terms","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c19","value":"A"}],"nextSceneId":"wn7_status_end"},{"conditions":[{"kind":"flagEquals","flag":"wn_c19","value":"B"}],"nextSceneId":"wn7_status_pause"},{"conditions":[{"kind":"flagEquals","flag":"wn_c19","value":"C"}],"nextSceneId":"wn7_status_terms"}]},{"id":"wn7_status_end","kind":"narrative","nextSceneId":"wn7_choice21"},{"id":"wn7_status_pause","kind":"narrative","nextSceneId":"wn7_choice21"},{"id":"wn7_status_terms","kind":"narrative","nextSceneId":"wn7_choice21"},{"id":"wn7_choice21","kind":"narrative","choices":[{"id":"c21_a","nextSceneId":"wn7_no_invite","effects":[{"kind":"setFlag","flag":"wn_c21","value":"A"}]},{"id":"c21_b","nextSceneId":"wn7_public_only","effects":[{"kind":"setFlag","flag":"wn_c21","value":"B"}]},{"id":"c21_c","nextSceneId":"wn7_later","effects":[{"kind":"setFlag","flag":"wn_c21","value":"C"}]}]},{"id":"wn7_no_invite","kind":"narrative","nextSceneId":"wn7_venue"},{"id":"wn7_public_only","kind":"narrative","nextSceneId":"wn7_venue"},{"id":"wn7_later","kind":"narrative","nextSceneId":"wn7_venue"},{"id":"wn7_venue","kind":"narrative","nextSceneId":"wn7_format"},{"id":"wn7_format","kind":"narrative","nextSceneId":"wn7_format_three","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"A"}],"nextSceneId":"wn7_format_six_small"},{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"B"}],"nextSceneId":"wn7_format_six_big"},{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"C"}],"nextSceneId":"wn7_format_three"}]},{"id":"wn7_format_six_small","kind":"narrative","nextSceneId":"wn7_visitors"},{"id":"wn7_format_six_big","kind":"narrative","nextSceneId":"wn7_visitors"},{"id":"wn7_format_three","kind":"narrative","nextSceneId":"wn7_visitors"},{"id":"wn7_visitors","kind":"narrative","nextSceneId":"wn7_parent"},{"id":"wn7_parent","kind":"narrative","nextSceneId":"wn7_friend"},{"id":"wn7_friend","kind":"narrative","nextSceneId":"wn7_friend_help","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c20","value":"A"}],"nextSceneId":"wn7_friend_invite"},{"conditions":[{"kind":"flagEquals","flag":"wn_c20","value":"B"}],"nextSceneId":"wn7_friend_show"},{"conditions":[{"kind":"flagEquals","flag":"wn_c20","value":"C"}],"nextSceneId":"wn7_friend_help"}]},{"id":"wn7_friend_invite","kind":"narrative","nextSceneId":"wn7_irina"},{"id":"wn7_friend_show","kind":"narrative","nextSceneId":"wn7_irina"},{"id":"wn7_friend_help","kind":"narrative","nextSceneId":"wn7_irina"},{"id":"wn7_irina","kind":"narrative","nextSceneId":"wn7_markvisit"},{"id":"wn7_markvisit","kind":"narrative","nextSceneId":"wn7_visit_later","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c21","value":"A"}],"nextSceneId":"wn7_visit_no"},{"conditions":[{"kind":"flagEquals","flag":"wn_c21","value":"B"}],"nextSceneId":"wn7_visit_public"},{"conditions":[{"kind":"flagEquals","flag":"wn_c21","value":"C"}],"nextSceneId":"wn7_visit_later"}]},{"id":"wn7_visit_no","kind":"narrative","nextSceneId":"wn7_debt"},{"id":"wn7_visit_public","kind":"narrative","nextSceneId":"wn7_debt"},{"id":"wn7_visit_later","kind":"narrative","nextSceneId":"wn7_debt"},{"id":"wn7_debt","kind":"narrative","nextSceneId":"wn7_debt_zero","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"B"}],"nextSceneId":"wn7_debt_outstanding"},{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"A"}],"nextSceneId":"wn7_debt_zero"},{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"C"}],"nextSceneId":"wn7_debt_zero"}]},{"id":"wn7_debt_outstanding","kind":"narrative","nextSceneId":"wn7_relation"},{"id":"wn7_debt_zero","kind":"narrative","nextSceneId":"wn7_relation"},{"id":"wn7_relation","kind":"narrative","nextSceneId":"wn7_relation_terms","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c19","value":"A"}],"nextSceneId":"wn7_relation_end"},{"conditions":[{"kind":"flagEquals","flag":"wn_c19","value":"B"}],"nextSceneId":"wn7_relation_pause"},{"conditions":[{"kind":"flagEquals","flag":"wn_c19","value":"C"}],"nextSceneId":"wn7_relation_terms"}]},{"id":"wn7_relation_end","kind":"narrative","choices":[{"id":"c23_end_leave","nextSceneId":"wn7_rel_leave","effects":[{"kind":"setFlag","flag":"wn_relationship_final","value":"leave"}]},{"id":"c23_end_return","nextSceneId":"wn7_rel_return","effects":[{"kind":"setFlag","flag":"wn_relationship_final","value":"return"}]}]},{"id":"wn7_relation_pause","kind":"narrative","choices":[{"id":"c23_pause_leave","nextSceneId":"wn7_rel_leave","effects":[{"kind":"setFlag","flag":"wn_relationship_final","value":"leave"}]},{"id":"c23_pause_return","nextSceneId":"wn7_rel_return","effects":[{"kind":"setFlag","flag":"wn_relationship_final","value":"return"}]}]},{"id":"wn7_relation_terms","kind":"narrative","choices":[{"id":"c23_terms_stay","nextSceneId":"wn7_rel_stay","effects":[{"kind":"setFlag","flag":"wn_relationship_final","value":"stay"}]},{"id":"c23_terms_leave","nextSceneId":"wn7_rel_leave","effects":[{"kind":"setFlag","flag":"wn_relationship_final","value":"leave"}]}]},{"id":"wn7_week","kind":"narrative","nextSceneId":"wn7_choice22"},{"id":"wn7_choice22","kind":"narrative","choices":[{"id":"c22_a","nextSceneId":"wn7_future_art","effects":[{"kind":"setFlag","flag":"wn_c22","value":"A"}]},{"id":"c22_b","nextSceneId":"wn7_future_work","effects":[{"kind":"setFlag","flag":"wn_c22","value":"B"}]},{"id":"c22_c","nextSceneId":"wn7_future_self","effects":[{"kind":"setFlag","flag":"wn_c22","value":"C"}]}]},{"id":"wn7_future_art","kind":"narrative","nextSceneId":"wn7_outcome_gate"},{"id":"wn7_future_work","kind":"narrative","nextSceneId":"wn7_outcome_gate"},{"id":"wn7_future_self","kind":"narrative","nextSceneId":"wn7_outcome_gate"},{"id":"wn7_rel_leave","kind":"narrative","nextSceneId":"wn7_week"},{"id":"wn7_rel_return","kind":"narrative","nextSceneId":"wn7_week"},{"id":"wn7_rel_stay","kind":"narrative","nextSceneId":"wn7_week"},{"id":"wn7_outcome_gate","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_relationship_final","value":"leave"}],"nextSceneId":"wn7_outcome_leave"},{"conditions":[{"kind":"flagEquals","flag":"wn_relationship_final","value":"return"}],"nextSceneId":"wn7_outcome_return"},{"conditions":[{"kind":"flagEquals","flag":"wn_relationship_final","value":"stay"}],"nextSceneId":"wn7_outcome_stay"}]},{"id":"wn7_outcome_leave","kind":"terminal"},{"id":"wn7_outcome_stay","kind":"terminal"},{"id":"wn7_outcome_return","kind":"terminal"}]$graph$::jsonb; scene jsonb; candidate jsonb; effect jsonb; flags jsonb; target text;
begin
 select value into scene from pg_catalog.jsonb_array_elements(graph) where value->>'id'=p_scene;
 if not found or scene->>'kind'='terminal' then return false;end if;
 if pg_catalog.jsonb_array_length(coalesce(scene->'choices','[]'::jsonb))>0 then
  for candidate in select value from pg_catalog.jsonb_array_elements(scene->'choices') loop
   if not exists(select 1 from pg_catalog.jsonb_array_elements(coalesce(candidate->'conditions','[]'::jsonb)) c where (p_flags->(c->>'flag')) is distinct from c->'value') then
    flags:=p_flags;
    for effect in select value from pg_catalog.jsonb_array_elements(coalesce(candidate->'effects','[]'::jsonb)) loop
     flags:=pg_catalog.jsonb_set(flags,array[effect->>'flag'],effect->'value',true);
    end loop;
    if candidate->>'nextSceneId'=p_next_scene and flags=p_next_flags then return true;end if;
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
 return target is not null and target=p_next_scene and p_flags=p_next_flags;
end $$;
create function public.lumi_white_noise_e7_commit(p_player_id uuid,p_previous jsonb,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; checkpoint public.episode_checkpoints%rowtype; is_start boolean; old_setting text; old_e2_setting text; old_e3_setting text; old_e4_setting text; old_e5_setting text; old_e6_setting text;
begin
 if not public.lumi_wn_continuation_lock_entitlement(p_player_id,'white-noise','season-1') then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='white-noise' and season_id='season-1' for update;
 if not found then return null;end if;
 if p_previous->>'playerId' is distinct from p_player_id::text or p_previous->>'storyId' is distinct from src.story_id or p_previous->>'seasonId' is distinct from src.season_id or p_previous->>'episodeId' is distinct from src.episode_id or p_previous->>'sceneId' is distinct from src.scene_id or (p_previous->>'updatedAt')::timestamptz is distinct from src.updated_at or p_previous->'flags' is distinct from src.flags or (p_previous->>'junhoScore')::integer is distinct from src.junho_score or (p_previous->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_previous->>'truthScore')::integer is distinct from src.truth_score or (p_previous->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 if p_next->>'storyId' is distinct from 'white-noise' or p_next->>'seasonId' is distinct from 'season-1' or p_next->>'episodeId' is distinct from 'white-noise-s1-e7' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or p_next->'junhoScore' is distinct from '0'::jsonb or p_next->'taeyunScore' is distinct from '0'::jsonb or p_next->'truthScore' is distinct from '0'::jsonb or p_next->'riskScore' is distinct from '0'::jsonb or not ((p_next->'flags') @> src.flags) then return null;end if;
 is_start:=src.episode_id='white-noise-s1-e6';
 if is_start then
 if src.scene_id<>'wn6_end' or p_next->>'sceneId'<>'wn7_start' or p_next->'flags' is distinct from src.flags then return null;end if;
 insert into public.episode_checkpoints(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags) values(p_player_id,'white-noise','season-1','white-noise-s1-e7','wn7_start',0,0,0,0,src.flags) on conflict(player_id,story_id,season_id,episode_id) do nothing;
 select * into checkpoint from public.episode_checkpoints where player_id=p_player_id and story_id='white-noise' and season_id='season-1' and episode_id='white-noise-s1-e7' for share;
 if not found or checkpoint.scene_id<>'wn7_start' or checkpoint.flags is distinct from src.flags or checkpoint.junho_score<>0 or checkpoint.taeyun_score<>0 or checkpoint.truth_score<>0 or checkpoint.risk_score<>0 then return null;end if;
 elsif src.episode_id<>'white-noise-s1-e7' or src.scene_id in ('wn7_outcome_leave','wn7_outcome_stay','wn7_outcome_return') then return null;
 elsif not public.lumi_wn_e7_next_allowed(src.scene_id,src.flags,p_next->>'sceneId',p_next->'flags') then return null;
 end if;
 old_setting:=pg_catalog.current_setting('lumi.white_noise_e7_cas',true);
 old_e2_setting:=pg_catalog.current_setting('lumi.white_noise_e2_cas',true);
 old_e3_setting:=pg_catalog.current_setting('lumi.white_noise_e3_cas',true);
 old_e4_setting:=pg_catalog.current_setting('lumi.white_noise_e4_cas',true);
 old_e5_setting:=pg_catalog.current_setting('lumi.white_noise_e5_cas',true);
 old_e6_setting:=pg_catalog.current_setting('lumi.white_noise_e6_cas',true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e3_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e4_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e5_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e6_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e7_cas','on',true);
 update public.progress set episode_id='white-noise-s1-e7',scene_id=p_next->>'sceneId',junho_score=0,taeyun_score=0,truth_score=0,risk_score=0,flags=p_next->'flags',updated_at=pg_catalog.clock_timestamp() where id=src.id returning * into src;
 perform pg_catalog.set_config('lumi.white_noise_e7_cas',coalesce(old_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas',coalesce(old_e2_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e3_cas',coalesce(old_e3_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e4_cas',coalesce(old_e4_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e5_cas',coalesce(old_e5_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e6_cas',coalesce(old_e6_setting,''),true);
 return pg_catalog.jsonb_build_object('playerId',src.player_id,'storyId',src.story_id,'seasonId',src.season_id,'episodeId',src.episode_id,'sceneId',src.scene_id,'junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score,'flags',src.flags,'updatedAt',src.updated_at);
end $$;

create function public.lumi_wn_e7_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-wn-e7-canonical-v1'::text;$$;
revoke all on function public.lumi_white_noise_e7_guard(),public.lumi_white_noise_e7_commit(uuid,jsonb,jsonb),public.lumi_wn_e7_readiness(),public.lumi_wn_e7_next_allowed(text,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_white_noise_e7_guard(),public.lumi_white_noise_e7_commit(uuid,jsonb,jsonb),public.lumi_wn_e7_readiness(),public.lumi_wn_e7_next_allowed(text,jsonb,text,jsonb) to service_role;
commit;
