-- Additive E5 guard; E2/E3/E4 readiness, rewind, existing entitlement and pricing unchanged. No data migration.
begin;
create function public.lumi_white_noise_e5_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.story_id='white-noise' and new.season_id='season-1' and new.episode_id='white-noise-s1-e5') or (tg_op='UPDATE' and old.story_id='white-noise' and old.season_id='season-1' and old.episode_id='white-noise-s1-e5') then
 if pg_catalog.current_setting('lumi.white_noise_e5_cas',true) is distinct from 'on' then raise exception 'WHITE_NOISE_E5_CAS_REQUIRED' using errcode='42501';end if;end if;
 return new;
end $$;
create trigger lumi_white_noise_e5_guard before insert or update on public.progress for each row execute function public.lumi_white_noise_e5_guard();
create function public.lumi_wn_e5_next_allowed(p_scene text,p_flags jsonb,p_next_scene text,p_next_flags jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare graph jsonb:=$graph$[{"id":"wn5_start","kind":"narrative","nextSceneId":"wn5_choice15"},{"id":"wn5_choice15","kind":"narrative","choices":[{"id":"c15_a","nextSceneId":"wn5_meet","effects":[{"kind":"setFlag","flag":"wn_c15","value":"A"}]},{"id":"c15_b","nextSceneId":"wn5_message","effects":[{"kind":"setFlag","flag":"wn_c15","value":"B"}]},{"id":"c15_c","nextSceneId":"wn5_delay","effects":[{"kind":"setFlag","flag":"wn_c15","value":"C"}]}]},{"id":"wn5_meet","kind":"narrative","nextSceneId":"wn5_walk"},{"id":"wn5_message","kind":"narrative","nextSceneId":"wn5_walk"},{"id":"wn5_delay","kind":"narrative","nextSceneId":"wn5_walk"},{"id":"wn5_walk","kind":"narrative","nextSceneId":"wn5_money"},{"id":"wn5_money","kind":"narrative","nextSceneId":"wn5_money_full","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"B"}],"nextSceneId":"wn5_money_short"},{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"A"}],"nextSceneId":"wn5_money_full"},{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"C"}],"nextSceneId":"wn5_money_full"}]},{"id":"wn5_money_short","kind":"narrative","nextSceneId":"wn5_mum"},{"id":"wn5_money_full","kind":"narrative","nextSceneId":"wn5_mum"},{"id":"wn5_mum","kind":"narrative","nextSceneId":"wn5_choice16"},{"id":"wn5_choice16","kind":"narrative","choices":[{"id":"c16_a","nextSceneId":"wn5_format","effects":[{"kind":"setFlag","flag":"wn_c16","value":"A"}]},{"id":"c16_b","nextSceneId":"wn5_work","effects":[{"kind":"setFlag","flag":"wn_c16","value":"B"}]},{"id":"c16_c","nextSceneId":"wn5_small","effects":[{"kind":"setFlag","flag":"wn_c16","value":"C"}]}]},{"id":"wn5_format","kind":"narrative","nextSceneId":"wn5_mark_branch"},{"id":"wn5_work","kind":"narrative","nextSceneId":"wn5_mark_branch"},{"id":"wn5_small","kind":"narrative","nextSceneId":"wn5_mark_branch"},{"id":"wn5_mark_branch","kind":"narrative","nextSceneId":"wn5_mark_later","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c15","value":"A"}],"nextSceneId":"wn5_mark_meet"},{"conditions":[{"kind":"flagEquals","flag":"wn_c15","value":"B"}],"nextSceneId":"wn5_mark_chat"},{"conditions":[{"kind":"flagEquals","flag":"wn_c15","value":"C"}],"nextSceneId":"wn5_mark_later"}]},{"id":"wn5_mark_meet","kind":"narrative","nextSceneId":"wn5_mark_admit"},{"id":"wn5_mark_chat","kind":"narrative","nextSceneId":"wn5_mark_admit"},{"id":"wn5_mark_later","kind":"narrative","nextSceneId":"wn5_mark_admit"},{"id":"wn5_mark_admit","kind":"narrative","nextSceneId":"wn5_record"},{"id":"wn5_record","kind":"narrative","nextSceneId":"wn5_record_pending","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c13","value":"A"}],"nextSceneId":"wn5_record_done"},{"conditions":[{"kind":"flagEquals","flag":"wn_c13","value":"B"}],"nextSceneId":"wn5_record_pending"}]},{"id":"wn5_record_done","kind":"narrative","nextSceneId":"wn5_choice17"},{"id":"wn5_record_pending","kind":"narrative","nextSceneId":"wn5_choice17"},{"id":"wn5_choice17","kind":"narrative","choices":[{"id":"c17_a","nextSceneId":"wn5_record_send","effects":[{"kind":"setFlag","flag":"wn_c17","value":"A"}]},{"id":"c17_b","nextSceneId":"wn5_record_visit","effects":[{"kind":"setFlag","flag":"wn_c17","value":"B"}]}]},{"id":"wn5_record_send","kind":"narrative","nextSceneId":"wn5_prior_check"},{"id":"wn5_record_visit","kind":"narrative","nextSceneId":"wn5_prior_check"},{"id":"wn5_prior_check","kind":"narrative","nextSceneId":"wn5_knowledge","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c11","value":"B"},{"kind":"flagEquals","flag":"wn_c13","value":"B"}],"nextSceneId":"wn5_prior_false"}]},{"id":"wn5_prior_false","kind":"narrative","nextSceneId":"wn5_knowledge"},{"id":"wn5_knowledge","kind":"narrative","nextSceneId":"wn5_not_saw","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c8","value":"A"}],"nextSceneId":"wn5_saw"}]},{"id":"wn5_saw","kind":"narrative","nextSceneId":"wn5_record_close"},{"id":"wn5_not_saw","kind":"narrative","nextSceneId":"wn5_unknown","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c10","value":"A"}],"nextSceneId":"wn5_heard"}]},{"id":"wn5_heard","kind":"narrative","nextSceneId":"wn5_record_close"},{"id":"wn5_unknown","kind":"narrative","nextSceneId":"wn5_record_close"},{"id":"wn5_record_close","kind":"narrative","nextSceneId":"wn5_send_confirm","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c17","value":"A"}],"nextSceneId":"wn5_send_confirm"},{"conditions":[{"kind":"flagEquals","flag":"wn_c17","value":"B"}],"nextSceneId":"wn5_visit_confirm"}]},{"id":"wn5_send_confirm","kind":"narrative","nextSceneId":"wn5_work_branch"},{"id":"wn5_visit_confirm","kind":"narrative","nextSceneId":"wn5_work_branch"},{"id":"wn5_work_branch","kind":"narrative","nextSceneId":"wn5_small_done","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"A"}],"nextSceneId":"wn5_format_done"},{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"B"}],"nextSceneId":"wn5_work_done"},{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"C"}],"nextSceneId":"wn5_small_done"}]},{"id":"wn5_format_done","kind":"narrative","nextSceneId":"wn5_friend"},{"id":"wn5_work_done","kind":"narrative","nextSceneId":"wn5_friend"},{"id":"wn5_small_done","kind":"narrative","nextSceneId":"wn5_friend"},{"id":"wn5_friend","kind":"narrative","nextSceneId":"wn5_friend_pause","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c14","value":"A"}],"nextSceneId":"wn5_friend_repair"},{"conditions":[{"kind":"flagEquals","flag":"wn_c14","value":"B"}],"nextSceneId":"wn5_friend_pause"},{"conditions":[{"kind":"flagEquals","flag":"wn_c14","value":"C"}],"nextSceneId":"wn5_friend_deflect"}]},{"id":"wn5_friend_repair","kind":"narrative","nextSceneId":"wn5_library"},{"id":"wn5_friend_pause","kind":"narrative","nextSceneId":"wn5_library"},{"id":"wn5_friend_deflect","kind":"narrative","nextSceneId":"wn5_library"},{"id":"wn5_library","kind":"narrative","nextSceneId":"wn5_end"},{"id":"wn5_end","kind":"terminal"}]$graph$::jsonb; scene jsonb; candidate jsonb; effect jsonb; flags jsonb; target text;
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
create function public.lumi_white_noise_e5_commit(p_player_id uuid,p_previous jsonb,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; checkpoint public.episode_checkpoints%rowtype; is_start boolean; old_setting text; old_e2_setting text; old_e3_setting text; old_e4_setting text;
begin
 if not public.lumi_wn_continuation_lock_entitlement(p_player_id,'white-noise','season-1') then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='white-noise' and season_id='season-1' for update;
 if not found then return null;end if;
 if p_previous->>'playerId' is distinct from p_player_id::text or p_previous->>'storyId' is distinct from src.story_id or p_previous->>'seasonId' is distinct from src.season_id or p_previous->>'episodeId' is distinct from src.episode_id or p_previous->>'sceneId' is distinct from src.scene_id or (p_previous->>'updatedAt')::timestamptz is distinct from src.updated_at or p_previous->'flags' is distinct from src.flags or (p_previous->>'junhoScore')::integer is distinct from src.junho_score or (p_previous->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_previous->>'truthScore')::integer is distinct from src.truth_score or (p_previous->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 if p_next->>'storyId' is distinct from 'white-noise' or p_next->>'seasonId' is distinct from 'season-1' or p_next->>'episodeId' is distinct from 'white-noise-s1-e5' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or p_next->'junhoScore' is distinct from '0'::jsonb or p_next->'taeyunScore' is distinct from '0'::jsonb or p_next->'truthScore' is distinct from '0'::jsonb or p_next->'riskScore' is distinct from '0'::jsonb or not ((p_next->'flags') @> src.flags) then return null;end if;
 is_start:=src.episode_id='white-noise-s1-e4';
 if is_start then
 if src.scene_id<>'wn4_end' or p_next->>'sceneId'<>'wn5_start' or p_next->'flags' is distinct from src.flags then return null;end if;
 insert into public.episode_checkpoints(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags) values(p_player_id,'white-noise','season-1','white-noise-s1-e5','wn5_start',0,0,0,0,src.flags) on conflict(player_id,story_id,season_id,episode_id) do nothing;
 select * into checkpoint from public.episode_checkpoints where player_id=p_player_id and story_id='white-noise' and season_id='season-1' and episode_id='white-noise-s1-e5' for share;
 if not found or checkpoint.scene_id<>'wn5_start' or checkpoint.flags is distinct from src.flags or checkpoint.junho_score<>0 or checkpoint.taeyun_score<>0 or checkpoint.truth_score<>0 or checkpoint.risk_score<>0 then return null;end if;
 elsif src.episode_id<>'white-noise-s1-e5' or src.scene_id='wn5_end' then return null;
 elsif not public.lumi_wn_e5_next_allowed(src.scene_id,src.flags,p_next->>'sceneId',p_next->'flags') then return null;
 end if;
 old_setting:=pg_catalog.current_setting('lumi.white_noise_e5_cas',true);
 old_e2_setting:=pg_catalog.current_setting('lumi.white_noise_e2_cas',true);
 old_e3_setting:=pg_catalog.current_setting('lumi.white_noise_e3_cas',true);
 old_e4_setting:=pg_catalog.current_setting('lumi.white_noise_e4_cas',true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e3_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e4_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e5_cas','on',true);
 update public.progress set episode_id='white-noise-s1-e5',scene_id=p_next->>'sceneId',junho_score=0,taeyun_score=0,truth_score=0,risk_score=0,flags=p_next->'flags',updated_at=pg_catalog.clock_timestamp() where id=src.id returning * into src;
 perform pg_catalog.set_config('lumi.white_noise_e5_cas',coalesce(old_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas',coalesce(old_e2_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e3_cas',coalesce(old_e3_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e4_cas',coalesce(old_e4_setting,''),true);
 return pg_catalog.jsonb_build_object('playerId',src.player_id,'storyId',src.story_id,'seasonId',src.season_id,'episodeId',src.episode_id,'sceneId',src.scene_id,'junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score,'flags',src.flags,'updatedAt',src.updated_at);
end $$;

create function public.lumi_wn_e5_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-wn-e5-canonical-v1'::text;$$;
revoke all on function public.lumi_white_noise_e5_guard(),public.lumi_white_noise_e5_commit(uuid,jsonb,jsonb),public.lumi_wn_e5_readiness(),public.lumi_wn_e5_next_allowed(text,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_white_noise_e5_guard(),public.lumi_white_noise_e5_commit(uuid,jsonb,jsonb),public.lumi_wn_e5_readiness(),public.lumi_wn_e5_next_allowed(text,jsonb,text,jsonb) to service_role;
commit;
