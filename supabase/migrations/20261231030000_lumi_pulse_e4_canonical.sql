-- Additive Pulse E4 guard, exact E3 stored predecessor and existing paid rewind race safety. No data migration.
begin;
create function public.lumi_pulse_e4_guard() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.story_id='midnight-pulse' and new.season_id='season-1' and new.episode_id='midnight-pulse-s1-e4') or (tg_op='UPDATE' and old.story_id='midnight-pulse' and old.season_id='season-1' and old.episode_id='midnight-pulse-s1-e4') then
 if pg_catalog.current_setting('lumi.pulse_e4_cas',true) is distinct from 'on' then raise exception 'PULSE_E4_CAS_REQUIRED' using errcode='42501';end if;end if;
 return new;
end $$;
create trigger lumi_pulse_e4_guard before insert or update on public.progress for each row execute function public.lumi_pulse_e4_guard();
create function public.lumi_pulse_e4_next_allowed(p_scene text,p_flags jsonb,p_next_scene text,p_next_flags jsonb) returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare graph jsonb:=$graph$[{"id":"e4_drawer","kind":"narrative","nextSceneId":"e4_offer"},{"id":"e4_offer","kind":"narrative","nextSceneId":"e4_bargain_choice"},{"id":"e4_bargain_choice","kind":"narrative","choices":[{"id":"e4_bargain_choice-dispute","nextSceneId":"e4_dispute","effects":[{"kind":"setFlag","flag":"pulse-e4-strategy","value":"dispute"}]},{"id":"e4_bargain_choice-inventory","nextSceneId":"e4_inventory","effects":[{"kind":"setFlag","flag":"pulse-e4-strategy","value":"inventory"}]},{"id":"e4_bargain_choice-guests","nextSceneId":"e4_guests","effects":[{"kind":"setFlag","flag":"pulse-e4-strategy","value":"guests"}]}]},{"id":"e4_dispute","kind":"narrative","nextSceneId":"e4_unlock"},{"id":"e4_inventory","kind":"narrative","nextSceneId":"e4_unlock"},{"id":"e4_guests","kind":"narrative","nextSceneId":"e4_unlock"},{"id":"e4_unlock","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-mirror","value":"voice"}],"nextSceneId":"e4_unlock_part1_branch0"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-mirror","value":"mara"}],"nextSceneId":"e4_unlock_part1_branch1"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-mirror","value":"pixie"}],"nextSceneId":"e4_unlock_part1_branch2"}],"nextSceneId":"e4_unlock_part2"},{"id":"e4_unlock_part1_branch0","kind":"narrative","nextSceneId":"e4_unlock_part2"},{"id":"e4_unlock_part1_branch1","kind":"narrative","nextSceneId":"e4_unlock_part2"},{"id":"e4_unlock_part1_branch2","kind":"narrative","nextSceneId":"e4_unlock_part2"},{"id":"e4_unlock_part2","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-proof","value":"nika"}],"nextSceneId":"e4_unlock_part3_branch0"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-proof","value":"leya"}],"nextSceneId":"e4_unlock_part3_branch1"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-proof","value":"splice"}],"nextSceneId":"e4_unlock_part3_branch2"}],"nextSceneId":"e4_unlock_part3_branch3"},{"id":"e4_unlock_part3_branch0","kind":"narrative","nextSceneId":"e4_unlock_part4"},{"id":"e4_unlock_part3_branch1","kind":"narrative","nextSceneId":"e4_unlock_part4"},{"id":"e4_unlock_part3_branch2","kind":"narrative","nextSceneId":"e4_unlock_part4"},{"id":"e4_unlock_part3_branch3","kind":"narrative","nextSceneId":"e4_unlock_part4"},{"id":"e4_unlock_part4","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-witness","value":"leya"}],"nextSceneId":"e4_unlock_part5_branch0"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-witness","value":"other"}],"nextSceneId":"e4_unlock_part5_branch1"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e3-witness","value":"crew"}],"nextSceneId":"e4_unlock_part5_branch2"}],"nextSceneId":"e4_unlock_part5_branch3"},{"id":"e4_unlock_part5_branch0","kind":"narrative","nextSceneId":"e4_unlock_part6"},{"id":"e4_unlock_part5_branch1","kind":"narrative","nextSceneId":"e4_unlock_part6"},{"id":"e4_unlock_part5_branch2","kind":"narrative","nextSceneId":"e4_unlock_part6"},{"id":"e4_unlock_part5_branch3","kind":"narrative","nextSceneId":"e4_unlock_part6"},{"id":"e4_unlock_part6","kind":"narrative","nextSceneId":"e4_nika"},{"id":"e4_nika","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"pulse-witness","value":"sign"}],"nextSceneId":"e4_nika_part1_branch0"},{"conditions":[{"kind":"flagEquals","flag":"pulse-witness","value":"refuse"}],"nextSceneId":"e4_nika_part1_branch1"}],"nextSceneId":"e4_nika_terms"},{"id":"e4_nika_part1_branch0","kind":"narrative","nextSceneId":"e4_nika_terms"},{"id":"e4_nika_part1_branch1","kind":"narrative","nextSceneId":"e4_nika_terms"},{"id":"e4_nika_terms","kind":"narrative","nextSceneId":"e4_double_choice"},{"id":"e4_double_choice","kind":"narrative","choices":[{"id":"e4_double_choice-separate","nextSceneId":"e4_separate","effects":[{"kind":"setFlag","flag":"pulse-e4-double","value":"separate"}]},{"id":"e4_double_choice-memory","nextSceneId":"e4_memory","effects":[{"kind":"setFlag","flag":"pulse-e4-double","value":"memory"}]}]},{"id":"e4_separate","kind":"narrative","nextSceneId":"e4_double_proof"},{"id":"e4_memory","kind":"narrative","nextSceneId":"e4_double_proof"},{"id":"e4_double_proof","kind":"narrative","nextSceneId":"e4_dawn_map"},{"id":"e4_dawn_map","kind":"narrative","nextSceneId":"e4_backstage"},{"id":"e4_backstage","kind":"narrative","nextSceneId":"e4_workers_choice"},{"id":"e4_workers_choice","kind":"narrative","choices":[{"id":"e4_workers_choice-mara","nextSceneId":"e4_release_mara","effects":[{"kind":"setFlag","flag":"pulse-e4-workers","value":"mara"}]},{"id":"e4_workers_choice-noel","nextSceneId":"e4_release_noel","effects":[{"kind":"setFlag","flag":"pulse-e4-workers","value":"noel"}]},{"id":"e4_workers_choice-both","nextSceneId":"e4_release_both","effects":[{"kind":"setFlag","flag":"pulse-e4-workers","value":"both"}]}]},{"id":"e4_release_mara","kind":"narrative","nextSceneId":"e4_workers_converge"},{"id":"e4_release_noel","kind":"narrative","nextSceneId":"e4_workers_converge"},{"id":"e4_release_both","kind":"narrative","nextSceneId":"e4_workers_converge"},{"id":"e4_workers_converge","kind":"narrative","transitions":[{"conditions":[{"kind":"flagEquals","flag":"pulse-e4-workers","value":"mara"}],"nextSceneId":"e4_workers_converge_part1_branch0"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e4-workers","value":"noel"}],"nextSceneId":"e4_workers_converge_part1_branch1"},{"conditions":[{"kind":"flagEquals","flag":"pulse-e4-workers","value":"both"}],"nextSceneId":"e4_workers_converge_part1_branch2"}],"nextSceneId":"e4_workers_converge_part2"},{"id":"e4_workers_converge_part1_branch0","kind":"narrative","nextSceneId":"e4_workers_converge_part2"},{"id":"e4_workers_converge_part1_branch1","kind":"narrative","nextSceneId":"e4_workers_converge_part2"},{"id":"e4_workers_converge_part1_branch2","kind":"narrative","nextSceneId":"e4_workers_converge_part2"},{"id":"e4_workers_converge_part2","kind":"narrative","nextSceneId":"e4_cashier_history"},{"id":"e4_cashier_history","kind":"narrative","nextSceneId":"e4_offer_again"},{"id":"e4_offer_again","kind":"narrative","nextSceneId":"e4_route_choice"},{"id":"e4_route_choice","kind":"narrative","choices":[{"id":"e4_route_choice-stage","nextSceneId":"e4_route_stage","effects":[{"kind":"setFlag","flag":"pulse-e4-route","value":"stage"}]},{"id":"e4_route_choice-stairs","nextSceneId":"e4_route_stairs","effects":[{"kind":"setFlag","flag":"pulse-e4-route","value":"stairs"}]},{"id":"e4_route_choice-cash","nextSceneId":"e4_route_cash","effects":[{"kind":"setFlag","flag":"pulse-e4-route","value":"cash"}]}]},{"id":"e4_route_stage","kind":"narrative","nextSceneId":"e4_exit_inspection"},{"id":"e4_route_stairs","kind":"narrative","nextSceneId":"e4_exit_inspection"},{"id":"e4_route_cash","kind":"narrative","nextSceneId":"e4_exit_inspection"},{"id":"e4_exit_inspection","kind":"narrative","nextSceneId":"e4_roof"},{"id":"e4_roof","kind":"narrative","nextSceneId":"e4_conflict"},{"id":"e4_conflict","kind":"narrative","nextSceneId":"e4_final"},{"id":"e4_final","kind":"terminal"}]$graph$::jsonb; scene jsonb; candidate jsonb; effect jsonb; flags jsonb; target text;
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
create function public.lumi_pulse_e4_lock_entitlement(p_player uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare personal_free boolean;
begin
 select free_access into personal_free from public.players where id=p_player for share;
 if not found then return false;end if;
 if personal_free is true then return true;end if;
 -- Existing reward schema permits only Last Online/Roses, not Pulse.
 perform 1 from public.star_payments where player_id=p_player and product_id='season:midnight-pulse:season-1' and status='paid' for share;
 return found;
end $$;
create function public.lumi_pulse_e4_commit(p_player_id uuid,p_previous jsonb,p_next jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; checkpoint public.episode_checkpoints%rowtype; is_start boolean; old_setting text;
begin
 if not public.lumi_pulse_e4_lock_entitlement(p_player_id) then return null;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='midnight-pulse' and season_id='season-1' for update;
 if not found then return null;end if;
 if p_previous->>'playerId' is distinct from p_player_id::text or p_previous->>'storyId' is distinct from src.story_id or p_previous->>'seasonId' is distinct from src.season_id or p_previous->>'episodeId' is distinct from src.episode_id or p_previous->>'sceneId' is distinct from src.scene_id or (p_previous->>'updatedAt')::timestamptz is distinct from src.updated_at or p_previous->'flags' is distinct from src.flags or (p_previous->>'junhoScore')::integer is distinct from src.junho_score or (p_previous->>'taeyunScore')::integer is distinct from src.taeyun_score or (p_previous->>'truthScore')::integer is distinct from src.truth_score or (p_previous->>'riskScore')::integer is distinct from src.risk_score then return null;end if;
 if pg_catalog.jsonb_typeof(p_next) is distinct from 'object' or (select count(*) from pg_catalog.jsonb_object_keys(p_next))<>9 or (p_next - array['storyId','seasonId','episodeId','sceneId','junhoScore','taeyunScore','truthScore','riskScore','flags']) <> '{}'::jsonb then return null;end if;
 if p_next->>'storyId' is distinct from 'midnight-pulse' or p_next->>'seasonId' is distinct from 'season-1' or p_next->>'episodeId' is distinct from 'midnight-pulse-s1-e4' or coalesce(p_next->>'sceneId','')='' or pg_catalog.jsonb_typeof(p_next->'flags') is distinct from 'object' or p_next->'junhoScore' is distinct from pg_catalog.to_jsonb(src.junho_score) or p_next->'taeyunScore' is distinct from pg_catalog.to_jsonb(src.taeyun_score) or p_next->'truthScore' is distinct from pg_catalog.to_jsonb(src.truth_score) or p_next->'riskScore' is distinct from pg_catalog.to_jsonb(src.risk_score)  then return null;end if;
 is_start:=src.episode_id='midnight-pulse-s1-e3';
 if is_start then
 if src.scene_id<>'e3_end' or p_next->>'sceneId'<>'e4_drawer' or p_next->'flags' is distinct from src.flags or src.flags ?| array['pulse-e4-strategy','pulse-e4-double','pulse-e4-workers','pulse-e4-route'] then return null;end if;
 if exists(select 1 from public.star_payments where player_id=p_player_id and product_id in ('episode-rewind:midnight-pulse-s1-e1','episode-rewind:midnight-pulse-s1-e2','episode-rewind:midnight-pulse-s1-e3') and (status='approved' or (status='paid' and fulfilled_at is null))) then raise exception 'PULSE_E4_REWIND_PENDING' using errcode='P0001';end if;
 insert into public.episode_checkpoints(player_id,story_id,season_id,episode_id,scene_id,junho_score,taeyun_score,truth_score,risk_score,flags) values(p_player_id,'midnight-pulse','season-1','midnight-pulse-s1-e4','e4_drawer',src.junho_score,src.taeyun_score,src.truth_score,src.risk_score,src.flags) on conflict(player_id,story_id,season_id,episode_id) do nothing;
 select * into checkpoint from public.episode_checkpoints where player_id=p_player_id and story_id='midnight-pulse' and season_id='season-1' and episode_id='midnight-pulse-s1-e4' for share;
 if not found or checkpoint.scene_id<>'e4_drawer' or checkpoint.flags is distinct from src.flags or checkpoint.junho_score is distinct from src.junho_score or checkpoint.taeyun_score is distinct from src.taeyun_score or checkpoint.truth_score is distinct from src.truth_score or checkpoint.risk_score is distinct from src.risk_score then return null;end if;
 elsif src.episode_id<>'midnight-pulse-s1-e4' or src.scene_id='e4_final' then return null;
 elsif not public.lumi_pulse_e4_next_allowed(src.scene_id,src.flags,p_next->>'sceneId',p_next->'flags') then return null;
 end if;
 old_setting:=pg_catalog.current_setting('lumi.pulse_e4_cas',true);
 perform pg_catalog.set_config('lumi.pulse_e4_cas','on',true);
 update public.progress set episode_id='midnight-pulse-s1-e4',scene_id=p_next->>'sceneId',flags=p_next->'flags',updated_at=pg_catalog.clock_timestamp() where id=src.id returning * into src;
 perform pg_catalog.set_config('lumi.pulse_e4_cas',coalesce(old_setting,''),true);
 return pg_catalog.jsonb_build_object('playerId',src.player_id,'storyId',src.story_id,'seasonId',src.season_id,'episodeId',src.episode_id,'sceneId',src.scene_id,'junhoScore',src.junho_score,'taeyunScore',src.taeyun_score,'truthScore',src.truth_score,'riskScore',src.risk_score,'flags',src.flags,'updatedAt',src.updated_at);
end $$;

create function public.lumi_pulse_e4_rewind_preapprove(p_payment_id uuid,p_player_id uuid,p_query_id text) returns boolean language plpgsql security invoker set search_path='' as $$
declare src public.progress%rowtype; pay public.star_payments%rowtype; personal_free boolean; target integer; current_episode integer;
begin
 if p_query_id is null or p_query_id='' or length(p_query_id)>1000 then return false;end if;
 select free_access into personal_free from public.players where id=p_player_id for share;
 if not found then return false;end if;
 select * into src from public.progress where player_id=p_player_id and story_id='midnight-pulse' and season_id='season-1' for update;
 if not found then return false;end if;
 select * into pay from public.star_payments where id=p_payment_id and player_id=p_player_id for update;
 if not found or pay.product_id not in ('episode-rewind:midnight-pulse-s1-e1','episode-rewind:midnight-pulse-s1-e2','episode-rewind:midnight-pulse-s1-e3') or pay.amount<>49 or pay.currency<>'XTR' then return false;end if;
 if pay.status='approved' and pay.pre_checkout_query_id=p_query_id then return true;end if;
 if pay.status<>'pending' or personal_free is true then return false;end if;
 target:=right(pay.product_id,1)::integer;
 current_episode:=case src.episode_id when 'midnight-pulse-s1-e1' then 1 when 'midnight-pulse-s1-e2' then 2 when 'midnight-pulse-s1-e3' then 3 else 0 end;
 if current_episode<target or (current_episode=target and src.scene_id is distinct from (case target when 1 then 'reveal_end' when 2 then 'e2_end' when 3 then 'e3_end' end)) then return false;end if;
 if target>1 and not exists(select 1 from public.episode_checkpoints where player_id=p_player_id and story_id='midnight-pulse' and season_id='season-1' and episode_id='midnight-pulse-s1-e'||target) then return false;end if;
 if exists(select 1 from public.star_payments where player_id=p_player_id and id<>p_payment_id and product_id in ('episode-rewind:midnight-pulse-s1-e1','episode-rewind:midnight-pulse-s1-e2','episode-rewind:midnight-pulse-s1-e3') and (status='approved' or (status='paid' and fulfilled_at is null))) then return false;end if;
 update public.star_payments set status='approved',pre_checkout_query_id=p_query_id where id=p_payment_id and status='pending';
 return found;
end $$;
create function public.lumi_pulse_e4_readiness() returns text language sql stable security invoker set search_path='' as $$select 'lumi-pulse-e4-canonical-v1'::text;$$;
revoke all on function public.lumi_pulse_e4_guard(),public.lumi_pulse_e4_lock_entitlement(uuid),public.lumi_pulse_e4_rewind_preapprove(uuid,uuid,text),public.lumi_pulse_e4_commit(uuid,jsonb,jsonb),public.lumi_pulse_e4_readiness(),public.lumi_pulse_e4_next_allowed(text,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.lumi_pulse_e4_guard(),public.lumi_pulse_e4_lock_entitlement(uuid),public.lumi_pulse_e4_rewind_preapprove(uuid,uuid,text),public.lumi_pulse_e4_commit(uuid,jsonb,jsonb),public.lumi_pulse_e4_readiness(),public.lumi_pulse_e4_next_allowed(text,jsonb,text,jsonb) to service_role;
commit;
