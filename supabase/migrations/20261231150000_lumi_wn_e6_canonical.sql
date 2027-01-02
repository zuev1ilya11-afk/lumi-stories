-- Additive E6 guard; E2/E3/E4/E5 readiness, rewind, existing entitlement and pricing unchanged. No data migration.
begin;
create function public.lumi_white_noise_e6_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.story_id='white-noise' and new.season_id='season-1' and new.episode_id='white-noise-s1-e6') or (tg_op='UPDATE' and old.story_id='white-noise' and old.season_id='season-1' and old.episode_id='white-noise-s1-e6') then
 if pg_catalog.current_setting('lumi.white_noise_e6_cas',true) is distinct from 'on' then raise exception 'WHITE_NOISE_E6_CAS_REQUIRED' using errcode='42501';end if;end if;
 return new;
end $$;
create trigger lumi_white_noise_e6_guard before insert or update on public.progress for each row execute function public.lumi_white_noise_e6_guard();
create function public.lumi_wn_e6_next_allowed(p_scene text,p_flags jsonb,p_next_scene text,p_next_flags jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare graph jsonb:=$graph$[{"id":"wn6_start","kind":"narrative","nextSceneId":"wn6_choice18"},{"id":"wn6_choice18","kind":"narrative","choices":[{"id":"c18_a","nextSceneId":"wn6_boundary","effects":[{"kind":"setFlag","flag":"wn_c18","value":"A"}]},{"id":"c18_b","nextSceneId":"wn6_ask","effects":[{"kind":"setFlag","flag":"wn_c18","value":"B"}]},{"id":"c18_c","nextSceneId":"wn6_pause","effects":[{"kind":"setFlag","flag":"wn_c18","value":"C"}]}]},{"id":"wn6_boundary","kind":"narrative","nextSceneId":"wn6_dad"},{"id":"wn6_ask","kind":"narrative","nextSceneId":"wn6_dad"},{"id":"wn6_pause","kind":"narrative","nextSceneId":"wn6_dad"},{"id":"wn6_dad","kind":"narrative","nextSceneId":"wn6_print"},{"id":"wn6_print","kind":"narrative","nextSceneId":"wn6_print_small","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"A"}],"nextSceneId":"wn6_print_format"},{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"B"}],"nextSceneId":"wn6_print_work"},{"conditions":[{"kind":"flagEquals","flag":"wn_c16","value":"C"}],"nextSceneId":"wn6_print_small"}]},{"id":"wn6_print_format","kind":"narrative","nextSceneId":"wn6_photo"},{"id":"wn6_print_work","kind":"narrative","nextSceneId":"wn6_photo"},{"id":"wn6_print_small","kind":"narrative","nextSceneId":"wn6_photo"},{"id":"wn6_photo","kind":"narrative","nextSceneId":"wn6_photo_b","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c6","value":"A"}],"nextSceneId":"wn6_photo_a"},{"conditions":[{"kind":"flagEquals","flag":"wn_c6","value":"B"}],"nextSceneId":"wn6_photo_b"},{"conditions":[{"kind":"flagEquals","flag":"wn_c6","value":"C"}],"nextSceneId":"wn6_photo_c"}]},{"id":"wn6_photo_a","kind":"narrative","nextSceneId":"wn6_debt"},{"id":"wn6_photo_b","kind":"narrative","nextSceneId":"wn6_debt"},{"id":"wn6_photo_c","kind":"narrative","nextSceneId":"wn6_debt"},{"id":"wn6_debt","kind":"narrative","nextSceneId":"wn6_debt_none","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"B"}],"nextSceneId":"wn6_debt_b"},{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"A"}],"nextSceneId":"wn6_debt_none"},{"conditions":[{"kind":"flagEquals","flag":"wn_c12","value":"C"}],"nextSceneId":"wn6_debt_none"}]},{"id":"wn6_debt_b","kind":"narrative","nextSceneId":"wn6_dan"},{"id":"wn6_debt_none","kind":"narrative","nextSceneId":"wn6_dan"},{"id":"wn6_dan","kind":"narrative","nextSceneId":"wn6_cafe"},{"id":"wn6_cafe","kind":"narrative","nextSceneId":"wn6_choice19"},{"id":"wn6_choice19","kind":"narrative","choices":[{"id":"c19_a","nextSceneId":"wn6_end_relation","effects":[{"kind":"setFlag","flag":"wn_c19","value":"A"}]},{"id":"c19_b","nextSceneId":"wn6_pause_relation","effects":[{"kind":"setFlag","flag":"wn_c19","value":"B"}]},{"id":"c19_c","nextSceneId":"wn6_terms_relation","effects":[{"kind":"setFlag","flag":"wn_c19","value":"C"}]}]},{"id":"wn6_end_relation","kind":"narrative","nextSceneId":"wn6_after"},{"id":"wn6_pause_relation","kind":"narrative","nextSceneId":"wn6_after"},{"id":"wn6_terms_relation","kind":"narrative","nextSceneId":"wn6_after"},{"id":"wn6_after","kind":"narrative","nextSceneId":"wn6_friend"},{"id":"wn6_friend","kind":"narrative","nextSceneId":"wn6_friend_b","transitions":[{"conditions":[{"kind":"flagEquals","flag":"wn_c14","value":"A"}],"nextSceneId":"wn6_friend_a"},{"conditions":[{"kind":"flagEquals","flag":"wn_c14","value":"B"}],"nextSceneId":"wn6_friend_b"},{"conditions":[{"kind":"flagEquals","flag":"wn_c14","value":"C"}],"nextSceneId":"wn6_friend_c"}]},{"id":"wn6_friend_a","kind":"narrative","nextSceneId":"wn6_choice20"},{"id":"wn6_friend_b","kind":"narrative","nextSceneId":"wn6_choice20"},{"id":"wn6_friend_c","kind":"narrative","nextSceneId":"wn6_choice20"},{"id":"wn6_choice20","kind":"narrative","choices":[{"id":"c20_a","nextSceneId":"wn6_invite","effects":[{"kind":"setFlag","flag":"wn_c20","value":"A"}]},{"id":"c20_b","nextSceneId":"wn6_show","effects":[{"kind":"setFlag","flag":"wn_c20","value":"B"}]},{"id":"c20_c","nextSceneId":"wn6_help","effects":[{"kind":"setFlag","flag":"wn_c20","value":"C"}]}]},{"id":"wn6_invite","kind":"narrative","nextSceneId":"wn6_mount"},{"id":"wn6_show","kind":"narrative","nextSceneId":"wn6_mount"},{"id":"wn6_help","kind":"narrative","nextSceneId":"wn6_mount"},{"id":"wn6_mount","kind":"narrative","nextSceneId":"wn6_end"},{"id":"wn6_end","kind":"terminal"}]$graph$::jsonb; scene jsonb; candidate jsonb; effect jsonb; flags jsonb; target text;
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
create function public.lumi_white_noise_e6_commit(p_player_id uuid,p_previous jsonb,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; checkpoint public.episode_checkpoints%rowtype; is_start boolean; old_setting text; old_e2_setting text; old_e3_setting text; old_e4_setting text; old_e5_setting text;
begin
 if not public.lumi_wn_continuation_lock_entitlement(p_player_id,'white-noise','season-1') then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='white-noise' and season_id='season-1' for update;
 if not found then return null;end if;
 if p_previous->>'playerId' is distinct from p_player_id::text or p_previous->>'storyId' is distinct from src.story_id or p_previous->>'seasonId' is distinct from src.season_id or p_previous->>'episodeId' is distinct from src.episode_id or p_previous->>'sceneId' is distinct from src.scene_id or (p_previous->>'updatedAt')::timestamptz is distinct from src.updated_at or p_previous->'flags' is distinct from src.flags or (p_previous->>'junhoScore')::integer is distinct from src.junho_score or (p_previous->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_previous->>'truthScore')::integer is distinct from src.truth_score or (p_previous->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 if p_next->>'storyId' is distinct from 'white-noise' or p_next->>'seasonId' is distinct from 'season-1' or p_next->>'episodeId' is distinct from 'white-noise-s1-e6' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or p_next->'junhoScore' is distinct from '0'::jsonb or p_next->'taeyunScore' is distinct from '0'::jsonb or p_next->'truthScore' is distinct from '0'::jsonb or p_next->'riskScore' is distinct from '0'::jsonb or not ((p_next->'flags') @> src.flags) then return null;end if;
 is_start:=src.episode_id='white-noise-s1-e5';
 if is_start then
 if src.scene_id<>'wn5_end' or p_next->>'sceneId'<>'wn6_start' or p_next->'flags' is distinct from src.flags then return null;end if;
 insert into public.episode_checkpoints(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags) values(p_player_id,'white-noise','season-1','white-noise-s1-e6','wn6_start',0,0,0,0,src.flags) on conflict(player_id,story_id,season_id,episode_id) do nothing;
 select * into checkpoint from public.episode_checkpoints where player_id=p_player_id and story_id='white-noise' and season_id='season-1' and episode_id='white-noise-s1-e6' for share;
 if not found or checkpoint.scene_id<>'wn6_start' or checkpoint.flags is distinct from src.flags or checkpoint.junho_score<>0 or checkpoint.taeyun_score<>0 or checkpoint.truth_score<>0 or checkpoint.risk_score<>0 then return null;end if;
 elsif src.episode_id<>'white-noise-s1-e6' or src.scene_id='wn6_end' then return null;
 elsif not public.lumi_wn_e6_next_allowed(src.scene_id,src.flags,p_next->>'sceneId',p_next->'flags') then return null;
 end if;
 old_setting:=pg_catalog.current_setting('lumi.white_noise_e6_cas',true);
 old_e2_setting:=pg_catalog.current_setting('lumi.white_noise_e2_cas',true);
 old_e3_setting:=pg_catalog.current_setting('lumi.white_noise_e3_cas',true);
 old_e4_setting:=pg_catalog.current_setting('lumi.white_noise_e4_cas',true);
 old_e5_setting:=pg_catalog.current_setting('lumi.white_noise_e5_cas',true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e3_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e4_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e5_cas','on',true);
 perform pg_catalog.set_config('lumi.white_noise_e6_cas','on',true);
 update public.progress set episode_id='white-noise-s1-e6',scene_id=p_next->>'sceneId',junho_score=0,taeyun_score=0,truth_score=0,risk_score=0,flags=p_next->'flags',updated_at=pg_catalog.clock_timestamp() where id=src.id returning * into src;
 perform pg_catalog.set_config('lumi.white_noise_e6_cas',coalesce(old_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e2_cas',coalesce(old_e2_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e3_cas',coalesce(old_e3_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e4_cas',coalesce(old_e4_setting,''),true);
 perform pg_catalog.set_config('lumi.white_noise_e5_cas',coalesce(old_e5_setting,''),true);
 return pg_catalog.jsonb_build_object('playerId',src.player_id,'storyId',src.story_id,'seasonId',src.season_id,'episodeId',src.episode_id,'sceneId',src.scene_id,'junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score,'flags',src.flags,'updatedAt',src.updated_at);
end $$;

create function public.lumi_wn_e6_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-wn-e6-canonical-v1'::text;$$;
revoke all on function public.lumi_white_noise_e6_guard(),public.lumi_white_noise_e6_commit(uuid,jsonb,jsonb),public.lumi_wn_e6_readiness(),public.lumi_wn_e6_next_allowed(text,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_white_noise_e6_guard(),public.lumi_white_noise_e6_commit(uuid,jsonb,jsonb),public.lumi_wn_e6_readiness(),public.lumi_wn_e6_next_allowed(text,jsonb,text,jsonb) to service_role;
commit;
